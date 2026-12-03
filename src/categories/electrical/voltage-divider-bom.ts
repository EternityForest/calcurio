/**
 * Voltage divider BOM optimizer. Given a set of dividers, each with a total
 * impedance and an output voltage, it searches E24 resistor pairs for each
 * divider and then every combination of those pairs. The results are ranked by
 * the bill of materials they need: distinct values in the E24, E12, E6, E3,
 * and power-of-ten classes, cheapest class first, and then by ratio accuracy.
 *
 * The search is exhaustive, so the calculator runs on demand: press Run
 * simulation to score the current targets, and cancel a run that is taking
 * too long after loosening the tolerances.
 */

import { errorMessage } from '../../framework/errors.js';
import type { ComputeStateContext } from '../../framework/output.js';
import type {
  CalcState,
  CalculatorConfig,
  CalculatorDefinition,
  VariableDefinition,
} from '../../framework/types.js';
import { unchanged } from '../../framework/unchanged.js';
import {
  BomSearchLimitError,
  combineDividers,
  dividerCandidates,
  e24Values,
} from './bom-search.js';
import type {
  CombineResult,
  DividerOption,
  DividerTarget,
  ResistorValue,
} from './bom-search.js';
import { formatPreferredValue } from './e-series.js';

/** Practical limits for how many dividers one run will optimize. */
const MIN_DIVIDERS = 1;
const MAX_DIVIDERS = 6;
/** Divider count a fresh calculator starts with. */
const DEFAULT_DIVIDERS = 2;

/** How many ranked solutions to show. */
const SOLUTION_LIMIT = 100;

/** Resistor values the search may use, in ohms. */
const MIN_RESISTANCE = 1;
const MAX_RESISTANCE = 10e6;

/** The preferred values, built once and shared by every run. */
let preferredValues: readonly ResistorValue[] | null = null;

/** Every E24 value the search considers. */
function searchValues(): readonly ResistorValue[] {
  preferredValues ??= e24Values(MIN_RESISTANCE, MAX_RESISTANCE);
  return preferredValues;
}

/** Clamps the configured divider count to a usable range. */
function dividerCount(config: CalculatorConfig): number {
  const raw = Number(config['nDividers'] ?? DEFAULT_DIVIDERS);
  if (!Number.isFinite(raw)) {
    return MIN_DIVIDERS;
  }
  return Math.max(MIN_DIVIDERS, Math.min(MAX_DIVIDERS, Math.round(raw)));
}

/** Name of divider `index`'s total impedance, counting from 1. */
function impedanceName(index: number): string {
  return `impedance_${index}`;
}

/** Name of divider `index`'s input voltage, counting from 1. */
function inputName(index: number): string {
  return `vin_${index}`;
}

/** Name of divider `index`'s target output voltage, counting from 1. */
function outputName(index: number): string {
  return `vout_${index}`;
}

/** Name of divider `index`'s realized ratio, counting from 1. */
function ratioName(index: number): string {
  return `ratio_${index}`;
}

/** Name of divider `index`'s impedance tolerance, counting from 1. */
function impedanceToleranceName(index: number): string {
  return `impedanceTolerance_${index}`;
}

/** Name of divider `index`'s ratio tolerance, counting from 1. */
function ratioToleranceName(index: number): string {
  return `ratioTolerance_${index}`;
}

