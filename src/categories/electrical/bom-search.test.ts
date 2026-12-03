import { describe, expect, it } from 'vitest';
import {
  BomSearchLimitError,
  classifyMantissa,
  combineDividers,
  compareSolutions,
  dividerCandidates,
  e24Values,
  solutionKey,
} from './bom-search.js';
import type {
  BomSolution,
  DividerOption,
  DividerTarget,
  ResistorSeries,
} from './bom-search.js';

const ALL_VALUES = e24Values(1, 10e6);

/** A divider target whose tolerances are wide enough to have candidates. */
function target(overrides: Partial<DividerTarget> = {}): DividerTarget {
  return {
    impedance: 1000_000,
    ratio: 0.5,
    impedanceTolerance: 0.5,
    ratioTolerance: 0.01,
    ...overrides,
  };
}

/** Total resistance of an option, in ohms. */
function sumOf(option: DividerOption): number {
  return option.r1 + option.r2;
}

/** Builds a solution directly, for comparison tests. */
function solution(
  counts: Partial<Record<ResistorSeries, number>>,
  errorSquared: number,
): BomSolution {
  const full: Record<ResistorSeries, number> = {
    E24: 0,
    E12: 0,
    E6: 0,
    E3: 0,
    decade: 0,
    ...counts,
  };
  const uniqueCount = Object.values(full).reduce((a, b) => a + b, 0);
  return { options: [], counts: full, uniqueCount, errorSquared };
}

/** Naive reference: every combination scored and sorted with `compareSolutions`. */
function naiveTop(
  lists: readonly (readonly DividerOption[])[],
  limit: number,
): BomSolution[] {
  const results: BomSolution[] = [];
  const walk = (depth: number, chosen: DividerOption[]): void => {
    if (depth === lists.length) {
      const seriesByCode = new Map<number, ResistorSeries>();
      for (const option of chosen) {
        for (const component of option.components) {
          seriesByCode.set(component.code, component.series);
        }
      }
      const counts: Record<ResistorSeries, number> = {
        E24: 0,
        E12: 0,
        E6: 0,
        E3: 0,
        decade: 0,
      };
      for (const series of seriesByCode.values()) {
        counts[series] += 1;
      }
      let errorSquared = 0;
      for (const option of chosen) {
        errorSquared += option.errorSquared;
      }
      results.push({
        options: [...chosen],
        counts,
        uniqueCount: seriesByCode.size,
        errorSquared,
      });
      return;
    }
    for (const option of lists[depth] ?? []) {
      chosen.push(option);
      walk(depth + 1, chosen);
      chosen.pop();
    }
  };
  walk(0, []);
  return results.sort(compareSolutions).slice(0, limit);
}

describe('classifyMantissa', () => {
  it('marks 1.0 as a power of ten, the cheapest part', () => {
    expect(classifyMantissa(1.0)).toBe('decade');
  });

  it('assigns each value to the smallest series that lists it', () => {
    expect(classifyMantissa(2.2)).toBe('E3');
    expect(classifyMantissa(1.5)).toBe('E6');
    expect(classifyMantissa(1.2)).toBe('E12');
    expect(classifyMantissa(1.1)).toBe('E24');
    expect(classifyMantissa(5.1)).toBe('E24');
  });
});

describe('e24Values', () => {
  it('spans whole decades with ascending resistance', () => {
    expect(ALL_VALUES.length).toBeGreaterThan(100);
    for (let index = 1; index < ALL_VALUES.length; index += 1) {
      expect(ALL_VALUES[index]!.ohm).toBeGreaterThan(
        ALL_VALUES[index - 1]!.ohm,
      );
    }
    expect(ALL_VALUES[0]!.ohm).toBeCloseTo(1, 12);
    expect(ALL_VALUES.at(-1)!.ohm).toBeCloseTo(10e6, 6);
  });

  it('gives every value a unique code', () => {
    const codes = new Set(ALL_VALUES.map((value) => value.code));
    expect(codes.size).toBe(ALL_VALUES.length);
  });

  it('respects a narrower range', () => {
    const small = e24Values(1000, 1000);
    for (const value of small) {
      expect(value.ohm).toBeCloseTo(1000, 9);
    }
  });
});

