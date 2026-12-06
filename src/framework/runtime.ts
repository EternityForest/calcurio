import {
  CalculatorDefinitionError,
  errorMessage,
  StateLoadError,
} from './errors.js';
import { formatNumber, parseNumberText } from './format.js';
import { isMissing } from './missing.js';
import type {
  ComputeStateContext,
  OutputDisplayContent,
  OutputDisplayItem,
} from './output.js';
import {
  findColumn,
  findRow,
  isLookupColumn,
  isNumericColumn,
  isTextColumn,
  numericCell,
  rowKey,
  rowLabel,
  rowMatchesFilter,
  textCell,
} from './tables.js';
import { interpolateLookup, lookupCellOf } from './interpolate.js';
import type {
  CalcState,
  CalcValue,
  CalculatorConfig,
  CalculatorDefinition,
  CalculatorSnapshot,
  ConfigFieldDefinition,
  ConfigValue,
  NumberVariableDefinition,
  TableColumn,
  TableDefinition,
  TableResolver,
  TableRow,
  TableSelectVariableDefinition,
  TextVariableDefinition,
  ValidationIssue,
  VariableDefinition,
} from './types.js';
import {
  isHeadingVariable,
  isNumberVariable,
  isTableFieldVariable,
  isTableSelectVariable,
  isTextVariable,
  tableAxisNames,
} from './types.js';
import { isUnchanged } from './unchanged.js';
import {
  choicesForUnit,
  convertUnit,
  isDimensionless,
  isUnitSymbol,
  measureOf,
  parseCompositeUnit,
} from './units.js';
import type { UnitSymbol } from './units.js';
import {
  validateCalculatorDefinition,
  validateVariableList,
} from './validate.js';

/** Re-exported so callers can keep importing snapshots from runtime. */
export type { CalculatorSnapshot } from './types.js';

/** Refinement rounds allowed before the runtime reports a cycle. */
export const MAX_REFINEMENT_ROUNDS = 5;

export const DEFAULT_RELATIVE_TOLERANCE = 1e-9;
export const DEFAULT_ABSOLUTE_TOLERANCE = 1e-9;

/** Result of committing text from a value field. */
export interface ValueUpdateResult {
  readonly ok: boolean;
  readonly message?: string;
}

/** One row offered by a table-select field. */
export interface TableChoice {
  readonly key: string;
  readonly label: string;
}

/** Called after every state or display-unit change. */
export type RuntimeListener = () => void;

/**
 * Evaluates one variable across hypothetical values of another without
 * touching live state. Created by `CalculatorRuntime.beginSample`.
 */
export interface RuntimeSampler {
  /** Variable being swept along the horizontal axis. */
  readonly axis: string;
  /** Computed variable being read for each axis value. */
  readonly target: string;
  /**
   * Value of the target, in base units, for one axis value (also base units),
   * or null when the target cannot be computed at that point.
   */
  sample(axisValue: number): number | null;
  /** Releases the working state. Later calls to `sample` throw. */
  stop(): void;
}

interface TableSelectBinding {
  readonly variable: TableSelectVariableDefinition;
  readonly table: TableDefinition;
}

/**
 * One axis of a lookup column, in the order the column's composite unit lists
 * them. `variable` names the numeric variable that supplies the axis value, or
 * null when only the column's `standard` applies.
 */
interface LookupAxisBinding {
  readonly variable: string | null;
  readonly unit: UnitSymbol;
  readonly standard: number | null;
}

interface TableFieldBinding {
  readonly variable: NumberVariableDefinition;
  readonly table: TableDefinition;
  readonly column: TableColumn;
  readonly columnUnit: UnitSymbol;
  readonly selectName: string;
  /**
   * Axis metadata for a lookup column. Each axis supplies the coordinate that
   * is interpolated against the column's sampled points.
   */
  readonly lookup?: {
    readonly axes: readonly LookupAxisBinding[];
  };
}

/**
 * One table select whose row key is read from a text column of a parent
 * select's row. Choosing a parent row sets this select; choosing this select
 * by hand clears the parent so the custom value stands.
 */
interface SelectFieldBinding {
  readonly variable: TableSelectVariableDefinition;
  /** Table the parent select reads, where the key column lives. */
  readonly parentTable: TableDefinition;
  /** Text column of the parent table that holds this select's row key. */
  readonly column: TableColumn;
  readonly selectName: string;
}

/**
 * Compares two calculator values, treating very small numeric differences as
 * equal so decimal conversions and repeated formulas do not cause extra
 * compute rounds. Tolerances are relative to the magnitude of the values, so
 * quantities stored in small base units (picofarads, nanohenries) are still
 * allowed to change. Strings and nulls are equal only to themselves.
 */
export function nearlyEqual(
  left: CalcValue,
  right: CalcValue,
  relativeTolerance = DEFAULT_RELATIVE_TOLERANCE,
  absoluteTolerance = DEFAULT_ABSOLUTE_TOLERANCE,
): boolean {
  if (typeof left !== 'number' || typeof right !== 'number') {
    return left === right;
  }
  if (left === right) {
    return true;
  }
  if (!Number.isFinite(left) || !Number.isFinite(right)) {
    return false;
  }
  const difference = Math.abs(left - right);
  const magnitude = Math.max(Math.abs(left), Math.abs(right));
  // Tolerance is relative to the values so small base-unit quantities
  // (picofarads, nanohenries) can still change by more than a rounding error.
  if (difference <= absoluteTolerance * magnitude) {
    return true;
  }
  return difference <= relativeTolerance * magnitude;
}

/**
 * Units a numeric variable offers, base unit first, then its preferred
 * display unit when it is not already listed, then the remaining options.
 */
function unitChoicesFor(variable: NumberVariableDefinition): UnitSymbol[] {
  const choices = choicesForUnit(variable.unit, variable.unitOptions);
  const preferred = variable.defaultDisplayUnit;
  if (preferred !== undefined && !choices.includes(preferred)) {
    choices.splice(1, 0, preferred);
  }
  return choices;
}

/** Unit a numeric field starts in: its preferred display unit, or the base. */
function initialDisplayUnit(variable: NumberVariableDefinition): UnitSymbol {
  return variable.defaultDisplayUnit ?? variable.unit;
}

/**
 * Owns the state of one calculator and the rules for recomputing it. No DOM
 * code lives here, so a calculator can be embedded in any UI.
 */
export class CalculatorRuntime {
  readonly definition: CalculatorDefinition;

  private readonly tables: TableResolver | undefined;
  private readonly variablesByName = new Map<string, VariableDefinition>();
  private readonly choicesByVariable = new Map<string, UnitSymbol[]>();
  private readonly displayUnits = new Map<string, UnitSymbol>();
  private readonly listeners = new Set<RuntimeListener>();
  private derivedNames: readonly string[] = [];
  private derivedNameSet: ReadonlySet<string> = new Set<string>();
  private readonly missingNeeds = new Map<string, readonly string[]>();
  private readonly tableSelects = new Map<string, TableSelectBinding>();
  private readonly tableFields = new Map<string, TableFieldBinding>();
  private readonly tableFieldsBySelect = new Map<string, TableFieldBinding[]>();
  private readonly selectFields = new Map<string, SelectFieldBinding>();
  private readonly selectFieldsBySelect = new Map<
    string,
    SelectFieldBinding[]
  >();
  private equivalentGroups: readonly (readonly string[])[] = [];
  /**
   * Members a recompute filled from an equivalent sibling. A computable member
   * of a group reports `missing` when its own formula has no inputs yet; this
   * set keeps the value equivalents supplied instead of clearing it.
   */
  private equivalentFilledNames = new Set<string>();

  /** Settings the variable list was built from. */
  private configValues: CalculatorConfig;
  /** Variables for the current config; may differ from the definition. */
  private variableList: readonly VariableDefinition[] = [];

  private values: CalcState = {};
  private pinnedNames = new Set<string>();
  /** Variables whose `autoUpdate: false` is overridden for one calculation. */
  private forceNames = new Set<string>();
  private order: string[] = [];
  private lastTouchedName: string | null = null;
  private converged = true;
  private errorMessages: string[] = [];
  private issues: ValidationIssue[] = [];
  private runController: AbortController | null = null;
  private displayItems: OutputDisplayItem[] = [];
  /** Timer handle for debouncing auto-computeState triggers. */
  private autoComputeTimer: ReturnType<typeof setTimeout> | null = null;
  /** True when inputs changed while a run was in flight. */
  private needsAutoCompute = false;

  constructor(
    definition: CalculatorDefinition,
    tables?: TableResolver,
    config?: CalculatorConfig,
  ) {
    validateCalculatorDefinition(definition);
    this.definition = definition;
    this.tables = tables;
    this.configValues = resolveConfig(definition, config);
    this.variableList = buildVariableList(definition, this.configValues);
    this.bindVariables();
    this.recompute();
  }

  /** Settings the variable list was built from. */
  get config(): CalculatorConfig {
    return { ...this.configValues };
  }

  /** Settings a caller may adjust before the variable list is rebuilt. */
  get configFields(): readonly ConfigFieldDefinition[] {
    return this.definition.config ?? [];
  }

  /**
   * Applies new settings and rebuilds the variable list. Values and display
   * units whose names survive the change are kept; the rest are recomputed.
   */
  setConfig(patch: CalculatorConfig): void {
    const next = resolveConfig(this.definition, {
      ...this.configValues,
      ...patch,
    });
    if (configEquals(next, this.configValues)) {
      return;
    }
    this.cancelComputeState();
    this.clearDisplay();
    this.configValues = next;
    this.variableList = buildVariableList(this.definition, next);
    this.bindVariables();
    this.forceNames.clear();
    this.recompute();
    this.emit();
  }

  /**
   * Re-resolves the tables behind this calculator and recomputes. Used when a
   * table's rows change underneath a live calculator, for example after custom
   * rows are edited. Every stored value is kept.
   */
  refreshTables(): void {
    this.bindTables(this.tables);
    this.recompute();
  }

