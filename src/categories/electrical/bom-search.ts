/**
 * Brute-force search behind the voltage divider BOM optimizer.
 *
 * Two stages. First, every pair of E24 resistor values whose sum and ratio
 * fall inside a divider's tolerances becomes a candidate for that divider.
 * Second, every combination of one candidate per divider is enumerated and
 * scored by the bill of materials it needs: how many distinct values it uses
 * in each series, and how much ratio error it accumulates.
 *
 * The pure functions here depend on no framework code so they can be tested
 * without a calculator runtime.
 */

import {
  E12_MANTISSAS,
  E3_MANTISSAS,
  E24_MANTISSAS,
  E6_MANTISSAS,
} from './e-series.js';

/**
 * Series a resistor value belongs to, by the smallest series that lists it.
 * `decade` is the power-of-ten value shared by every series, tracked
 * separately because it is the cheapest part to stock.
 */
export type ResistorSeries = 'decade' | 'E3' | 'E6' | 'E12' | 'E24';

/** Most to least expensive part to add, the order the score compares in. */
export const SERIES_COST_ORDER: readonly ResistorSeries[] = [
  'E24',
  'E12',
  'E6',
  'E3',
  'decade',
];

const MANTISSA_TOLERANCE = 1e-9;
const BOUND_SLACK = 1e-12;

/** True when `mantissa` appears in `series` to within rounding noise. */
function includesMantissa(
  series: readonly number[],
  mantissa: number,
): boolean {
  return series.some(
    (candidate) => Math.abs(candidate - mantissa) < MANTISSA_TOLERANCE,
  );
}

/** Classifies one E24 mantissa by the smallest series that contains it. */
export function classifyMantissa(mantissa: number): ResistorSeries {
  if (Math.abs(mantissa - 1) < MANTISSA_TOLERANCE) {
    return 'decade';
  }
  if (includesMantissa(E3_MANTISSAS, mantissa)) {
    return 'E3';
  }
  if (includesMantissa(E6_MANTISSAS, mantissa)) {
    return 'E6';
  }
  if (includesMantissa(E12_MANTISSAS, mantissa)) {
    return 'E12';
  }
  return 'E24';
}

/** One preferred resistor value available to the search. */
export interface ResistorValue {
  /** Stable identity, independent of floating point representation. */
  readonly code: number;
  readonly ohm: number;
  readonly series: ResistorSeries;
}

const VALUE_CODE_STRIDE = 100;

/**
 * Every E24 value across whole decades from `minOhm` to `maxOhm`. Values are
 * ascending, so a pair search can stop as soon as it passes the upper bound.
 */
export function e24Values(minOhm = 1, maxOhm = 10e6): readonly ResistorValue[] {
  const values: ResistorValue[] = [];
  const firstDecade = Math.floor(Math.log10(minOhm));
  const lastDecade = Math.ceil(Math.log10(maxOhm));
  for (let decade = firstDecade; decade <= lastDecade; decade += 1) {
    const scale = 10 ** decade;
    for (const [mantissaIndex, mantissa] of E24_MANTISSAS.entries()) {
      const ohm = mantissa * scale;
      if (ohm < minOhm * (1 - MANTISSA_TOLERANCE)) {
        continue;
      }
      if (ohm > maxOhm * (1 + MANTISSA_TOLERANCE)) {
        continue;
      }
      values.push({
        code: decade * VALUE_CODE_STRIDE + mantissaIndex,
        ohm,
        series: classifyMantissa(mantissa),
      });
    }
  }
  return values;
}

/** What one divider needs: impedance, ratio, and how far each may drift. */
export interface DividerTarget {
  /** Total resistance of the divider, in ohms. */
  readonly impedance: number;
  /** Fraction of the input that should appear at the output, 0 to 1. */
  readonly ratio: number;
  /** Allowed relative error of the total resistance, such as 0.5 for ±50%. */
  readonly impedanceTolerance: number;
  /** Allowed relative error of the divider ratio, such as 0.01 for ±1%. */
  readonly ratioTolerance: number;
}

