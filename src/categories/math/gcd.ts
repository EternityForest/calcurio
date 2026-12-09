import type {
  CalculatorConfig,
  CalculatorDefinition,
  VariableDefinition,
} from '../../framework/types.js';
import {
  buildOperands,
  getUnit,
  numberedLabel,
  slotCount,
  slotsConfig,
  unitConfig,
} from './arithmetic.js';
import { gcdOf } from './number-theory.js';

function buildVariables(
  config: CalculatorConfig,
): readonly VariableDefinition[] {
  return buildOperands({
    count: slotCount(config),
    operandLabel: numberedLabel,
    resultName: 'gcd',
    resultLabel: 'GCD',
    combine: (values) => values.reduce((total, value) => gcdOf(total, value)),
    unit: getUnit(config),
    validate: (value) =>
      Number.isInteger(value) && value >= 0
        ? undefined
        : 'Enter a whole number greater than or equal to zero.',
  });
}

/**
 * Greatest common divisor of two to ten whole numbers. The number of values
 * and the unit are configurable.
 */
export const gcd: CalculatorDefinition = {
  id: 'gcd',
  title: 'GCD',
  description:
    'Greatest common divisor of two to ten whole numbers. The number of ' +
    'values and the unit are configurable.',
  config: [...slotsConfig, ...unitConfig],
  variables: buildVariables({ slots: 2, unit: '1' }),
  buildVariables,
  testCases: [
    { value1: 12, value2: 18, gcd: 6 },
    { value1: 7, value2: 13, gcd: 1 },
    { value1: 0, value2: 5, gcd: 5 },
  ],
};