  /**
   * Rebuilds the variable indexes, table bindings, and compute order from the
   * current variable list. Values for names that survive are preserved; stale
   * names are dropped.
   */
  private bindVariables(): void {
    const previousUnits = new Map(this.displayUnits);
    this.variablesByName.clear();
    this.choicesByVariable.clear();
    this.displayUnits.clear();
    this.tableSelects.clear();
    this.tableFields.clear();
    this.tableFieldsBySelect.clear();
    this.selectFields.clear();
    this.selectFieldsBySelect.clear();

    const nextValues: CalcState = {};
    for (const variable of this.variableList) {
      this.variablesByName.set(variable.name, variable);
      nextValues[variable.name] = Object.hasOwn(this.values, variable.name)
        ? (this.values[variable.name] ?? null)
        : this.initialValue(variable);
      if (isNumberVariable(variable)) {
        const choices = unitChoicesFor(variable);
        this.choicesByVariable.set(variable.name, choices);
        /*
         * A rebuilt variable may measure something else or offer fewer units.
         * Only keep the old display unit when it is still a valid choice, so
         * the selector can never show a different unit than the value uses.
         */
        const previous = previousUnits.get(variable.name);
        this.displayUnits.set(
          variable.name,
          previous !== undefined &&
            choices.includes(previous) &&
            measureOf(previous) === measureOf(variable.unit)
            ? previous
            : initialDisplayUnit(variable),
        );
      }
    }
    this.values = nextValues;

    for (const name of [...this.pinnedNames]) {
      if (!this.variablesByName.has(name)) {
        this.pinnedNames.delete(name);
      }
    }
    for (const name of [...this.missingNeeds.keys()]) {
      if (!this.variablesByName.has(name)) {
        this.missingNeeds.delete(name);
      }
    }

    this.bindTables(this.tables);
    this.applyTableDefaults();

    this.equivalentGroups = buildEquivalentGroups(this.variableList);
    this.derivedNames = this.variableList
      .filter((variable) => this.isDerived(variable))
      .map((variable) => variable.name);
    this.derivedNameSet = new Set(this.derivedNames);
    this.order = [...this.derivedNames];
  }

  /** A copy so callers cannot mutate internal state. */
  get state(): CalcState {
    return { ...this.values };
  }

  get errors(): readonly string[] {
    return [...this.errorMessages];
  }

  /** False when the last recompute could not reach a settled state. */
  get isConverged(): boolean {
    return this.converged;
  }

  get validationIssues(): readonly ValidationIssue[] {
    return [...this.issues];
  }

  /** True when the definition computes every derived value in one call. */
  get hasComputeState(): boolean {
    return this.definition.computeState !== undefined;
  }

  /** True when the definition auto-runs computeState on input changes. */
  get hasAutoComputeState(): boolean {
    return this.hasComputeState && this.definition.autoComputeState === true;
  }

  /** True while an async `computeState` run is in flight. */
  get isRunning(): boolean {
    return this.runController !== null;
  }

  /**
   * Content produced by the last `computeState` run. Items are discarded
   * before the next run begins.
   */
  get outputDisplay(): readonly OutputDisplayItem[] {
    return [...this.displayItems];
  }

  /** True when a `computeState` run can start: the calculator must have a
   * `computeState` and every editable input must hold a value. */
  canRunComputeState(): boolean {
    if (!this.hasComputeState || this.isRunning) {
      return false;
    }
    // Auto-compute calculators never need manual runs.
    if (this.hasAutoComputeState) {
      return false;
    }
    return this.variableList.every((variable) => {
      // Group headings are display-only: they never hold a value.
      if (isHeadingVariable(variable)) {
        return true;
      }
      if (this.isComputable(variable.name)) {
        return true;
      }
      return this.values[variable.name] !== null;
    });
  }

  /** Derived variables in the order they are solved. */
  get computeOrder(): readonly string[] {
    return [...this.order];
  }

  /** Variables for the current config, in declaration order. */
  get variables(): readonly VariableDefinition[] {
    return this.variableList;
  }

  variable(name: string): VariableDefinition {
    return this.requireVariable(name);
  }

  isTableSelect(name: string): boolean {
    return isTableSelectVariable(this.requireVariable(name));
  }

  /** Table behind a table-select variable, or null for numeric variables. */
  tableFor(name: string): TableDefinition | null {
    return this.tableSelects.get(name)?.table ?? null;
  }

  /** Rows offered by a table-select field. */
  tableChoices(name: string): readonly TableChoice[] {
    const binding = this.requireTableSelect(name);
    const choices: TableChoice[] = [];
    for (const row of binding.table.rows) {
      const key = rowKey(binding.table, row);
      if (key === null) {
        continue;
      }
      if (!rowMatchesFilter(row, binding.variable.filter)) {
        continue;
      }
      choices.push({ key, label: rowLabel(binding.table, row) });
    }
    return choices;
  }

  /** Selected row key, or null when no row is selected. */
  selectedKey(name: string): string | null {
    this.requireTableSelect(name);
    const value = this.values[name];
    return typeof value === 'string' ? value : null;
  }

  /**
   * True when a table select has no row yet but could pick one by matching the
   * values already entered in the fields that read it. Drives the "Find
   * closest" button, which only helps before a row has been chosen.
   */
  canFindClosestRow(name: string): boolean {
    const binding = this.tableSelects.get(name);
    if (binding === undefined || this.selectedKey(name) !== null) {
      return false;
    }
    if (!this.isEditable(name)) {
      return false;
    }
    return this.hasMatchableField(binding);
  }

  /**
   * Chooses the row whose columns best match the values already entered in the
   * fields that read this select, so a user can start from approximate values
   * instead of picking a row by hand. Rows are ranked by the sum of squared
   * differences; a lookup column is compared at the axis variable's current
   * value. Returns the chosen key, or null when nothing could be matched.
   */
  findClosestRow(name: string): string | null {
    const binding = this.requireTableSelect(name);
    if (!this.isEditable(name)) {
      throw new Error(`${binding.variable.label} is read-only.`);
    }
    const key = this.closestRowKey(binding);
    if (key === null) {
      return null;
    }
    this.setSelection(name, key);
    return key;
  }

  isComputable(name: string): boolean {
    return this.derivedNameSet.has(name);
  }

  /** True when the variable takes its value from another over a wire. */
  isWired(name: string): boolean {
    return this.requireVariable(name).takeFrom !== undefined;
  }

  /** Label of the variable this one takes its value from, or null. */
  sourceLabel(name: string): string | null {
    const source = this.requireVariable(name).takeFrom;
    if (source === undefined) {
      return null;
    }
    return this.variablesByName.get(source)?.label ?? source;
  }

  /**
   * Names of the numeric variables that can be plotted against `axis`: every
   * other computable variable, excluding text and table selects which have no
   * number.
   */
  graphTargets(axis: string): readonly string[] {
    this.requireVariable(axis);
    return this.variableList
      .filter(
        (variable) =>
          variable.name !== axis &&
          isNumberVariable(variable) &&
          this.isComputable(variable.name),
      )
      .map((variable) => variable.name);
  }

  isEditable(name: string): boolean {
    const variable = this.requireVariable(name);
    if (variable.takeFrom !== undefined) {
      return false;
    }
    return variable.editable !== false;
  }

  isPinned(name: string): boolean {
    this.requireVariable(name);
    return this.pinnedNames.has(name);
  }

  isMissing(name: string): boolean {
    this.requireVariable(name);
    return this.missingNeeds.has(name);
  }

  /** Names reported by the last `missing()` result for this variable. */
  missingNeedsFor(name: string): readonly string[] {
    this.requireVariable(name);
    return [...(this.missingNeeds.get(name) ?? [])];
  }

  /** Human readable explanation of what a variable still needs. */
  missingLabel(name: string): string {
    const variable = this.requireVariable(name);
    if (isTableSelectVariable(variable)) {
      return this.values[name] === null ? 'Select a row' : '';
    }
    const needs = this.missingNeedsFor(name);
    if (needs.length === 0) {
      return '';
    }
    const labels = needs.map(
      (dependency) => this.variablesByName.get(dependency)?.label ?? dependency,
    );
    return `Needs ${joinWithAnd(labels)}`;
  }

  /** Display unit for a numeric variable; null for text and table selects. */
  displayUnitFor(name: string): UnitSymbol | null {
    const variable = this.requireVariable(name);
    if (!isNumberVariable(variable)) {
      return null;
    }
    return this.displayUnits.get(name) ?? variable.unit;
  }

  unitChoices(name: string): readonly UnitSymbol[] {
    const variable = this.requireVariable(name);
    if (!isNumberVariable(variable)) {
      return [];
    }
    return [...(this.choicesByVariable.get(name) ?? [])];
  }

  /** Value converted to its display unit, or null when it has no number. */
  displayValueFor(name: string): number | null {
    const variable = this.requireVariable(name);
    if (!isNumberVariable(variable)) {
      return null;
    }
    const value = this.values[name];
    if (typeof value !== 'number') {
      return null;
    }
    const displayUnit = this.displayUnitFor(name) ?? variable.unit;
    return convertUnit(value, variable.unit, displayUnit);
  }

  /** Value converted to its display unit and formatted for the field. */
  formattedValue(name: string): string {
    const variable = this.requireVariable(name);
    if (isTableSelectVariable(variable)) {
      const binding = this.requireTableSelect(name);
      const selected = this.selectedKey(name);
      if (selected === null) {
        return '';
      }
      const row = findRow(binding.table, selected);
      return row === undefined ? '' : rowLabel(binding.table, row);
    }

    const value = this.values[name];
    if (isTextVariable(variable) || isHeadingVariable(variable)) {
      return typeof value === 'string' ? value : '';
    }
    if (typeof value !== 'number') {
      return '';
    }
    const baseUnit = variable.unit;
    const displayUnit = this.displayUnitFor(name) ?? baseUnit;
    return formatNumber(convertUnit(value, baseUnit, displayUnit));
  }

  issuesFor(name: string): readonly ValidationIssue[] {
    this.requireVariable(name);
    return this.issues.filter((issue) => issue.variable === name);
  }

  /**
   * Commits text from a value field. The value is converted from the display
   * unit into the variable's base unit, pinned, and the rest is recomputed.
   */
  setDisplayText(name: string, text: string): ValueUpdateResult {
    const variable = this.requireVariable(name);
    if (isTableSelectVariable(variable)) {
      return {
        ok: false,
        message: `${variable.label} is chosen from the table list.`,
      };
    }
    if (!this.isEditable(name)) {
      return { ok: false, message: `${variable.label} is read-only.` };
    }

    if (isTextVariable(variable) || isHeadingVariable(variable)) {
      this.prepareEquivalentTextEdit(name, text);
      this.setValue(name, text);
      return { ok: true };
    }

    let parsed: number | null;
    try {
      parsed = parseNumberText(text);
    } catch (error) {
      return { ok: false, message: errorMessage(error) };
    }

    const displayUnit = this.displayUnitFor(name) ?? variable.unit;
    const baseValue =
      parsed === null ? null : convertUnit(parsed, displayUnit, variable.unit);
    this.prepareTableFieldEdit(name, baseValue);
    this.prepareEquivalentEdit(name, baseValue);
    this.setValue(name, baseValue);
    return { ok: true };
  }

