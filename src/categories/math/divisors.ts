import { missing } from '../../framework/missing.js';
import type { MissingValue } from '../../framework/missing.js';
import type { CalcState, CalculatorDefinition } from '../../framework/types.js';
import { divisorsOf } from './number-theory.js';

/** True when the value is a positive whole number. */
function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

/**
 * Lists every whole-number divisor of a positive whole number as a
 * comma-separated string.
 */
export const divisors: CalculatorDefinition = {
  id: 'divisors',
  title: 'Divisors',
  description: 'List every whole-number divisor of a positive whole number.',
  variables: [
    {
      name: 'n',
      label: 'Number',
      unit: '1',
      description: 'The whole number to factor.',
      validate: (state: Readonly<CalcState>) => {
        const value = state['n'];
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          return undefined;
        }
        return isPositiveInteger(value)
          ? undefined
          : 'Enter a whole number greater than zero.';
      },
    },
    {
      name: 'divisors',
      label: 'Divisors',
      editable: false,
      description: 'All divisors of the number, comma separated.',
      computable: (state: Readonly<CalcState>): string | MissingValue => {
        const value = state['n'];
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          return missing(['n']);
        }
        if (!isPositiveInteger(value)) {
          return missing([]);
        }
        return divisorsOf(value).join(', ');
      },
    },
  ],
  testCases: [
    { n: 12, divisors: '1, 2, 3, 4, 6, 12' },
    { n: 7, divisors: '1, 7' },
    { n: 1, divisors: '1' },
    { n: 36, divisors: '1, 2, 3, 4, 6, 9, 12, 18, 36' },
  ],
};
