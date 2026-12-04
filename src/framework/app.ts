import type {
  CalculatorDefinition,
  CategoryManifest,
  CategoryManifestEntry,
  CategoryModule,
  GuidebookDefinition,
  TableDefinition,
  TableResolver,
  TableSource,
} from './types.js';
import { TableRegistry } from './tables.js';
import {
  isValidIdentifier,
  validateCalculatorDefinition,
  validateGuidebookDefinition,
} from './validate.js';

/**
 * URL of the service worker's "latest" alias for a category chunk. The
 * category chunks are emitted as `<categoryId>-<hash>.js`, so a failed import
 * can be retried through `<categoryId>-__latest__.js`, which the service
 * worker resolves to the newest matching chunk it has cached.
 */
export function latestChunkUrl(
  name: string,
  base: string | URL = import.meta.url,
): string {
  return new URL(`${name}-__latest__.js`, base).href;
}

/**
 * Wraps a category loader so a failed hashed import is retried through the
 * service worker's `*-__latest__.js` mapping. That mapping only ever resolves
 * from the cache, so the retry helps when the hashed chunk is missing offline.
 * If the retry fails too, the original error is reported.
 */
export function loadWithLatestFallback(
  name: string,
  load: () => Promise<CategoryModule>,
  importLatest: (url: string) => Promise<CategoryModule> = (url) =>
    import(/* @vite-ignore */ url),
  base: string | URL = import.meta.url,
): () => Promise<CategoryModule> {
  return async () => {
    try {
      return await load();
    } catch (error) {
      try {
        return await importLatest(latestChunkUrl(name, base));
      } catch {
        throw error;
      }
    }
  };
}

/** A calculator together with its fully qualified identity. */
export interface RegisteredCalculator {
  readonly definition: CalculatorDefinition;
  readonly categoryId: string;
  /** Stable identifier used by bookmarks: `<categoryId>.<calculatorId>`. */
  readonly globalId: string;
}

export function globalIdFor(categoryId: string, calculatorId: string): string {
  return `${categoryId}.${calculatorId}`;
}

/**
 * One category of calculators. Calculators can be added directly, or supplied
 * by the lazily imported module registered in the app manifest.
 */
export class CategoryHandle {
  readonly id: string;
  readonly title: string;
  readonly description: string;

  private readonly loader: () => Promise<CategoryModule>;
  private readonly calculatorsById = new Map<string, RegisteredCalculator>();
  private readonly guidebooksById = new Map<string, GuidebookDefinition>();
  private readonly tableRegistry = new TableRegistry();
  /**
   * Tables supplied by another resolver, used by hub categories whose
   * calculators compose other categories (e.g. customs embedding
   * subcalculators). These are resolvable but not listed as this category's
   * own reference tables.
   */
  private externalTables: TableResolver | null = null;
  private loadPromise: Promise<readonly RegisteredCalculator[]> | null = null;
  private loaded = false;

  constructor(
    id: string,
    title: string,
    description: string,
    loader: () => Promise<CategoryModule>,
  ) {
    this.id = id;
    this.title = title;
    this.description = description;
    this.loader = loader;
  }

  get isLoaded(): boolean {
    return this.loaded;
  }

  get calculators(): readonly RegisteredCalculator[] {
    return [...this.calculatorsById.values()];
  }

  get guidebooks(): readonly GuidebookDefinition[] {
    return [...this.guidebooksById.values()];
  }

  get tables(): readonly TableDefinition[] {
    return this.tableRegistry.all;
  }

  /** Registers a table that calculators in this category can reference. */
  addTable(table: TableSource): TableSource {
    return this.tableRegistry.add(table);
  }

  /**
   * Supplies tables from other categories for a hub category whose
   * calculators compose them. Pass null to clear the resolver.
   */
  setTableResolver(resolver: TableResolver | null): void {
    this.externalTables = resolver;
  }

  getTable(tableId: string): TableDefinition | undefined {
    return (
      this.tableRegistry.getTable(tableId) ??
      this.externalTables?.getTable(tableId)
    );
  }

  requireTable(tableId: string): TableDefinition {
    return this.tableRegistry.requireTable(tableId);
  }