  /**
   * Chooses a row for a table-select field. Referencing fields are unpinned so
   * they refresh from the new selection. Passing null or an empty string
   * clears the selection.
   */
  setSelection(name: string, key: string | null): void {
    const binding = this.requireTableSelect(name);
    if (!this.isEditable(name)) {
      throw new Error(`${binding.variable.label} is read-only.`);
    }
    const normalized = key === '' ? null : key;
    const row =
      normalized === null ? undefined : findRow(binding.table, normalized);
    if (normalized !== null && row === undefined) {
      throw new RangeError(
        `Row "${normalized}" is not in table "${binding.table.id}".`,
      );
    }
    if (row !== undefined && !rowMatchesFilter(row, binding.variable.filter)) {
      throw new RangeError(
        `Row "${normalized}" is hidden because "${binding.variable.filter}" ` +
          'is not set.',
      );
    }

    for (const field of this.tableFieldsBySelect.get(name) ?? []) {
      this.pinnedNames.delete(field.variable.name);
    }
    for (const field of this.selectFieldsBySelect.get(name) ?? []) {
      this.pinnedNames.delete(field.variable.name);
    }
    if (this.selectFields.has(name)) {
      this.prepareSelectFieldEdit(name, normalized);
    }
    this.setValue(name, normalized);
  }

  /** Changes display units only; stored values keep their base units. */
  setDisplayUnit(name: string, unit: UnitSymbol): void {
    const variable = this.requireVariable(name);
    if (!isNumberVariable(variable)) {
      throw new RangeError(`${variable.label} does not have a display unit.`);
    }
    const choices = this.choicesByVariable.get(name) ?? [];
    if (!choices.includes(unit)) {
      throw new RangeError(
        `Unit "${unit}" is not available for ${variable.label}.`,
      );
    }
    if (measureOf(unit) !== measureOf(variable.unit)) {
      throw new RangeError(
        `Unit "${unit}" is not compatible with ${variable.label}.`,
      );
    }
    this.displayUnits.set(name, unit);
    this.emit();
  }

  /**
   * Sets a variable to a computed value from a setter button. The value is
   * pinned and other values are recomputed. Unlike setDisplayText, the value
   * is used directly without unit conversion.
   */
  setFromSetter(name: string, value: CalcValue): void {
    const variable = this.requireVariable(name);
    if (isTableSelectVariable(variable)) {
      throw new Error(`${variable.label} cannot be set this way.`);
    }
    if (!this.isEditable(name)) {
      throw new Error(`${variable.label} is read-only.`);
    }
    this.setValue(name, value);
  }

  /**
   * Solves for one variable. It moves to the front of the compute order; every
   * other populated editable value is held fixed so the answer is derived from
   * them. Read-only values are left to recompute: pinning an output would
   * freeze it out of step with the inputs the solve changes.
   */
  calculate(name: string): void {
    const variable = this.requireVariable(name);
    if (!this.isComputable(name)) {
      throw new Error(`${variable.label} is not computable.`);
    }

    this.order = [name, ...this.order.filter((entry) => entry !== name)];
    this.lastTouchedName = name;
    const pinned = new Set<string>();
    for (const [otherName, value] of Object.entries(this.values)) {
      if (otherName !== name && value !== null && this.isEditable(otherName)) {
        pinned.add(otherName);
      }
    }
    this.pinnedNames = pinned;
    this.forceNames.add(name);
    try {
      this.recompute();
    } finally {
      this.forceNames.delete(name);
    }
  }

  /**
   * Runs the definition's `computeState` against a private, frozen copy of the
   * current values and merges whatever it returns. Derived values are never
   * recomputed from edits in this mode; the state only changes when this method
   * runs. Rejects a concurrent call. Cancelling resolves without an error.
   */
  async computeState(): Promise<void> {
    const compute = this.definition.computeState;
    if (compute === undefined) {
      throw new Error(`${this.definition.title} has no computeState.`);
    }
    if (this.runController !== null) {
      throw new Error('A calculation is already running.');
    }

    const controller = new AbortController();
    this.runController = controller;
    this.clearDisplay();
    this.errorMessages = [];
    this.emit();

    const snapshot = Object.freeze({ ...this.values });
    const context: ComputeStateContext = {
      signal: controller.signal,
      display: (content, dispose) => {
        this.addDisplayItem(controller, content, dispose);
      },
    };

    try {
      const result = await compute(snapshot, context);
      if (!controller.signal.aborted) {
        this.applyComputedState(result);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        this.addError(
          `${this.definition.title} failed: ${errorMessage(error)}`,
        );
      }
    } finally {
      if (this.runController === controller) {
        this.runController = null;
      }
      // If inputs changed while running, schedule another run immediately.
      if (this.needsAutoCompute) {
        this.needsAutoCompute = false;
        this.runAutoCompute().catch(() => {
          // Errors are reported via addError inside runAutoCompute.
        });
      }
      this.emit();
    }
  }

  /**
   * Applies a partial bookmark-shaped snapshot. Missing fields are cleared,
   * computed fields are recomputed, and unknown fields are rejected. This is
   * the state-restoration path used when a link opens a fresh calculator view.
   */
  applySnapshot(snapshot: Readonly<CalculatorSnapshot>): void {
    for (const name of Object.keys(snapshot.state)) {
      if (!this.variablesByName.has(name)) {
        throw new StateLoadError(`Saved state has unknown variable "${name}".`);
      }
    }
    const state: CalcState = {};
    for (const variable of this.variableList) {
      state[variable.name] = Object.hasOwn(snapshot.state, variable.name)
        ? (snapshot.state[variable.name] ?? null)
        : null;
    }
    this.loadState(state, snapshot.units, { includeDerived: false });
  }

  /** Cancels the in-flight `computeState` run, if any. */
  cancelComputeState(): void {
    this.autoComputeTimer = null;
    this.needsAutoCompute = false;
    this.runController?.abort();
  }

  /**
   * Recomputes the state in three phases. First every table select and table
   * column is refreshed from the values already present, then equivalent
   * variables fill one another from a single known member, and finally the
   * computable variables are solved. Within the last phase a change to an
   * input starts another pass; more than `MAX_REFINEMENT_ROUNDS` passes raises
   * a visible error. Table lookups and equivalents are settled once and never
   * take part in the refinement rounds.
   */
  recompute(): void {
    this.errorMessages = [];
    this.missingNeeds.clear();
    this.equivalentFilledNames.clear();

    this.applyTableLookups();
    this.applyEquivalents();

    let settled = false;
    for (let round = 0; round < MAX_REFINEMENT_ROUNDS; round += 1) {
      let restart = false;
      for (const name of this.order) {
        if (this.pinnedNames.has(name) || !this.isRecalcVariable(name)) {
          continue;
        }
        if (!this.shouldAutoUpdate(name)) {
          continue;
        }
        if (this.computeVariable(name)) {
          restart = true;
        }
        /*
         * Move wired values to their destinations right after each solve, so
         * a value exported by an earlier step is visible to the later steps
         * that take from it within the same round. A change still starts
         * another round, which is what restarts a take-from that reaches an
         * earlier step.
         */
        if (this.applyWires()) {
          restart = true;
        }

        // Only once
        this.forceNames.delete(name);
      }
      if (this.applyWires()) {
        restart = true;
      }
      if (!restart) {
        settled = true;
        break;
      }
    }

    this.converged = settled;
    if (!settled) {
      this.addError(
        `Calculation did not settle after ${MAX_REFINEMENT_ROUNDS} rounds. ` +
          'Choose one value to calculate and try again.',
      );
    }

    this.runValidators();
    this.reportConflictingValues();
    this.emit();
  }

  /** Clears every value, display unit, and compute-order change. */
  reset(): void {
    this.cancelComputeState();
    this.clearDisplay();
    for (const variable of this.variableList) {
      this.values[variable.name] = this.initialValue(variable);
      if (isNumberVariable(variable)) {
        this.displayUnits.set(variable.name, initialDisplayUnit(variable));
      }
    }
    this.pinnedNames = new Set();
    this.forceNames.clear();
    this.applyTableDefaults();
    this.order = [...this.derivedNames];
    this.lastTouchedName = null;
    this.recompute();
  }

  /**
   * Applies a saved state. Every populated value is pinned, so loading a
   * bookmark never silently rewrites the values the user saved. Table columns
   * stay unpinned so they refresh from their select row; the select itself
   * stays pinned so saved choices survive even when its columns are ambiguous.
   */
  loadState(
    state: CalcState,
    units?: Readonly<Record<string, UnitSymbol>>,
    options?: { readonly includeDerived?: boolean },
  ): void {
    const includeDerived = options?.includeDerived !== false;
    this.assertValidState(state, includeDerived);
    this.cancelComputeState();
    this.clearDisplay();

    const displayUnits = new Map<string, UnitSymbol>();
    for (const variable of this.variableList) {
      if (isNumberVariable(variable)) {
        displayUnits.set(variable.name, initialDisplayUnit(variable));
      }
    }
    if (units !== undefined) {
      for (const [name, unit] of Object.entries(units)) {
        const variable = this.variablesByName.get(name);
        if (variable === undefined) {
          throw new StateLoadError(
            `Saved state has unknown variable "${name}".`,
          );
        }
        if (!isNumberVariable(variable)) {
          throw new StateLoadError(
            `Saved unit for "${name}" is not valid for this variable.`,
          );
        }
        if (measureOf(unit) !== measureOf(variable.unit)) {
          throw new StateLoadError(
            `Saved unit "${unit}" does not match ${variable.label}.`,
          );
        }
        /*
         * Older snapshots may name a compatible unit this variable no longer
         * offers. Fall back to the starting unit rather than loading a unit
         * that the selector cannot show.
         */
        const choices = this.choicesByVariable.get(name) ?? [];
        displayUnits.set(
          name,
          choices.includes(unit) ? unit : initialDisplayUnit(variable),
        );
      }
    }

    const nextValues: CalcState = {};
    for (const variable of this.variableList) {
      nextValues[variable.name] = this.initialValue(variable);
    }
    for (const [name, value] of Object.entries(state)) {
      if (!includeDerived && !this.isEditable(name)) {
        continue;
      }
      nextValues[name] = value;
    }
    this.values = nextValues;
    this.displayUnits.clear();
    for (const [name, unit] of displayUnits) {
      this.displayUnits.set(name, unit);
    }
    this.pinnedNames = new Set(
      Object.entries(this.values)
        .filter(
          ([name, value]) =>
            value !== null &&
            (includeDerived || this.isEditable(name)) &&
            !this.tableFields.has(name),
        )
        .map(([name]) => name),
    );
    this.forceNames.clear();
    this.order = [...this.derivedNames];
    this.lastTouchedName = null;
    this.recompute();
  }