/** Reads a finite numeric value from calculator state. */
function stateNumber(state: Readonly<CalcState>, name: string): number | null {
  const value = state[name];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Builds the variable list for a configured number of dividers. */
function buildVariables(
  config: CalculatorConfig,
): readonly VariableDefinition[] {
  const count = dividerCount(config);
  const vars: VariableDefinition[] = [];

  for (let index = 1; index <= count; index += 1) {
    vars.push({
      kind: 'heading',
      name: `divider${index}Heading`,
      label: `Divider ${index}`,
      description: 'Targets and tolerances for one divider.',
    });
    vars.push({
      name: impedanceName(index),
      label: 'Total impedance',
      unit: 'ohm',
      defaultDisplayUnit: 'kohm',
      default: 1000_000,
      description: 'Sum of the two resistors in this divider.',
      validate: (state) => {
        const value = stateNumber(state, impedanceName(index));
        return value !== null && value <= 0
          ? 'The total impedance must be greater than zero.'
          : undefined;
      },
    });
    vars.push({
      name: inputName(index),
      label: 'Input voltage',
      unit: 'V',
      default: 5,
      description: 'Voltage applied across the divider.',
      validate: (state) => {
        const value = stateNumber(state, inputName(index));
        return value !== null && value <= 0
          ? 'The input voltage must be greater than zero.'
          : undefined;
      },
    });
    vars.push({
      name: outputName(index),
      label: 'Output voltage',
      unit: 'V',
      default: 2.5,
      description: 'Wanted voltage at the tap, below the input.',
      validate: (state) => {
        const vout = stateNumber(state, outputName(index));
        const vin = stateNumber(state, inputName(index));
        if (vout === null) {
          return undefined;
        }
        if (vout <= 0) {
          return 'The output voltage must be greater than zero.';
        }
        return vin !== null && vout >= vin
          ? 'The output voltage must be below the input voltage.'
          : undefined;
      },
    });
    vars.push({
      name: impedanceToleranceName(index),
      label: 'Impedance tolerance',
      unit: '1',
      defaultDisplayUnit: 'percent',
      default: 0.5,
      description:
        'How far the sum of the two resistors may drift from the target ' +
        'impedance, as a percentage.',
      validate: (state) => toleranceError(state, impedanceToleranceName(index)),
    });
    vars.push({
      name: ratioToleranceName(index),
      label: 'Ratio tolerance',
      unit: '1',
      defaultDisplayUnit: 'percent',
      default: 0.01,
      description:
        'How far this divider ratio may drift from its target, as a ' +
        'percentage. Smaller values find fewer but tighter dividers.',
      validate: (state) => toleranceError(state, ratioToleranceName(index)),
    });
    vars.push({
      name: ratioName(index),
      label: 'Divider ratio',
      unit: '1',
      defaultDisplayUnit: 'percent',
      editable: false,
      description:
        'Ratio the best solution achieves, filled in by Run simulation.',
      computable: () => unchanged(),
    });
  }

  return vars;
}

/** Complains when a tolerance is outside the useful 0-100% range. */
function toleranceError(
  state: Readonly<CalcState>,
  name: string,
): string | undefined {
  const value = stateNumber(state, name);
  if (value === null) {
    return undefined;
  }
  return value <= 0 || value > 1
    ? 'Tolerances must be above 0 and at most 100%.'
    : undefined;
}

/** One divider's targets, read from the calculator state. */
interface DividerInput extends DividerTarget {
  readonly index: number;
  readonly vin: number;
  readonly vout: number;
}

/** Reads a positive input, failing with a message fit for the UI. */
function positiveInput(
  state: Readonly<CalcState>,
  name: string,
  label: string,
): number {
  const value = stateNumber(state, name);
  if (value === null || value <= 0) {
    throw new Error(`${label} must be greater than zero.`);
  }
  return value;
}

/** Gathers each divider's targets from the state, validating as it goes. */
function readDividers(state: Readonly<CalcState>): readonly DividerInput[] {
  const dividers: DividerInput[] = [];
  for (let index = 1; ; index += 1) {
    if (!Object.hasOwn(state, impedanceName(index))) {
      break;
    }
    const impedance = positiveInput(
      state,
      impedanceName(index),
      `Divider ${index} impedance`,
    );
    const vin = positiveInput(
      state,
      inputName(index),
      `Divider ${index} input voltage`,
    );
    const vout = positiveInput(
      state,
      outputName(index),
      `Divider ${index} output voltage`,
    );
    const impedanceTolerance = positiveInput(
      state,
      impedanceToleranceName(index),
      `Divider ${index} impedance tolerance`,
    );
    const ratioTolerance = positiveInput(
      state,
      ratioToleranceName(index),
      `Divider ${index} ratio tolerance`,
    );
    if (impedanceTolerance > 1 || ratioTolerance > 1) {
      throw new Error(`Divider ${index} tolerances must be at most 100%.`);
    }
    if (vout >= vin) {
      throw new Error(
        `Divider ${index} output voltage must be below its input voltage.`,
      );
    }
    dividers.push({
      index,
      impedance,
      ratio: vout / vin,
      impedanceTolerance,
      ratioTolerance,
      vin,
      vout,
    });
  }
  if (dividers.length === 0) {
    throw new Error('Add at least one divider.');
  }
  return dividers;
}

/** Creates an element with optional class name and text content. */
function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== undefined) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