/** One candidate divider: two values whose sum and ratio both pass. */
export interface DividerOption {
  readonly r1: number;
  readonly r2: number;
  /** Actual ratio, `r2 / (r1 + r2)`. */
  readonly ratio: number;
  /** Signed relative error of the ratio against the target. */
  readonly ratioError: number;
  /** Squared relative error, the accuracy half of the score. */
  readonly errorSquared: number;
  /** Distinct values this option uses, in ascending order. */
  readonly components: readonly ResistorValue[];
}

/** Result of searching one divider. */
export interface DividerCandidates {
  /** Candidates that survived deduplication and dominance pruning. */
  readonly options: readonly DividerOption[];
  /** Pairs that met the tolerances before pruning. */
  readonly rawCount: number;
}

/** True when `candidate` holds every component of `used`. */
function isSubset(
  used: readonly ResistorValue[],
  candidate: readonly ResistorValue[],
): boolean {
  return used.every((component) =>
    candidate.some((other) => other.code === component.code),
  );
}

/**
 * Every divider a pair of E24 values can build inside the tolerances.
 *
 * Orientation matters for the ratio, so `(a, b)` and `(b, a)` are different
 * candidates, but they use the same parts. Only the more accurate orientation
 * is kept, and a candidate is dropped when another uses a subset of its parts
 * with no worse ratio error: the dropped one can never improve a combination.
 */
export function dividerCandidates(
  target: DividerTarget,
  values: readonly ResistorValue[],
): DividerCandidates {
  const lowSum = target.impedance * (1 - target.impedanceTolerance);
  const highSum = target.impedance * (1 + target.impedanceTolerance);
  const bestByPair = new Map<string, DividerOption>();
  let rawCount = 0;

  for (const r1 of values) {
    if (r1.ohm >= highSum * (1 + BOUND_SLACK)) {
      break;
    }
    for (const r2 of values) {
      const sum = r1.ohm + r2.ohm;
      if (sum > highSum * (1 + BOUND_SLACK)) {
        break;
      }
      if (sum < lowSum * (1 - BOUND_SLACK)) {
        continue;
      }
      const ratio = r2.ohm / sum;
      const ratioError = (ratio - target.ratio) / target.ratio;
      if (Math.abs(ratioError) > target.ratioTolerance * (1 + BOUND_SLACK)) {
        continue;
      }
      rawCount += 1;
      const components: readonly ResistorValue[] =
        r1.code === r2.code ? [r1] : [r1, r2];
      const option: DividerOption = {
        r1: r1.ohm,
        r2: r2.ohm,
        ratio,
        ratioError,
        errorSquared: ratioError * ratioError,
        components,
      };
      const key =
        r1.code <= r2.code ? `${r1.code}:${r2.code}` : `${r2.code}:${r1.code}`;
      const existing = bestByPair.get(key);
      if (
        existing === undefined ||
        option.errorSquared < existing.errorSquared
      ) {
        bestByPair.set(key, option);
      }
    }
  }

  // Accuracy first, so a later candidate is only dominated by an earlier one.
  const sorted = [...bestByPair.values()].sort(
    (a, b) => a.errorSquared - b.errorSquared,
  );
  const kept: DividerOption[] = [];
  for (const option of sorted) {
    const dominated = kept.some(
      (other) =>
        other.errorSquared <= option.errorSquared &&
        isSubset(other.components, option.components),
    );
    if (!dominated) {
      kept.push(option);
    }
  }
  return { options: kept, rawCount };
}

/** Counts of distinct values per series, the bill of materials. */
export type SeriesCounts = Readonly<Record<ResistorSeries, number>>;

/** One complete choice of divider implementations and the score it earns. */
export interface BomSolution {
  /** The chosen candidate for each divider, in input order. */
  readonly options: readonly DividerOption[];
  readonly counts: SeriesCounts;
  /** Distinct resistor values across the whole choice. */
  readonly uniqueCount: number;
  /** Sum of the squared relative ratio errors of every divider. */
  readonly errorSquared: number;
}