  /**
   * Captures the current values and display units for bookmarking. Only
   * editable values are saved; non-editable values are recomputed on load.
   */
  snapshot(): CalculatorSnapshot {
    const state: CalcState = {};
    for (const variable of this.variableList) {
      if (!this.isEditable(variable.name)) {
        continue;
      }
      state[variable.name] = this.values[variable.name] ?? null;
    }
    return {
      state,
      units: Object.fromEntries(this.displayUnits),
    };
  }

  /**
   * Starts a sweep that reads `target` while `axis` takes hypothetical values,
   * holding every other value at its current amount. Sampling runs on an
   * isolated copy, so the live state is never disturbed. Call `stop` on the
   * returned sampler when finished.
   */
  beginSample(axis: string, target: string): RuntimeSampler {
    this.requireVariable(axis);
    const targetVariable = this.requireVariable(target);
    if (axis === target) {
      throw new RangeError('A plot needs two different variables.');
    }
    if (!this.isComputable(target)) {
      throw new RangeError(`${targetVariable.label} is not computable.`);
    }

    const probe = new CalculatorRuntime(this.definition, this.tables);
    probe.values = { ...this.values };
    probe.pinnedNames = new Set(this.pinnedNames);
    probe.pinnedNames.add(axis);
    probe.pinnedNames.delete(target);
    probe.order = [...this.order];
    probe.missingNeeds.clear();
    probe.errorMessages = [];
    probe.issues = [];
    probe.converged = true;

    let stopped = false;
    return {
      axis,
      target,
      sample(axisValue: number): number | null {
        if (stopped) {
          throw new Error('This plot session has already stopped.');
        }
        if (!Number.isFinite(axisValue)) {
          return null;
        }
        probe.values[axis] = axisValue;
        probe.pinnedNames.add(axis);
        probe.missingNeeds.delete(axis);
        probe.recompute();
        const value = probe.values[target];
        return typeof value === 'number' ? value : null;
      },
      stop(): void {
        stopped = true;
      },
    };
  }