/** Percentage with enough decimals to separate near-equal solutions. */
function formatPercent(value: number): string {
  return `${(value * 100).toFixed(3)}%`;
}

/** Resistance with an SI prefix and its unit. */
function formatOhm(value: number): string {
  return `${formatPreferredValue(value)}Ω`;
}

/** A short panel that explains why no solutions could be shown. */
function messagePanel(heading: string, detail: string): HTMLElement {
  const panel = element('div', 'calc-output-text');
  panel.append(element('strong', undefined, heading));
  panel.append(element('p', undefined, detail));
  return panel;
}

/** Renders the ranked solutions as a scrollable table. */
function renderSolutions(
  result: CombineResult,
  dividers: readonly DividerInput[],
  candidateCounts: readonly number[],
): HTMLElement {
  const wrapper = element('div', 'calc-table');

  const summary = element('p', 'calc-output-text');
  const candidateSummary = candidateCounts.join(' × ');
  summary.textContent =
    `Scored ${result.leaves.toLocaleString()} combinations from ` +
    `${candidateSummary} candidates and kept the best ` +
    `${result.solutions.length}. Ratios closer to the target rank higher ` +
    'once two solutions need the same parts.';
  wrapper.append(summary);

  const scroll = element('div', 'calc-table-scroll');
  const table = element('table', 'calc-table-grid');

  const head = element('thead');
  const headerRow = element('tr');
  for (const label of ['#', ...dividers.map((d) => `Divider ${d.index}`)]) {
    headerRow.append(element('th', undefined, label));
  }
  for (const label of ['10s', 'E3', 'E6', 'E12', 'E24', 'Unique', 'RSS err']) {
    headerRow.append(element('th', undefined, label));
  }
  head.append(headerRow);
  table.append(head);

  const body = element('tbody');
  for (const [rank, solution] of result.solutions.entries()) {
    const row = element('tr');
    row.append(element('td', undefined, String(rank + 1)));
    for (const option of solution.options) {
      const cell = element('td');
      cell.append(
        element(
          'div',
          undefined,
          `${formatOhm(option.r1)} / ${formatOhm(option.r2)}`,
        ),
      );
      cell.append(
        element('small', 'calc-table-unit', formatPercent(option.ratioError)),
      );
      row.append(cell);
    }
    for (const series of ['decade', 'E3', 'E6', 'E12', 'E24'] as const) {
      row.append(element('td', undefined, String(solution.counts[series])));
    }
    row.append(element('td', undefined, String(solution.uniqueCount)));
    row.append(
      element('td', undefined, formatPercent(Math.sqrt(solution.errorSquared))),
    );
    body.append(row);
  }
  table.append(body);
  scroll.append(table);
  wrapper.append(scroll);

  const legend = element('p', 'calc-output-text');
  legend.textContent =
    'Each divider cell reads R1 / R2 with its ratio error. Series counts are ' +
    'exclusive: a 10k resistor counts as a power of ten, not as E3.';
  wrapper.append(legend);
  return wrapper;
}

