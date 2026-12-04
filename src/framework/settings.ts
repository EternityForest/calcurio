import type { KeyValueStorage } from './bookmarks.js';
import { SettingsStorageError, errorMessage } from './errors.js';

export const SETTINGS_STORAGE_KEY = 'calcurio.settings.v1';

/** Settings that apply across every calculator in the app. */
export interface AppSettings {
  /** Whether numeric fields show familiar real-world comparisons. */
  readonly scaleComparisons: boolean;
}

/** Value used when no settings have been stored yet. */
export const DEFAULT_SETTINGS: AppSettings = Object.freeze({
  scaleComparisons: true,
});

/**
 * Persists application settings in localStorage. Reads default missing fields
 * and reject malformed JSON instead of silently discarding it.
 */
export class SettingsStore {
  private readonly storage: KeyValueStorage;

  constructor(storage: KeyValueStorage) {
    this.storage = storage;
  }

  load(): AppSettings {
    let raw: string | null;
    try {
      raw = this.storage.getItem(SETTINGS_STORAGE_KEY);
    } catch (error) {
      throw new SettingsStorageError(
        `Could not read settings: ${errorMessage(error)}`,
        { cause: error },
      );
    }
    if (raw === null || raw === '') {
      return { ...DEFAULT_SETTINGS };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      throw new SettingsStorageError(
        'Settings data is not valid JSON and was not changed.',
        { cause: error },
      );
    }
    return parseSettings(parsed);
  }

  save(settings: AppSettings): AppSettings {
    const normalized = parseSettings(settings);
    try {
      this.storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    } catch (error) {
      throw new SettingsStorageError(
        `Could not save settings: ${errorMessage(error)}`,
        { cause: error },
      );
    }
    return normalized;
  }
}

function parseSettings(value: unknown): AppSettings {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new SettingsStorageError('Settings must be a JSON object.');
  }
  const record = value as { readonly scaleComparisons?: unknown };
  if (record.scaleComparisons === undefined) {
    return { ...DEFAULT_SETTINGS };
  }
  if (typeof record.scaleComparisons !== 'boolean') {
    throw new SettingsStorageError(
      'The "scaleComparisons" setting must be true or false.',
    );
  }
  return { scaleComparisons: record.scaleComparisons };
}