  /** Subscribes to state changes. Returns an unsubscribe function. */
  subscribe(listener: RuntimeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private bindTables(tables: TableResolver | undefined): void {
    for (const variable of this.variableList) {
      if (!isTableSelectVariable(variable)) {
        continue;
      }
      const table = this.resolveTable(variable, tables);
      if (variable.filter !== undefined) {
        const filterColumn = findColumn(table, variable.filter);
        if (filterColumn === undefined) {
          throw new CalculatorDefinitionError(
            `${variable.label} filters on unknown column ` +
              `"${variable.filter}" in table "${table.id}".`,
          );
        }
      }
      this.tableSelects.set(variable.name, { variable, table });
    }

    for (const variable of this.variableList) {
      if (!isNumberVariable(variable) || !isTableFieldVariable(variable)) {
        continue;
      }
      const selectName = variable.tableSelect;
      const fieldKey = variable.tableField;
      if (selectName === undefined || fieldKey === undefined) {
        throw new CalculatorDefinitionError(
          `${variable.label} must name both a table select and a column.`,
        );
      }
      const select = this.tableSelects.get(selectName);
      if (select === undefined) {
        throw new CalculatorDefinitionError(
          `${variable.label} references unknown table select "${selectName}".`,
        );
      }
      const column = findColumn(select.table, fieldKey);
      if (column === undefined) {
        throw new CalculatorDefinitionError(
          `${variable.label} references unknown column "${fieldKey}" in ` +
            `table "${select.table.id}".`,
        );
      }

      if (isLookupColumn(column)) {
        const composite =
          column.unit === undefined ? null : parseCompositeUnit(column.unit);
        if (composite === null) {
          throw new CalculatorDefinitionError(
            `${variable.label} references lookup column "${fieldKey}" ` +
              'without a composite unit such as "kg/m3@°C".',
          );
        }
        if (measureOf(composite.unit) !== measureOf(variable.unit)) {
          throw new CalculatorDefinitionError(
            `${variable.label} uses "${variable.unit}" but column ` +
              `"${fieldKey}" uses "${composite.unit}".`,
          );
        }
        const axes = this.lookupAxes(
          variable,
          fieldKey,
          composite.axes,
          column,
        );
        const binding: TableFieldBinding = {
          variable,
          table: select.table,
          column,
          columnUnit: composite.unit,
          selectName,
          lookup: { axes },
        };
        this.tableFields.set(variable.name, binding);
        const siblings = this.tableFieldsBySelect.get(selectName) ?? [];
        siblings.push(binding);
        this.tableFieldsBySelect.set(selectName, siblings);
        continue;
      }

      if (variable.tableAxis !== undefined) {
        throw new CalculatorDefinitionError(
          `${variable.label} declares tableAxis but column "${fieldKey}" ` +
            'is not a lookup column.',
        );
      }
      const composite = parseCompositeUnit(column.unit as string);
      if (composite !== null) {
        throw new CalculatorDefinitionError(
          `${variable.label} references column "${fieldKey}" with a composite ` +
            'unit but its kind is not "lookup".',
        );
      }
      if (!isNumericColumn(column) || column.unit === undefined) {
        throw new CalculatorDefinitionError(
          `${variable.label} must reference a numeric column; ` +
            `"${fieldKey}" is text.`,
        );
      }
      if (!isUnitSymbol(column.unit)) {
        throw new CalculatorDefinitionError(
          `${variable.label} references column "${fieldKey}" with an unknown ` +
            'unit.',
        );
      }
      if (measureOf(column.unit) !== measureOf(variable.unit)) {
        throw new CalculatorDefinitionError(
          `${variable.label} uses "${variable.unit}" but column ` +
            `"${fieldKey}" uses "${column.unit}".`,
        );
      }

      const binding: TableFieldBinding = {
        variable,
        table: select.table,
        column,
        columnUnit: column.unit,
        selectName,
      };
      this.tableFields.set(variable.name, binding);
      const siblings = this.tableFieldsBySelect.get(selectName) ?? [];
      siblings.push(binding);
      this.tableFieldsBySelect.set(selectName, siblings);
    }

    for (const variable of this.variableList) {
      if (!isTableSelectVariable(variable)) {
        continue;
      }
      const selectName = variable.tableSelect;
      const fieldKey = variable.tableField;
      if (selectName === undefined || fieldKey === undefined) {
        continue;
      }
      const parent = this.tableSelects.get(selectName);
      if (parent === undefined) {
        throw new CalculatorDefinitionError(
          `${variable.label} references unknown table select "${selectName}".`,
        );
      }
      const column = findColumn(parent.table, fieldKey);
      if (column === undefined) {
        throw new CalculatorDefinitionError(
          `${variable.label} references unknown column "${fieldKey}" in ` +
            `table "${parent.table.id}".`,
        );
      }
      if (!isTextColumn(column)) {
        throw new CalculatorDefinitionError(
          `${variable.label} must read a text column; "${fieldKey}" is not ` +
            'text.',
        );
      }
      const binding: SelectFieldBinding = {
        variable,
        parentTable: parent.table,
        column,
        selectName,
      };
      this.selectFields.set(variable.name, binding);
      const siblings = this.selectFieldsBySelect.get(selectName) ?? [];
      siblings.push(binding);
      this.selectFieldsBySelect.set(selectName, siblings);
    }
  }

  /**
   * Applies the declared default of every standalone table select. A select
   * that is driven by referencing table fields derives its own row, so only a
   * select without fields honours a default. The chosen row is pinned, because
   * the recompute pass has nothing to derive it from and would otherwise clear
   * it. A default that names no row is ignored.
   */
  private applyTableDefaults(): void {
    for (const variable of this.variableList) {
      if (!isTableSelectVariable(variable)) {
        continue;
      }
      const key = variable.default;
      if (key === undefined) {
        continue;
      }
      if (this.selectFields.has(variable.name)) {
        continue;
      }
      if ((this.tableFieldsBySelect.get(variable.name) ?? []).length > 0) {
        continue;
      }
      const binding = this.tableSelects.get(variable.name);
      if (binding === undefined) {
        continue;
      }
      const row = findRow(binding.table, key);
      if (row === undefined || !rowMatchesFilter(row, variable.filter)) {
        continue;
      }
      this.values[variable.name] = key;
      this.pinnedNames.add(variable.name);
    }
  }

  private resolveTable(
    variable: TableSelectVariableDefinition,
    tables: TableResolver | undefined,
  ): TableDefinition {
    if (tables === undefined) {
      throw new CalculatorDefinitionError(
        `${variable.label} references table "${variable.table}", but no ` +
          'table registry was supplied to the runtime.',
      );
    }
    const table = tables.getTable(variable.table);
    if (table === undefined) {
      throw new CalculatorDefinitionError(
        `${variable.label} references unknown table "${variable.table}".`,
      );
    }
    return table;
  }

  private isDerived(variable: VariableDefinition): boolean {
    if (variable.takeFrom !== undefined) {
      return true;
    }
    if (isTableSelectVariable(variable)) {
      return true;
    }
    if (isHeadingVariable(variable)) {
      return false;
    }
    if (variable.computable !== undefined) {
      return true;
    }
    return isNumberVariable(variable) && isTableFieldVariable(variable);
  }

  /**
   * Starting value for a variable. Plain numeric variables use their default
   * here; table selects and other derived variables start empty, and
   * `applyTableDefaults` later layers a standalone select's default on top.
   */
  private initialValue(variable: VariableDefinition): CalcValue {
    if (variable.takeFrom !== undefined) {
      // A wired variable takes its value from its source, not a default.
      return null;
    }
    if (isTableSelectVariable(variable)) {
      // Table selects start empty; applyTableDefaults handles their default.
      return null;
    }
    if (isHeadingVariable(variable)) {
      return null;
    }
    return variable.default ?? null;
  }

  private computeVariable(name: string): boolean {
    const variable = this.requireVariable(name);
    if (isTableSelectVariable(variable)) {
      return this.computeTableSelect(variable);
    }
    if (isTextVariable(variable)) {
      return this.computeText(name, variable);
    }
    if (isHeadingVariable(variable)) {
      return false;
    }
    const field = this.tableFields.get(name);
    if (field !== undefined) {
      return this.computeTableField(name, field);
    }
    return this.computeNumber(name, variable);
  }

  /** True for a table select or a variable that reads one of its columns. */
  private isTableDerived(name: string): boolean {
    return (
      isTableSelectVariable(this.requireVariable(name)) ||
      this.tableFields.has(name)
    );
  }

  /**
   * True when a derived variable may update during automatic recomputation.
   * A variable with `autoUpdate: false` only updates when its Calculate button
   * is pressed, which records it in `forceNames` for the run.
   */
  private shouldAutoUpdate(name: string): boolean {
    const variable = this.requireVariable(name);
    return variable.autoUpdate !== false || this.forceNames.has(name);
  }

  /** True for a variable solved from the state by a `computable` function. */
  private isRecalcVariable(name: string): boolean {
    const variable = this.requireVariable(name);
    if (variable.takeFrom !== undefined) {
      // A wired variable is filled by `applyWires`, not by its computable.
      return false;
    }
    if (isTableSelectVariable(variable)) {
      return false;
    }
    if (isHeadingVariable(variable)) {
      return false;
    }
    return (
      this.tableFields.get(name) === undefined &&
      variable.computable !== undefined
    );
  }

  /**
   * Resolves the axes of a lookup column against a variable's `tableAxis`
   * names and the column's `standards`. Each declared name is matched to an
   * axis of the same measure; every remaining axis must have a standard.
   */
  private lookupAxes(
    variable: NumberVariableDefinition,
    fieldKey: string,
    axisUnits: readonly UnitSymbol[],
    column: TableColumn,
  ): readonly LookupAxisBinding[] {
    const standards = column.standards ?? {};
    const axes: LookupAxisBinding[] = axisUnits.map((unit) => {
      const standard = standards[unit];
      return {
        variable: null,
        unit,
        standard: typeof standard === 'number' ? standard : null,
      };
    });

    const taken = new Set<number>();
    for (const axisName of tableAxisNames(variable)) {
      const axisVariable = this.variablesByName.get(axisName);
      if (axisVariable === undefined || !isNumberVariable(axisVariable)) {
        throw new CalculatorDefinitionError(
          `${variable.label} names unknown numeric tableAxis "${axisName}".`,
        );
      }
      const measure = measureOf(axisVariable.unit);
      const index = axes.findIndex(
        (axis, position) =>
          !taken.has(position) && measureOf(axis.unit) === measure,
      );
      if (index === -1) {
        throw new CalculatorDefinitionError(
          `${variable.label} axis "${axisName}" uses "${axisVariable.unit}" ` +
            `but column "${fieldKey}" has no matching axis.`,
        );
      }
      taken.add(index);
      axes[index] = { ...axes[index]!, variable: axisName };
    }

    for (const axis of axes) {
      if (axis.variable === null && axis.standard === null) {
        throw new CalculatorDefinitionError(
          `${variable.label} does not supply axis "${axis.unit}" of column ` +
            `"${fieldKey}" and the column declares no standard for it.`,
        );
      }
    }
    return axes;
  }

  /**
   * Query coordinates and standards for a lookup binding, one entry per axis.
   * A coordinate is the axis variable's current value converted to the axis
   * unit, or null when the variable has none. `useStandardsForAll` ignores the
   * variables and reports the standard point instead, which is how a
   * multi-axis column is ranked when finding a closest row.
   */
  private lookupQuery(
    binding: TableFieldBinding,
    useStandardsForAll: boolean,
  ): { coords: (number | null)[]; standards: (number | null)[] } {
    const coords: (number | null)[] = [];
    const standards: (number | null)[] = [];
    for (const axis of binding.lookup?.axes ?? []) {
      standards.push(axis.standard);
      const name = axis.variable;
      const value = name === null ? undefined : this.values[name];
      const source = name === null ? undefined : this.variablesByName.get(name);
      if (
        !useStandardsForAll &&
        typeof value === 'number' &&
        Number.isFinite(value) &&
        source !== undefined &&
        isNumberVariable(source)
      ) {
        coords.push(convertUnit(value, source.unit, axis.unit));
      } else {
        coords.push(null);
      }
    }
    return { coords, standards };
  }

  /**
   * Settles the table selects and their columns before anything else. A select
   * only moves when exactly one row matches its populated columns, so a partial
   * or ambiguous set leaves it alone. Runs to a fixed point because a select
   * derives from its columns and the columns derive back from the select.
   */
  private applyTableLookups(): void {
    for (let round = 0; round < MAX_REFINEMENT_ROUNDS; round += 1) {
      let restart = false;

      // First pass: compute table selects so they derive from field values.
      // This must happen before processing dependent fields.
      for (const name of this.derivedNames) {
        const variable = this.variablesByName.get(name);
        if (variable === undefined || !isTableSelectVariable(variable)) {
          continue;
        }
        if (this.pinnedNames.has(name)) {
          continue;
        }
        if (!this.shouldAutoUpdate(name)) {
          continue;
        }
        if (this.computeVariable(name)) {
          restart = true;
        }
      }

      // Second pass: compute table fields and select fields from their parent.
      for (const name of this.order) {
        if (this.pinnedNames.has(name) || !this.isTableDerived(name)) {
          continue;
        }

        const binding =
          this.tableFields.get(name) || this.selectFields.get(name);
        if (binding === undefined) {
          continue;
        }
        const parentKey = this.selectedKey(binding.selectName);
        if (parentKey === null) {
          continue;
        }

        if (!this.shouldAutoUpdate(name)) {
          continue;
        }
        if (this.computeVariable(name)) {
          restart = true;
        }
      }
      if (!restart) {
        break;
      }
    }
  }

  /**
   * Fills variables that describe the same quantity as one another from
   * whichever single member of their equivalent group already holds a value.
   * Two or more known members make the group ambiguous, so it is left alone.
   * A one-shot conversion, these values never drive a refinement round.
   */
  private applyEquivalents(): void {
    for (const group of this.equivalentGroups) {
      let numberSource: NumberVariableDefinition | undefined;
      let stringSource: TextVariableDefinition | undefined;
      let numberCount = 0;
      let stringCount = 0;

      // Check for number sources
      for (const name of group) {
        const value = this.values[name];
        const variable = this.variablesByName.get(name);
        if (
          typeof value === 'number' &&
          Number.isFinite(value) &&
          variable !== undefined &&
          isNumberVariable(variable)
        ) {
          numberCount += 1;
          numberSource = variable;
        }
      }

      // Check for string sources
      for (const name of group) {
        const value = this.values[name];
        const variable = this.variablesByName.get(name);
        if (
          typeof value === 'string' &&
          variable !== undefined &&
          isTextVariable(variable)
        ) {
          stringCount += 1;
          stringSource = variable;
        }
      }

      // Handle number sources (number → number/string conversion)
      if (numberCount === 1 && numberSource !== undefined) {
        const value = this.values[numberSource.name];
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          continue;
        }
        for (const [targetName, convert] of Object.entries(
          numberSource.equivalent ?? {},
        )) {
          if (
            targetName === numberSource.name ||
            this.pinnedNames.has(targetName)
          ) {
            continue;
          }
          const target = this.variablesByName.get(targetName);
          if (target === undefined) {
            continue;
          }
          if (!this.shouldAutoUpdate(targetName)) {
            continue;
          }
          let next: number | string;
          try {
            next = convert(value);
          } catch (error) {
            this.addError(
              `${numberSource.label} could not convert to ${target.label}: ` +
                `${errorMessage(error)}`,
            );
            continue;
          }

          this.equivalentFilledNames.add(targetName);
          const current = this.values[targetName] ?? null;
          // Skip if already equal (handle both number and string comparisons)
          if (typeof current === typeof next) {
            if (typeof current === 'number' && nearlyEqual(current, next)) {
              continue;
            }
            if (typeof current === 'string' && current === next) {
              continue;
            }
          }
          this.values[targetName] = next;
          this.missingNeeds.delete(targetName);
        }
      }

      // Handle string sources (string → number/string conversion)
      if (stringCount === 1 && stringSource !== undefined) {
        const value = this.values[stringSource.name];
        if (typeof value !== 'string') {
          continue;
        }
        for (const [targetName, convert] of Object.entries(
          stringSource.equivalent ?? {},
        )) {
          if (
            targetName === stringSource.name ||
            this.pinnedNames.has(targetName)
          ) {
            continue;
          }
          const target = this.variablesByName.get(targetName);
          if (target === undefined) {
            continue;
          }
          if (!this.shouldAutoUpdate(targetName)) {
            continue;
          }
          let next: number | string;
          try {
            next = convert(value);
          } catch (error) {
            this.addError(
              `${stringSource.label} could not convert to ${target.label}: ` +
                `${errorMessage(error)}`,
            );
            continue;
          }

          this.equivalentFilledNames.add(targetName);
          const current = this.values[targetName] ?? null;
          // Skip if already equal (handle both number and string comparisons)
          if (typeof current === typeof next) {
            if (typeof current === 'number' && nearlyEqual(current, next)) {
              continue;
            }
            if (typeof current === 'string' && current === next) {
              continue;
            }
          }
          this.values[targetName] = next;
          this.missingNeeds.delete(targetName);
        }
      }
    }
  }

  /**
   * Moves every wired value from its source to its destination, converting
   * units for numbers. Returns true when any value changed, which starts
   * another refinement round. `takeFrom` names the source; the source may
   * carry the matching `sendTo`, but only `takeFrom` drives the transfer.
   */
  private applyWires(): boolean {
    let changed = false;
    for (const variable of this.variableList) {
      const sourceName = variable.takeFrom;
      if (sourceName === undefined) {
        continue;
      }
      const source = this.variablesByName.get(sourceName);
      if (source === undefined) {
        continue;
      }
      if (!this.shouldAutoUpdate(variable.name)) {
        continue;
      }
      const raw = this.values[sourceName] ?? null;
      const next = wireValue(source, raw, variable);
      const current = this.values[variable.name] ?? null;
      if (nearlyEqual(current, next)) {
        continue;
      }
      this.values[variable.name] = next;
      this.missingNeeds.delete(variable.name);
      changed = true;
    }
    return changed;
  }

  /**
   * True when a `missing` result should leave an equivalent-filled value in
   * place. The group supplied it during this recompute and it is a usable
   * value, so solving the variable from another form must not erase it.
   */
  private keepEquivalentValue(name: string, kind: 'number' | 'text'): boolean {
    if (!this.equivalentFilledNames.has(name)) {
      return false;
    }
    const value = this.values[name];
    if (kind === 'number') {
      return typeof value === 'number' && Number.isFinite(value);
    }
    return typeof value === 'string';
  }