/** Searches every divider and returns the ranked BOMs. */
async function search(
  dividers: readonly DividerInput[],
  context: ComputeStateContext,
): Promise<{
  readonly result: CombineResult;
  readonly candidateCounts: readonly number[];
}> {
  const values = searchValues();
  const candidateLists: DividerOption[][] = [];
  const candidateCounts: number[] = [];
  for (const divider of dividers) {
    const { options } = dividerCandidates(divider, values);
    candidateLists.push([...options]);
    candidateCounts.push(options.length);
  }

  const empty = (aborted: boolean): CombineResult => ({
    solutions: [],
    leaves: 0,
    nodes: 0,
    aborted,
  });
  if (candidateCounts.some((count) => count === 0)) {
    return { result: empty(false), candidateCounts };
  }

  // Let the UI paint the running state before the synchronous search starts,
  // so the Cancel button can react to a long run.
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
  if (context.signal.aborted) {
    return { result: empty(true), candidateCounts };
  }

  const result = combineDividers(candidateLists, {
    limit: SOLUTION_LIMIT,
    shouldAbort: () => context.signal.aborted,
  });
  return { result, candidateCounts };
}

export const voltageDividerBom: CalculatorDefinition = {
  id: 'voltage-divider-bom',
  title: 'Voltage divider BOM optimizer',
  description:
    'Finds resistor pairs for a set of voltage dividers that share the fewest ' +
    'distinct E-series values. Set each divider’s impedance and voltages, then ' +
    'press Run simulation to rank the best 100 bills of materials by part ' +
    'count and ratio accuracy.',
  config: [
    {
      name: 'nDividers',
      label: 'Number of dividers',
      kind: 'number',
      min: MIN_DIVIDERS,
      max: MAX_DIVIDERS,
      default: DEFAULT_DIVIDERS,
      description: 'How many dividers to optimize together.',
    },
  ],
  variables: buildVariables({}),
  buildVariables,
  async computeState(state, context) {
    let dividers: readonly DividerInput[];
    try {
      dividers = readDividers(state);
    } catch (error) {
      context.display(errorMessage(error));
      return { ...state };
    }

    const ratios: CalcState = {};
    for (const divider of dividers) {
      ratios[ratioName(divider.index)] = divider.ratio;
    }

    let found: Awaited<ReturnType<typeof search>>;
    try {
      found = await search(dividers, context);
    } catch (error) {
      if (error instanceof BomSearchLimitError) {
        context.display(
          messagePanel(
            'Too many combinations',
            `${error.message} Every divider keeps its own candidates; ` +
              'narrowing the tolerances leaves fewer of them.',
          ),
        );
        return { ...state };
      }
      context.display(`The search failed: ${errorMessage(error)}`);
      return { ...state };
    }

    if (found.result.aborted) {
      return { ...state };
    }
    if (found.result.solutions.length === 0) {
      const missing: string[] = [];
      for (const [position, count] of found.candidateCounts.entries()) {
        if (count === 0) {
          const divider = dividers[position];
          if (divider !== undefined) {
            missing.push(
              `divider ${divider.index} (${formatOhm(divider.impedance)}, ` +
                `${formatPercent(divider.ratio)} ratio)`,
            );
          }
        }
      }
      const detail =
        missing.length > 0
          ? `No E24 pair meets the tolerances for ${missing.join(', ')}. ` +
            'Increase the ratio or impedance tolerance, or change the target.'
          : 'No combination of candidates satisfied every divider.';
      context.display(messagePanel('No dividers found', detail));
      return { ...state };
    }

    context.display(
      renderSolutions(found.result, dividers, found.candidateCounts),
    );

    const best = found.result.solutions[0];
    for (const [position, option] of (best?.options ?? []).entries()) {
      const divider = dividers[position];
      if (divider !== undefined) {
        ratios[ratioName(divider.index)] = option.ratio;
      }
    }
    return { ...state, ...ratios };
  },
};
