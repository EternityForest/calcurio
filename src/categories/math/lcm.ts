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
import { lcmOf } from './number-theory.js';

function buildVariables(
  config: CalculatorConfig,
): readonly VariableDefinition[] {
  return buildOperands({
    count: slotCount(config),
    operandLabel: numberedLabel,
    resultName: 'lcm',
    resultLabel: 'LCM',
    // No initial value: the first operand seeds the accumulator, since
    // lcm(0, x) is 0 and a leading zero would otherwise poison the result.
    combine: (values) => values.reduce((total, value) => lcmOf(total, value)),
    unit: getUnit(config),
    validate: (value) =>
      Number.isInteger(value) && value >= 0
        ? undefined
        : 'Enter a whole number greater than or equal to zero.',
  });
}

/**
 * Least common multiple of two to ten whole numbers. The number of values
 * and the unit are configurable.
 */
export const lcm: CalculatorDefinition = {
  id: 'lcm',
  title: 'LCM',
  description:
    'Least common multiple of two to ten whole numbers. The number of ' +
    'values and the unit are configurable.',
  config: [...slotsConfig, ...unitConfig],
  variables: buildVariables({ slots: 2, unit: '1' }),
  buildVariables,
  testCases: [
    { value1: 4, value2: 6, lcm: 12 },
    { value1: 7, value2: 13, lcm: 91 },
    { value1: 0, value2: 5, lcm: 0 },
  ],
};