  private computeNumber(
    name: string,
    variable: NumberVariableDefinition,
  ): boolean {
    const computable = variable.computable;
    if (computable === undefined) {
      return false;
    }

    let result: unknown;
    try {
      result = computable(Object.freeze({ ...this.values }));
    } catch (error) {
      this.addError(`${variable.label} failed: ${errorMessage(error)}`);
      return false;
    }

    if (isUnchanged(result)) {
      return false;
    }

    let next: CalcValue;
    if (isMissing(result)) {
      if (this.keepEquivalentValue(name, 'number')) {
        return false;
      }
      this.missingNeeds.set(name, [...result.needs]);
      next = null;
    } else if (typeof result !== 'number' || !Number.isFinite(result)) {
      this.addError(`${variable.label} produced a non-finite value.`);
      return false;
    } else {
      next = result;
    }

    const current = this.values[name] ?? null;
    if (nearlyEqual(current, next)) {
      return false;
    }
    this.values[name] = next;
    return variable.input !== false;
  }

  private computeText(name: string, variable: TextVariableDefinition): boolean {
    const computable = variable.computable;
    if (computable === undefined) {
      return false;
    }

    let result: unknown;
    try {
      result = computable(Object.freeze({ ...this.values }));
    } catch (error) {
      this.addError(`${variable.label} failed: ${errorMessage(error)}`);
      return false;
    }

    if (isUnchanged(result)) {
      return false;
    }

    let next: CalcValue;
    if (isMissing(result)) {
      if (this.keepEquivalentValue(name, 'text')) {
        return false;
      }
      this.missingNeeds.set(name, [...result.needs]);
      next = null;
    } else if (typeof result !== 'string') {
      this.addError(`${variable.label} produced a non-text value.`);
      return false;
    } else {
      next = result;
    }

    const current = this.values[name] ?? null;
    if (current === next) {
      return false;
    }
    this.values[name] = next;
    return variable.input !== false;
  }

  private computeTableSelect(variable: TableSelectVariableDefinition): boolean {
    const binding = this.tableSelects.get(variable.name);
    if (binding === undefined) {
      return false;
    }
    // Bound selects (those with a parent tableSelect) follow their parent.
    if (variable.tableSelect !== undefined) {
      // A cleared parent leaves every linked value as a custom choice. Do not
      // rewrite this select from the empty parent.
      if (this.selectedKey(variable.tableSelect) === null) {
        return false;
      }
      const next = this.deriveSelectionKey(binding);
      const current = this.values[variable.name] ?? null;
      if (current === next) {
        return false;
      }
      this.values[variable.name] = next;
      this.missingNeeds.delete(variable.name);
      return variable.input !== false;
    }
    // Standalone select: check for referencing fields first.
    const referencingFields = this.tableFieldsBySelect.get(variable.name) ?? [];
    if (referencingFields.length > 0) {
      // Driven by referencing fields. Try to derive when at least one has
      // a finite value; leave current value alone when none do.
      const hasFiniteFields = referencingFields.some((field) => {
        const value = this.values[field.variable.name];
        return typeof value === 'number' && Number.isFinite(value);
      });
      if (!hasFiniteFields) {
        return false;
      }
      // Derive from referencing field values.
      const next = this.deriveSelectionKey(binding);
      const current = this.values[variable.name] ?? null;
      if (current === next) {
        return false;
      }
      this.values[variable.name] = next;
      this.missingNeeds.delete(variable.name);
      return variable.input !== false;
    }
    // No referencing fields — apply default if valid and current is unset.
    const current = this.values[variable.name] ?? null;
    if (current !== null) {
      return false;
    }
    const defaultKey = variable.default;
    if (defaultKey === undefined) {
      return false;
    }
    const row = findRow(binding.table, defaultKey);
    if (row === undefined || !rowMatchesFilter(row, variable.filter)) {
      return false;
    }
    this.values[variable.name] = defaultKey;
    this.missingNeeds.delete(variable.name);
    return variable.input !== false;
  }

  private computeTableField(name: string, binding: TableFieldBinding): boolean {
    const next = this.deriveTableFieldValue(binding);
    if (next === null) {
      return false;
    }
    const current = this.values[name] ?? null;
    if (nearlyEqual(current, next)) {
      return false;
    }
    this.values[name] = next;
    this.missingNeeds.delete(name);
    return binding.variable.input !== false;
  }