/** The score `compareSolutions` sorts on, cheapest part first. */
export type SolutionKey = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
];

/**
 * Lexicographic comparison of two solutions: fewer E24 values first, then
 * E12, E6, E3, and decade values, then less total squared ratio error.
 */
export function compareSolutions(a: BomSolution, b: BomSolution): number {
  for (const series of SERIES_COST_ORDER) {
    const difference = a.counts[series] - b.counts[series];
    if (difference !== 0) {
      return difference;
    }
  }
  if (a.errorSquared === b.errorSquared) {
    return 0;
  }
  return a.errorSquared < b.errorSquared ? -1 : 1;
}

/** The score tuple for a solution, in comparison order. */
export function solutionKey(solution: BomSolution): SolutionKey {
  return [
    solution.counts.E24,
    solution.counts.E12,
    solution.counts.E6,
    solution.counts.E3,
    solution.counts.decade,
    solution.errorSquared,
  ];
}

/** Raised when the combination search would take too long to finish. */
export class BomSearchLimitError extends Error {
  readonly nodes: number;
  constructor(nodes: number) {
    super(
      `The search visited more than ${nodes.toLocaleString()} combinations. ` +
        'Tighten the impedance or ratio tolerance, or use fewer dividers.',
    );
    this.name = 'BomSearchLimitError';
    this.nodes = nodes;
  }
}

/** Options that bound how much work a combination search may do. */
export interface CombineOptions {
  /** How many solutions to keep. Defaults to 100. */
  readonly limit?: number;
  /** Search nodes to visit before giving up. Defaults to 5,000,000. */
  readonly nodeLimit?: number;
  /** Checked regularly so a cancelled run can stop early. */
  readonly shouldAbort?: () => boolean;
}

/** Outcome of combining every divider's candidates. */
export interface CombineResult {
  /** Best solutions, cheapest bill of materials first. */
  readonly solutions: readonly BomSolution[];
  /** Complete combinations scored. */
  readonly leaves: number;
  /** Search tree nodes visited, including partial choices. */
  readonly nodes: number;
  /** True when `shouldAbort` stopped the walk before it finished. */
  readonly aborted: boolean;
}

const ABORT_CHECK_INTERVAL = 4096;

/**
 * Every combination of one candidate per divider, ranked by
 * `compareSolutions` and cut to the best `limit`.
 *
 * A depth-first walk keeps the union of parts used so far and prunes a branch
 * once its partial score is already worse than the worst kept solution: parts
 * and error only grow as dividers are added, so no completion can recover.
 * The kept solutions sit in a max-heap rooted at the worst of them.
 */