  /**
   * Registers a calculator. Registering the identical definition twice is a
   * no-op, which makes lazy module loading safe to retry.
   */
  add(definition: CalculatorDefinition): RegisteredCalculator {
    validateCalculatorDefinition(definition);
    const existing = this.calculatorsById.get(definition.id);
    if (existing !== undefined) {
      if (existing.definition === definition) {
        return existing;
      }
      throw new Error(
        `Calculator "${globalIdFor(this.id, definition.id)}" is already ` +
          'registered.',
      );
    }

    const registered: RegisteredCalculator = {
      definition,
      categoryId: this.id,
      globalId: globalIdFor(this.id, definition.id),
    };
    this.calculatorsById.set(definition.id, registered);
    return registered;
  }

  /**
   * Registers a calculator, replacing any existing one with the same id. Used
   * by categories whose calculator list is built and edited at runtime, so an
   * unrelated calculator keeps its identity and open values.
   */
  upsert(definition: CalculatorDefinition): RegisteredCalculator {
    validateCalculatorDefinition(definition);
    const existing = this.calculatorsById.get(definition.id);
    if (existing !== undefined && existing.definition === definition) {
      return existing;
    }
    const registered: RegisteredCalculator = {
      definition,
      categoryId: this.id,
      globalId: globalIdFor(this.id, definition.id),
    };
    this.calculatorsById.set(definition.id, registered);
    return registered;
  }

  /** Removes a calculator by id, reporting whether one was registered. */
  remove(calculatorId: string): boolean {
    return this.calculatorsById.delete(calculatorId);
  }

  get(calculatorId: string): RegisteredCalculator | undefined {
    return this.calculatorsById.get(calculatorId);
  }

  /**
   * Registers a guidebook. Registering the identical definition twice is a
   * no-op, which makes lazy module loading safe to retry.
   */
  addGuidebook(definition: GuidebookDefinition): GuidebookDefinition {
    validateGuidebookDefinition(definition);
    const existing = this.guidebooksById.get(definition.id);
    if (existing !== undefined) {
      if (existing === definition) {
        return existing;
      }
      throw new Error(
        `Guidebook "${this.id}.${definition.id}" is already registered.`,
      );
    }
    this.guidebooksById.set(definition.id, definition);
    return definition;
  }

  getGuidebook(guidebookId: string): GuidebookDefinition | undefined {
    return this.guidebooksById.get(guidebookId);
  }

  /**
   * Imports the category module once. A failed import is cleared so the user
   * can retry from the UI.
   */
  load(): Promise<readonly RegisteredCalculator[]> {
    if (this.loaded) {
      return Promise.resolve(this.calculators);
    }
    this.loadPromise ??= this.performLoad();
    return this.loadPromise;
  }

  private async performLoad(): Promise<readonly RegisteredCalculator[]> {
    try {
      const module = await this.loader();
      for (const table of module.tables ?? []) {
        this.addTable(table);
      }
      for (const definition of module.calculators) {
        this.add(definition);
      }
      for (const guidebook of module.guidebooks ?? []) {
        this.addGuidebook(guidebook);
      }
      this.loaded = true;
      return this.calculators;
    } catch (error) {
      this.loadPromise = null;
      throw error;
    }
  }
}

/** Maps manifest keys to their typed category handles. */
export type CategoryMap<M extends CategoryManifest> = {
  readonly [K in keyof M]: CategoryHandle;
} & Readonly<Record<string, CategoryHandle>>;

/**
 * The calculator application: a manifest of lazy categories plus the registry
 * of calculators that have been loaded or added so far.
 */
export class CalculatorApp<M extends CategoryManifest> {
  readonly manifest: M;
  readonly categories: CategoryMap<M>;

  constructor(manifest: M) {
    this.manifest = manifest;
    const categories: Record<string, CategoryHandle> = {};
    for (const [id, entry] of Object.entries(manifest)) {
      assertManifestEntry(id, entry);
      categories[id] = new CategoryHandle(
        id,
        entry.title,
        entry.description,
        loadWithLatestFallback(id, entry.load),
      );
    }
    this.categories = categories as CategoryMap<M>;
  }

  /** Manifest order is preserved for the category list. */
  get categoryIds(): readonly (keyof M & string)[] {
    return Object.keys(this.manifest) as (keyof M & string)[];
  }
}

function assertManifestEntry(id: string, entry: CategoryManifestEntry): void {
  if (!isValidIdentifier(id)) {
    throw new Error(
      `Category id "${id}" must use lowercase letters, digits, and hyphens.`,
    );
  }
  if (entry.title.trim() === '') {
    throw new Error(`Category "${id}" must have a title.`);
  }
}