  /**
   * True when at least one field reading this select holds a finite number that
   * could be matched against a row.
   */
  private hasMatchableField(binding: TableSelectBinding): boolean {
    for (const field of this.tableFieldsBySelect.get(binding.variable.name) ??
      []) {
      const value = this.values[field.variable.name];
      if (typeof value === 'number' && Number.isFinite(value)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Row whose columns best match the values entered in the referencing fields,
   * ranked by the sum of squared differences. A row is skipped when any
   * referencing field has no value for it (or the value cannot be read).
   */
  private closestRowKey(binding: TableSelectBinding): string | null {
    const fields = this.tableFieldsBySelect.get(binding.variable.name) ?? [];
    const targets = fields
      .map((field) => ({ field, value: this.values[field.variable.name] }))
      .filter(
        (entry): entry is { field: TableFieldBinding; value: number } =>
          typeof entry.value === 'number' && Number.isFinite(entry.value),
      );
    if (targets.length === 0) {
      return null;
    }

    let bestKey: string | null = null;
    let bestError = Number.POSITIVE_INFINITY;
    for (const row of binding.table.rows) {
      if (!rowMatchesFilter(row, binding.variable.filter)) {
        continue;
      }
      let error = 0;
      let usable = true;
      for (const { field, value } of targets) {
        const candidate = this.rowFieldValue(field, row);
        if (candidate === null) {
          usable = false;
          break;
        }
        const delta = candidate - value;
        error += delta * delta;
      }
      if (!usable) {
        continue;
      }
      const key = rowKey(binding.table, row);
      if (key === null) {
        continue;
      }
      if (error < bestError) {
        bestError = error;
        bestKey = key;
      }
    }
    return bestKey;
  }

  /**
   * Value a row offers a field in the field's base unit, or null when the row
   * has no usable value. Unlike `deriveTableFieldValue` this reports nothing;
   * it is used to rank candidate rows before one is chosen. A multi-axis
   * lookup is read at the standard point, because its axes cannot be inverted
   * from a single value; a one-axis lookup is read at its variable's value.
   */
  private rowFieldValue(
    binding: TableFieldBinding,
    row: TableRow,
  ): number | null {
    if (binding.lookup !== undefined) {
      const cell = lookupCellOf(row[binding.column.key]);
      if (cell === null) {
        return null;
      }
      const { coords, standards } = this.lookupQuery(
        binding,
        binding.lookup.axes.length >= 2,
      );
      const sampled = interpolateLookup(cell, coords, standards);
      if (sampled === null) {
        return null;
      }
      return convertUnit(sampled, binding.columnUnit, binding.variable.unit);
    }

    const cell = numericCell(row[binding.column.key]);
    if (cell === null) {
      return null;
    }
    return convertUnit(cell, binding.columnUnit, binding.variable.unit);
  }

  /**
   * Brute-force search for the single row matching every referencing field
   * that currently has a value. No matches or several matches select nothing.
   * A linked select whose value is null is a custom choice and cannot match a
   * row, so it blocks the selection. A lookup field that varies with another
   * variable is skipped: its cell cannot be inverted from a single value. One
   * that reads only at its standard point (no axis variable) still identifies
   * a row.
   */
  private deriveSelectionKey(binding: TableSelectBinding): string | null {
    const selectField = this.selectFields.get(binding.variable.name);
    if (selectField !== undefined) {
      return this.deriveSelectFieldKey(selectField);
    }
    const constraints = (
      this.tableFieldsBySelect.get(binding.variable.name) ?? []
    )
      .filter(
        (field) =>
          field.lookup === undefined ||
          field.lookup.axes.every((axis) => axis.variable === null),
      )
      .map((field) => ({
        field,
        value: this.values[field.variable.name],
      }))
      .filter(
        (entry): entry is { field: TableFieldBinding; value: number } =>
          typeof entry.value === 'number' && Number.isFinite(entry.value),
      );
    if (constraints.length === 0) {
      return null;
    }

    // A linked select has to match the row too. Null means the user cleared it
    // to a custom value, which no row can reproduce.
    const selectConstraints = (
      this.selectFieldsBySelect.get(binding.variable.name) ?? []
    ).map((select) => ({
      select,
      value: this.values[select.variable.name],
    }));
    if (selectConstraints.some(({ value }) => typeof value !== 'string')) {
      return null;
    }

    const matches = binding.table.rows.filter((row) => {
      if (!rowMatchesFilter(row, binding.variable.filter)) {
        return false;
      }
      if (
        !selectConstraints.every(
          ({ select, value }) => textCell(row[select.column.key]) === value,
        )
      ) {
        return false;
      }
      return constraints.every(({ field, value }) => {
        const candidate = this.rowFieldValue(field, row);
        return candidate !== null && nearlyEqual(candidate, value);
      });
    });
    if (matches.length !== 1) {
      return null;
    }
    const [match] = matches;
    return match === undefined ? null : rowKey(binding.table, match);
  }

  /**
   * Row key a select reads from its parent select's row. Returns null when no
   * parent row is chosen, the cell is empty, or the named row is missing from
   * this select's own table (or hidden by its filter).
   */
  private deriveSelectFieldKey(binding: SelectFieldBinding): string | null {
    const parentKey = this.selectedKey(binding.selectName);
    if (parentKey === null) {
      return null;
    }
    const parentRow = findRow(binding.parentTable, parentKey);
    if (parentRow === undefined) {
      return null;
    }
    const key = textCell(parentRow[binding.column.key]);
    if (key === null) {
      return null;
    }
    const own = this.tableSelects.get(binding.variable.name);
    if (own === undefined) {
      return null;
    }
    const row = findRow(own.table, key);
    if (row === undefined || !rowMatchesFilter(row, binding.variable.filter)) {
      return null;
    }
    return key;
  }

  private deriveTableFieldValue(binding: TableFieldBinding): number | null {
    const selected = this.tableSelects.get(binding.selectName);
    if (selected === undefined) {
      return null;
    }
    const key = this.selectedKey(binding.selectName);
    if (key === null) {
      return null;
    }
    const row = findRow(selected.table, key);
    if (row === undefined) {
      this.addError(
        `Row "${key}" is missing from table "${selected.table.id}".`,
      );
      return null;
    }

    if (binding.lookup !== undefined) {
      const cell = lookupCellOf(row[binding.column.key]);
      if (cell === null) {
        this.addError(
          `${binding.column.label} is empty or malformed for row "${key}".`,
        );
        return null;
      }
      const { coords, standards } = this.lookupQuery(binding, false);
      const sampled = interpolateLookup(cell, coords, standards);
      if (sampled === null) {
        this.addError(
          `${binding.column.label} cannot be interpolated for row "${key}".`,
        );
        return null;
      }
      return convertUnit(sampled, binding.columnUnit, binding.variable.unit);
    }

    const cell = numericCell(row[binding.column.key]);
    if (cell === null) {
      this.addError(`${binding.column.label} is empty for row "${key}".`);
      return null;
    }
    return convertUnit(cell, binding.columnUnit, binding.variable.unit);
  }

  private setValue(name: string, value: CalcValue): void {
    this.values[name] = value;
    this.pinnedNames.add(name);
    this.missingNeeds.delete(name);
    this.lastTouchedName = name;
    if (value !== null) {
      this.resolvePinnedDeadlock();
    }

    // Auto-compute calculators defer to a debounced computeState run.
    if (this.hasAutoComputeState && !this.isRunning) {
      this.scheduleAutoCompute();
    } else {
      this.recompute();
    }
  }

  /** Schedules a debounced re-run of computeState. Cancels any pending timer. */
  private scheduleAutoCompute(): void {
    if (this.isRunning) {
      // Defer until the current run finishes.
      this.needsAutoCompute = true;
      return;
    }
    if (this.autoComputeTimer !== null) {
      clearTimeout(this.autoComputeTimer);
    }
    this.autoComputeTimer = setTimeout(() => {
      this.autoComputeTimer = null;
      this.runAutoCompute().catch(() => {
        // Errors are reported via addError inside runAutoCompute.
      });
    }, 300);
  }

  /** Runs computeState with automatic abort of any previous in-flight run. */
  private async runAutoCompute(): Promise<void> {
    const compute = this.definition.computeState;
    if (compute === undefined) {
      return;
    }

    // Abort any prior in-flight run so only the latest result wins.
    this.cancelComputeState();

    const controller = new AbortController();
    this.runController = controller;
    this.clearDisplay();
    this.errorMessages = [];
    this.emit();

    const snapshot = Object.freeze({ ...this.values });
    const context: ComputeStateContext = {
      signal: controller.signal,
      display: (content, dispose) => {
        this.addDisplayItem(controller, content, dispose);
      },
    };

    try {
      const result = await compute(snapshot, context);
      if (!controller.signal.aborted) {
        this.applyComputedState(result);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        this.addError(
          `${this.definition.title} failed: ${errorMessage(error)}`,
        );
      }
    } finally {
      if (this.runController === controller) {
        this.runController = null;
      }
      this.emit();
    }
  }

  /**
   * A user edit of one table column makes the other numeric columns stale.
   * Clear them and unpin the select so the edited value alone decides which
   * row matches. Linked selects are left alone: a null select is a custom
   * choice, and setting a field must not unset it.
   */
  private prepareTableFieldEdit(name: string, value: number | null): void {
    const binding = this.tableFields.get(name);
    if (binding === undefined) {
      return;
    }
    this.pinnedNames.delete(binding.selectName);
    if (value === null) {
      return;
    }
    for (const sibling of this.tableFieldsBySelect.get(binding.selectName) ??
      []) {
      if (sibling.variable.name === name) {
        continue;
      }
      this.values[sibling.variable.name] = null;
      this.pinnedNames.delete(sibling.variable.name);
      this.missingNeeds.delete(sibling.variable.name);
    }
  }

  /**
   * A user picks one row of a select that is driven by a parent select. When
   * the parent no longer implies that row, clear the parent select so the
   * hand-picked value stands as a custom choice. Linked fields keep their
   * values; a cleared select only means they are custom.
   */
  private prepareSelectFieldEdit(name: string, key: string | null): void {
    const binding = this.selectFields.get(name);
    if (binding === undefined) {
      return;
    }
    if (this.deriveSelectFieldKey(binding) === key) {
      return;
    }
    this.clearSelectAncestors(binding.selectName);
  }

  /**
   * Clears a select and every select above it in a bound-select chain,
   * unpinning them so the next recompute can fill them again. Linked field
   * variables are never touched: a null select means they are all custom.
   */
  private clearSelectAncestors(name: string): void {
    let current: string | null = name;
    while (current !== null) {
      this.values[current] = null;
      this.pinnedNames.delete(current);
      this.missingNeeds.delete(current);
      current = this.selectFields.get(current)?.selectName ?? null;
    }
  }

  /**
   * A user edit of one equivalent variable makes the rest of its group stale.
   * Clear and unpin the siblings so the edited value is the only known member
   * and the others refill from it during the next recompute.
   */
  private prepareEquivalentEdit(name: string, value: number | null): void {
    if (value === null) {
      return;
    }
    const variable = this.variablesByName.get(name);
    if (variable === undefined || !isNumberVariable(variable)) {
      return;
    }
    if (variable.equivalent === undefined) {
      return;
    }
    const group = this.equivalentGroups.find((members) =>
      members.includes(name),
    );
    if (group === undefined) {
      return;
    }
    for (const member of group) {
      if (member === name) {
        continue;
      }
      this.values[member] = null;
      this.pinnedNames.delete(member);
      this.missingNeeds.delete(member);
    }
  }

  /**
   * Clear and unpin all siblings so a string change can drive the
   * group during the next recompute.
   */
  private prepareEquivalentTextEdit(name: string, value: string): void {
    if (value === null) {
      return;
    }
    const variable = this.variablesByName.get(name);
    if (variable === undefined || !isTextVariable(variable)) {
      return;
    }
    if (variable.equivalent === undefined) {
      return;
    }
    const group = this.equivalentGroups.find((members) =>
      members.includes(name),
    );
    if (group === undefined) {
      return;
    }
    for (const member of group) {
      if (member === name) {
        continue;
      }
      this.values[member] = null;
      this.pinnedNames.delete(member);
      this.missingNeeds.delete(member);
    }
  }

  /**
   * If every derived value the user can pin is pinned, a change would leave
   * the state untouched. Unpin one value so the runtime recomputes it from the
   * user's inputs instead of displaying contradictory values.
   *
   * Read-only derived values do not take part: they are filled by the solver
   * and can never be pinned by an edit, so counting them would stop the
   * deadlock check from ever firing.
   *
   * The candidate is the first editable variable in compute order that can
   * actually be computed from the current values. Falling back to a variable
   * with missing dependencies would clear it and leave the state incomplete,
   * which looks like a valid calculation but is not. If nothing is computable,
   * the most recently used variable is used instead.
   *
   * When the touched variable is the only computable one there is nothing to
   * solve, so the typed value is kept as is instead of being recomputed from
   * sources that may not exist.
   */
  private resolvePinnedDeadlock(): void {
    if (this.hasComputeState) {
      return;
    }
    const allPinned = this.derivedNames.every(
      (name) => !this.isEditable(name) || this.pinnedNames.has(name),
    );
    if (!allPinned) {
      return;
    }
    const candidates = this.order.filter(
      (name) => name !== this.lastTouchedName && this.isEditable(name),
    );
    if (candidates.length === 0) {
      return;
    }
    const candidate =
      candidates.find((name) => this.canCompute(name)) ?? candidates[0];
    if (candidate !== undefined) {
      this.pinnedNames.delete(candidate);
    }
  }

  /**
   * True when the variable can produce a value from the current state. Used to
   * avoid unpinning a variable that would only report missing dependencies.
   */
  private canCompute(name: string): boolean {
    const variable = this.requireVariable(name);
    if (variable.takeFrom !== undefined) {
      return false;
    }
    if (isTableSelectVariable(variable)) {
      const binding = this.tableSelects.get(name);
      return binding !== undefined && this.deriveSelectionKey(binding) !== null;
    }
    if (isTextVariable(variable)) {
      const compute = variable.computable;
      if (compute === undefined) {
        return false;
      }
      try {
        const result: unknown = compute(Object.freeze({ ...this.values }));
        return (
          !isUnchanged(result) &&
          !isMissing(result) &&
          typeof result === 'string'
        );
      } catch {
        return false;
      }
    }
    // Headings cannot be computed.
    if (isHeadingVariable(variable)) {
      return false;
    }
    const field = this.tableFields.get(name);
    if (field !== undefined) {
      return this.deriveTableFieldValue(field) !== null;
    }
    const computable = variable.computable;
    if (computable === undefined) {
      return false;
    }
    try {
      const result: unknown = computable(Object.freeze({ ...this.values }));
      if (isUnchanged(result) || isMissing(result)) {
        return false;
      }
      return typeof result === 'number' && Number.isFinite(result);
    } catch {
      return false;
    }
  }

  /**
   * A pinned value must agree with what the rest of the state implies. A
   * contradictory set (a hand-edited bookmark or a stale table row) would
   * otherwise look like a valid result because nothing is left to compute.
   */
  private reportConflictingValues(): void {
    const conflicting: string[] = [];
    for (const name of this.derivedNames) {
      if (!this.pinnedNames.has(name)) {
        continue;
      }
      const variable = this.requireVariable(name);
      const current = this.values[name] ?? null;
      if (current === null) {
        continue;
      }
      if (this.valueDisagrees(name, variable, current)) {
        conflicting.push(variable.label);
      }
    }
    if (conflicting.length === 0) {
      return;
    }
    const subject = joinWithAnd(conflicting);
    const verdict =
      conflicting.length === 1
        ? 'does not match the other values.'
        : 'cannot all hold at once.';
    this.addError(`${subject} ${verdict} ` + 'Press Calculate on a value.');
  }

  private valueDisagrees(
    name: string,
    variable: VariableDefinition,
    current: CalcValue,
  ): boolean {
    if (variable.takeFrom !== undefined) {
      // A wired value is defined by its source, not by a formula.
      return false;
    }
    if (isTableSelectVariable(variable)) {
      const binding = this.tableSelects.get(name);
      if (binding === undefined) {
        return false;
      }
      const derived = this.deriveSelectionKey(binding);
      return derived !== null && derived !== current;
    }

    if (isTextVariable(variable)) {
      const compute = variable.computable;
      if (compute === undefined) {
        return false;
      }
      let result: unknown;
      try {
        result = compute(Object.freeze({ ...this.values, [name]: null }));
      } catch {
        return false;
      }
      if (
        isUnchanged(result) ||
        isMissing(result) ||
        typeof result !== 'string'
      ) {
        return false;
      }
      return current !== result;
    }

    // Headings don't have values that can disagree.
    if (isHeadingVariable(variable)) {
      return false;
    }

    const field = this.tableFields.get(name);
    if (field !== undefined) {
      const derived = this.deriveTableFieldValue(field);
      if (derived === null) {
        return false;
      }
      return typeof current !== 'number' || !nearlyEqual(current, derived);
    }

    const computable = variable.computable;
    if (computable === undefined) {
      return false;
    }
    let result: unknown;
    try {
      result = computable(Object.freeze({ ...this.values, [name]: null }));
    } catch {
      return false;
    }
    if (isUnchanged(result) || isMissing(result)) {
      return false;
    }

    if (typeof result !== 'number' || !Number.isFinite(result)) {
      return false;
    }

    const threshold = variable.settlingThreshold;

    return (
      typeof current !== 'number' || !nearlyEqual(current, result, threshold)
    );
  }

  private runValidators(): void {
    const issues: ValidationIssue[] = [];
    for (const variable of this.variableList) {
      const validate = variable.validate;
      if (validate === undefined) {
        continue;
      }
      let result: readonly string[] | string | void;
      try {
        result = validate(Object.freeze({ ...this.values }));
      } catch (error) {
        issues.push({
          variable: variable.name,
          label: variable.label,
          message: `Validation failed: ${errorMessage(error)}`,
        });
        continue;
      }
      for (const message of normalizeMessages(result)) {
        const trimmed = message.trim();
        if (trimmed !== '') {
          issues.push({
            variable: variable.name,
            label: variable.label,
            message: trimmed,
          });
        }
      }
    }
    this.issues = issues;
  }

  private assertValidState(state: CalcState, includeDerived: boolean): void {
    if (typeof state !== 'object' || state === null || Array.isArray(state)) {
      throw new StateLoadError('Saved state must be an object.');
    }
    for (const key of Object.keys(state)) {
      if (!this.variablesByName.has(key)) {
        throw new StateLoadError(`Saved state has unknown variable "${key}".`);
      }
    }
    for (const variable of this.variableList) {
      if (!Object.hasOwn(state, variable.name)) {
        if (includeDerived || this.isEditable(variable.name)) {
          throw new StateLoadError(
            `Saved state is missing variable "${variable.name}".`,
          );
        }
        continue;
      }
      if (!includeDerived && !this.isEditable(variable.name)) {
        // Non-editable values are not saved and are ignored when present.
        continue;
      }
      const value = state[variable.name] ?? null;
      if (value === null) {
        continue;
      }
      if (isTableSelectVariable(variable)) {
        const binding = this.tableSelects.get(variable.name);
        if (typeof value !== 'string' || binding === undefined) {
          throw new StateLoadError(
            `Saved value for "${variable.name}" is not a valid table row.`,
          );
        }
        const row = findRow(binding.table, value);
        if (row === undefined) {
          throw new StateLoadError(
            `Saved value for "${variable.name}" is not a valid table row.`,
          );
        }
        if (!rowMatchesFilter(row, variable.filter)) {
          throw new StateLoadError(
            `Saved value for "${variable.name}" is a row hidden by the filter.`,
          );
        }
        continue;
      }
      if (isTextVariable(variable)) {
        if (typeof value !== 'string') {
          throw new StateLoadError(
            `Saved value for "${variable.name}" must be text.`,
          );
        }
        continue;
      }
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new StateLoadError(
          `Saved value for "${variable.name}" must be a finite number.`,
        );
      }
    }
  }

  private addError(message: string): void {
    if (!this.errorMessages.includes(message)) {
      this.errorMessages.push(message);
    }
  }

  /** Removes every display item, running its dispose hook. */
  private clearDisplay(): void {
    const items = this.displayItems;
    this.displayItems = [];
    for (const item of items) {
      item.dispose?.();
    }
  }

  /** Adds one display item for the current run, ignoring late callbacks. */
  private addDisplayItem(
    controller: AbortController,
    content: OutputDisplayContent,
    dispose: (() => void) | undefined,
  ): void {
    if (controller.signal.aborted || this.runController !== controller) {
      dispose?.();
      return;
    }
    this.displayItems.push(
      dispose === undefined ? { content } : { content, dispose },
    );
    this.emit();
  }

  /**
   * Merges the state returned by `computeState`. Unknown keys and values of
   * the wrong type are ignored so a faulty calculation cannot corrupt the
   * runtime.
   */
  private applyComputedState(result: CalcState): void {
    if (
      typeof result !== 'object' ||
      result === null ||
      Array.isArray(result)
    ) {
      this.addError('Calculation returned an invalid state.');
      return;
    }
    for (const [name, value] of Object.entries(result)) {
      if (!this.variablesByName.has(name)) {
        continue;
      }
      const candidate: unknown = value;
      if (
        candidate !== null &&
        typeof candidate !== 'number' &&
        typeof candidate !== 'string'
      ) {
        continue;
      }
      this.values[name] = value;
    }
    this.recompute();
  }

  private requireVariable(name: string): VariableDefinition {
    const variable = this.variablesByName.get(name);
    if (variable === undefined) {
      throw new RangeError(`Unknown variable "${name}".`);
    }
    return variable;
  }

  private requireTableSelect(name: string): TableSelectBinding {
    const binding = this.tableSelects.get(name);
    if (binding === undefined) {
      throw new RangeError(`Variable "${name}" is not a table select.`);
    }
    return binding;
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}

function normalizeMessages(
  result: readonly string[] | string | void,
): readonly string[] {
  if (typeof result === 'string') {
    return [result];
  }
  if (Array.isArray(result)) {
    return result.map((entry) => String(entry));
  }
  return [];
}

function joinWithAnd(items: readonly string[]): string {
  if (items.length <= 1) {
    return items.join('');
  }
  if (items.length === 2) {
    return `${items[0]} and ${items[1]}`;
  }
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

/**
 * Collects the numeric variables joined by their `equivalent` links into
 * connected components. Every component names one quantity expressed several
 * ways (area, diameter, and radius), so the runtime can fill the group from
 * whichever single member already holds a value.
 */
function buildEquivalentGroups(
  variables: readonly VariableDefinition[],
): readonly (readonly string[])[] {
  const neighbours = new Map<string, Set<string>>();
  const link = (from: string, to: string): void => {
    const links = neighbours.get(from) ?? new Set<string>();
    links.add(to);
    neighbours.set(from, links);
  };
  for (const variable of variables) {
    if (!(isNumberVariable(variable) || isTextVariable(variable))) {
      continue;
    }
    for (const target of Object.keys(variable.equivalent ?? {})) {
      link(variable.name, target);
    }
  }

  const groups: string[][] = [];
  const seen = new Set<string>();
  for (const name of neighbours.keys()) {
    if (seen.has(name)) {
      continue;
    }
    const group: string[] = [];
    const stack = [name];
    seen.add(name);
    while (stack.length > 0) {
      const current = stack.pop();
      if (current === undefined) {
        continue;
      }
      group.push(current);
      for (const next of neighbours.get(current) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          stack.push(next);
        }
      }
    }
    groups.push(group);
  }
  return groups;
}

/** Resolves a definition's config, filling defaults for missing entries. */
function resolveConfig(
  definition: CalculatorDefinition,
  config: CalculatorConfig | undefined,
): CalculatorConfig {
  const resolved: Record<string, ConfigValue> = {};
  for (const field of definition.config ?? []) {
    resolved[field.name] = normalizeConfigValue(field, config?.[field.name]);
  }
  return resolved;
}

/** Coerces one provided config value to the field's kind and range. */
function normalizeConfigValue(
  field: ConfigFieldDefinition,
  value: ConfigValue | undefined,
): ConfigValue {
  switch (field.kind) {
    case 'number': {
      const fallback = typeof field.default === 'number' ? field.default : 0;
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        return clampToRange(fallback, field);
      }
      return clampToRange(value, field);
    }
    case 'boolean':
      return typeof value === 'boolean' ? value : field.default === true;
    case 'select': {
      const options = field.options ?? [];
      if (typeof value === 'string' && options.includes(value)) {
        return value;
      }
      const fallback = String(field.default ?? '');
      return options.includes(fallback) ? fallback : (options[0] ?? '');
    }
    case 'string':
      return typeof value === 'string' ? value : String(field.default ?? '');
  }
}

function clampToRange(value: number, field: ConfigFieldDefinition): number {
  let bounded = value;
  if (field.min !== undefined && bounded < field.min) {
    bounded = field.min;
  }
  if (field.max !== undefined && bounded > field.max) {
    bounded = field.max;
  }
  return bounded;
}

/**
 * Builds the variable list for a config. When the definition supplies a
 * builder its result is validated here; a plain definition reuses the list it
 * already declares.
 */
function buildVariableList(
  definition: CalculatorDefinition,
  config: CalculatorConfig,
): readonly VariableDefinition[] {
  const build = definition.buildVariables;
  if (build === undefined) {
    return definition.variables;
  }
  let variables: readonly VariableDefinition[];
  try {
    variables = build(config);
  } catch (error) {
    throw new CalculatorDefinitionError(
      `${definition.title} could not build its variables: ` +
        `${errorMessage(error)}`,
    );
  }
  validateVariableList(variables);
  return variables;
}

/** True when two configs hold the same entries. */
function configEquals(
  left: CalculatorConfig,
  right: CalculatorConfig,
): boolean {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    if (left[key] !== right[key]) {
      return false;
    }
  }
  return true;
}

/**
 * Converts a source value for transport over a wire. Numbers are converted
 * from the source's base unit into the destination's; text and table keys are
 * copied unchanged (two wired selects are required to share a table).
 * Dimensionless unit "1" passes through raw values without conversion.
 */
function wireValue(
  source: VariableDefinition,
  raw: CalcValue,
  target: VariableDefinition,
): CalcValue {
  if (
    typeof raw === 'number' &&
    isNumberVariable(source) &&
    isNumberVariable(target)
  ) {
    // Skip conversion for dimensionless "1" unit - passes raw value through
    if (isDimensionless(source.unit) || isDimensionless(target.unit)) {
      return raw;
    }
    return convertUnit(raw, source.unit, target.unit);
  }
  return raw;
}