export function combineDividers(
  candidatesPerDivider: readonly (readonly DividerOption[])[],
  options: CombineOptions = {},
): CombineResult {
  const limit = options.limit ?? 100;
  const nodeLimit = options.nodeLimit ?? 5_000_000;
  const shouldAbort = options.shouldAbort;
  const dividerCount = candidatesPerDivider.length;
  const chosen: DividerOption[] = [];
  const references = new Map<number, number>();
  const counts: Record<ResistorSeries, number> = {
    E24: 0,
    E12: 0,
    E6: 0,
    E3: 0,
    decade: 0,
  };
  const heap: BomSolution[] = [];
  let nodes = 0;
  let leaves = 0;
  let aborted = false;

  if (dividerCount === 0) {
    return { solutions: [], leaves: 0, nodes: 0, aborted: false };
  }
  if (candidatesPerDivider.some((list) => list.length === 0)) {
    return { solutions: [], leaves: 0, nodes: 0, aborted: false };
  }

  const addParts = (option: DividerOption): void => {
    for (const component of option.components) {
      const count = references.get(component.code) ?? 0;
      if (count === 0) {
        counts[component.series] += 1;
      }
      references.set(component.code, count + 1);
    }
  };

  const removeParts = (option: DividerOption): void => {
    for (const component of option.components) {
      const count = references.get(component.code) ?? 0;
      if (count <= 1) {
        references.delete(component.code);
        counts[component.series] -= 1;
      } else {
        references.set(component.code, count - 1);
      }
    }
  };

  /**
   * Sum of the chosen errors. Recomputed rather than accumulated so adding and
   * removing options cannot drift the ranking of near-equal solutions.
   */
  const totalError = (): number => {
    let total = 0;
    for (const option of chosen) {
      total += option.errorSquared;
    }
    return total;
  };

  /** Partial score, which no completion can improve on or beat. */
  const prefixKey = (): SolutionKey => [
    counts.E24,
    counts.E12,
    counts.E6,
    counts.E3,
    counts.decade,
    totalError(),
  ];

  /** True when this prefix can no longer beat the worst kept solution. */
  const prunable = (): boolean => {
    if (heap.length < limit) {
      return false;
    }
    const worst = heap[0];
    if (worst === undefined) {
      return false;
    }
    const prefix = prefixKey();
    for (const [index, series] of SERIES_COST_ORDER.entries()) {
      const worstCount = worst.counts[series];
      const prefixCount = prefix[index] ?? 0;
      if (prefixCount !== worstCount) {
        return prefixCount > worstCount;
      }
    }
    return (prefix[5] ?? 0) > worst.errorSquared;
  };

  /** Sifts a solution up to restore the max-heap order. */
  const siftUp = (start: number, solution: BomSolution): void => {
    let index = start;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      const parentSolution = heap[parent];
      if (
        parentSolution === undefined ||
        compareSolutions(solution, parentSolution) <= 0
      ) {
        break;
      }
      heap[index] = parentSolution;
      index = parent;
    }
    heap[index] = solution;
  };

  /** Sifts the root down to restore the max-heap order. */
  const siftDown = (solution: BomSolution): void => {
    let index = 0;
    for (;;) {
      const left = index * 2 + 1;
      const right = left + 1;
      let largest = index;
      let largestSolution = solution;
      const leftSolution = heap[left];
      if (
        leftSolution !== undefined &&
        compareSolutions(leftSolution, largestSolution) > 0
      ) {
        largest = left;
        largestSolution = leftSolution;
      }
      const rightSolution = heap[right];
      if (
        rightSolution !== undefined &&
        compareSolutions(rightSolution, largestSolution) > 0
      ) {
        largest = right;
        largestSolution = rightSolution;
      }
      if (largest === index) {
        break;
      }
      heap[index] = largestSolution;
      index = largest;
    }
    heap[index] = solution;
  };

  /** Offers a complete solution to the top-`limit` heap. */
  const offer = (solution: BomSolution): void => {
    if (heap.length < limit) {
      heap.push(solution);
      siftUp(heap.length - 1, solution);
      return;
    }
    const worst = heap[0];
    if (worst === undefined || compareSolutions(solution, worst) >= 0) {
      return;
    }
    siftDown(solution);
  };

  const visit = (depth: number): void => {
    nodes += 1;
    if (nodes > nodeLimit) {
      throw new BomSearchLimitError(nodeLimit);
    }
    if (shouldAbort !== undefined && nodes % ABORT_CHECK_INTERVAL === 0) {
      if (shouldAbort()) {
        aborted = true;
        return;
      }
    }
    if (depth === dividerCount) {
      leaves += 1;
      offer({
        options: [...chosen],
        counts: { ...counts },
        uniqueCount: references.size,
        errorSquared: totalError(),
      });
      return;
    }
    const optionsForDivider = candidatesPerDivider[depth] ?? [];
    for (const option of optionsForDivider) {
      if (aborted) {
        return;
      }
      chosen.push(option);
      addParts(option);
      if (!prunable()) {
        visit(depth + 1);
      }
      removeParts(option);
      chosen.pop();
    }
  };

  visit(0);

  const solutions = [...heap].sort(compareSolutions);
  return { solutions, leaves, nodes, aborted };
}