describe('dividerCandidates', () => {
  it('keeps only pairs whose sum and ratio pass the tolerances', () => {
    const strict = target({ ratioTolerance: 0.01, impedanceTolerance: 0.5 });
    const { options } = dividerCandidates(strict, ALL_VALUES);

    expect(options.length).toBeGreaterThan(0);
    for (const option of options) {
      expect(Math.abs(option.ratioError)).toBeLessThanOrEqual(0.01 + 1e-9);
      expect(sumOf(option)).toBeGreaterThanOrEqual(1_000_000 * 0.5 - 1e-6);
      expect(sumOf(option)).toBeLessThanOrEqual(1_000_000 * 1.5 + 1e-6);
    }
  });

  it('ranks candidates by accuracy', () => {
    const { options } = dividerCandidates(
      target({ ratioTolerance: 0.5, impedanceTolerance: 0.5 }),
      ALL_VALUES,
    );
    for (let index = 1; index < options.length; index += 1) {
      expect(options[index]!.errorSquared).toBeGreaterThanOrEqual(
        options[index - 1]!.errorSquared,
      );
    }
  });

  it('deduplicates mirrored pairs, keeping the better orientation', () => {
    const { options } = dividerCandidates(
      target({ ratio: 0.3, ratioTolerance: 0.1, impedanceTolerance: 0.3 }),
      ALL_VALUES,
    );
    const seen = new Set<string>();
    for (const option of options) {
      const key = option.components
        .map((component) => component.code)
        .sort((a, b) => a - b)
        .join(':');
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it('drops dominated candidates that use a superset of parts', () => {
    const { options } = dividerCandidates(
      target({ ratioTolerance: 0.5, impedanceTolerance: 0.5 }),
      ALL_VALUES,
    );
    const dominated = options.some((option) =>
      options.some(
        (other) =>
          other !== option &&
          other.errorSquared <= option.errorSquared &&
          other.components.every((component) =>
            option.components.some(
              (candidate) => candidate.code === component.code,
            ),
          ),
      ),
    );
    expect(dominated).toBe(false);
  });

  it('returns nothing when no pair can meet the target', () => {
    const impossible = target({ impedance: 1e9, impedanceTolerance: 0.01 });
    expect(dividerCandidates(impossible, ALL_VALUES).options).toEqual([]);
  });
});

describe('compareSolutions', () => {
  it('prefers fewer expensive parts before accuracy', () => {
    const accurate = solution({ E24: 1 }, 0);
    const cheap = solution({ decade: 2 }, 0.01);
    expect(compareSolutions(cheap, accurate)).toBeLessThan(0);
  });

  it('orders E24, E12, E6, E3, decade, then error', () => {
    expect(
      compareSolutions(solution({ E24: 1 }, 0), solution({ E12: 5 }, 0)),
    ).toBeGreaterThan(0);
    expect(
      compareSolutions(solution({ E12: 1 }, 0), solution({ E6: 5 }, 0)),
    ).toBeGreaterThan(0);
    expect(
      compareSolutions(solution({ E6: 1 }, 0), solution({ E3: 5 }, 0)),
    ).toBeGreaterThan(0);
    expect(
      compareSolutions(solution({ E3: 1 }, 0), solution({ decade: 5 }, 0)),
    ).toBeGreaterThan(0);
    expect(
      compareSolutions(solution({ E3: 1 }, 0.1), solution({ E3: 1 }, 0.2)),
    ).toBeLessThan(0);
  });

  it('produces a key in the same order', () => {
    const key = solutionKey(solution({ E24: 1, E12: 2, E6: 3 }, 0.25));
    expect(key).toEqual([1, 2, 3, 0, 0, 0.25]);
  });
});

describe('combineDividers', () => {
  const lists = [
    [...dividerCandidates(target(), ALL_VALUES).options],
    [
      ...dividerCandidates(
        target({ impedance: 2200, ratio: 0.3, ratioTolerance: 0.2 }),
        ALL_VALUES,
      ).options,
    ],
  ];

  it('matches a naive enumeration for several limits', () => {
    for (const limit of [1, 3, 10, 100]) {
      const found = combineDividers(lists, { limit });
      const expected = naiveTop(lists, limit);
      expect(found.solutions.length).toBe(expected.length);
      for (const [index, actual] of found.solutions.entries()) {
        const wanted = expected[index];
        if (wanted === undefined) {
          throw new Error('Missing expected solution.');
        }
        expect(compareSolutions(actual, wanted)).toBe(0);
        expect(actual.errorSquared).toBeCloseTo(wanted.errorSquared, 12);
      }
    }
  });

  it('returns the sorted best of an empty pair list', () => {
    expect(combineDividers([[], lists[1]!]).solutions).toEqual([]);
    expect(combineDividers([]).solutions).toEqual([]);
  });

  it('counts leaves and nodes', () => {
    const found = combineDividers(lists, { limit: 5 });
    expect(found.leaves).toBeLessThanOrEqual(
      lists[0]!.length * lists[1]!.length,
    );
    expect(found.leaves).toBeGreaterThan(0);
    expect(found.nodes).toBeGreaterThanOrEqual(found.leaves);
  });

  it('scores every combination when the limit is generous', () => {
    const found = combineDividers(lists, { limit: 1_000_000 });
    expect(found.leaves).toBe(lists[0]!.length * lists[1]!.length);
  });

  it('stops without throwing when the abort check trips', () => {
    // Four copies give well over the 4096-node abort check interval, and a
    // huge limit keeps pruning from shrinking the tree.
    const wide = [lists[0]!, lists[0]!, lists[0]!, lists[0]!];
    let calls = 0;
    const found = combineDividers(wide, {
      limit: 1_000_000,
      shouldAbort: () => {
        calls += 1;
        return calls > 0;
      },
    });
    expect(found.aborted).toBe(true);
  });

  it('raises a limit error when the node budget runs out', () => {
    expect(() => combineDividers(lists, { nodeLimit: 1 })).toThrow(
      BomSearchLimitError,
    );
  });

  it('prefers a shared part over two separate accurate ones', () => {
    const found = combineDividers(lists, { limit: 1 });
    const best = found.solutions[0];
    expect(best).toBeDefined();
    expect(best!.counts.E24).toBe(0);
  });
});
