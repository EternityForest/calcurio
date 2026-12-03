import { missing } from '../../framework/missing.js';
import type {
  CalcState,
  CalculatorConfig,
  CalculatorDefinition,
  CalculatorLinkAction,
  CalculatorLinkContext,
  VariableDefinition,
} from '../../framework/types.js';
import {
  dividerResistorCount,
  finiteStateNumber,
  outputName,
  pickUnits,
  ratioName,
  resistorName,
  resistorSelectName,
  stateStringOrNull,
  MAX_DIVIDER_RESISTORS,
  MIN_DIVIDER_RESISTORS,
} from './voltage-divider-common.js';

/** Builds the variable list for an N-resistor series divider. */
function buildVariables(
  config: CalculatorConfig,
): readonly VariableDefinition[] {
  const count = dividerResistorCount(config);
  const vars: VariableDefinition[] = [];

  vars.push({
    name: 'vin',
    label: 'Input voltage',
    unit: 'V',
    description: 'Voltage across the whole divider.',
  });

  // Resistors R1 … RN with E-series selectors and arbitrary typed values.
  for (let index = 1; index <= count; index += 1) {
    const resistor = resistorName(index);
    const select = resistorSelectName(index);
    vars.push({
      name: select,
      label: `R${index} (E-series)`,
      table: 'e-series-resistors',
      description:
        `Pick a preferred value for R${index}, or type ` +
        `${resistor} directly below to match one.`,
    });
    vars.push({
      name: resistor,
      label: `R${index}`,
      unit: 'ohm',
      defaultDisplayUnit: 'kohm',
      tableSelect: select,
      tableField: 'value',
      description: `Resistance ${index} in the divider chain.`,
    });
  }

  // Output voltages at each tap, measured to ground.
  for (let index = 1; index < count; index += 1) {
    const output = outputName(index);
    vars.push({
      kind: 'heading',
      name: `output${index}Heading`,
      label: `Output ${index}`,
      description:
        `Voltage at the tap between R${index} and R${index + 1}.`,
    });
    vars.push({
      name: output,
      label: `Output ${index} voltage`,
      unit: 'V',
      description:
        `Voltage at the tap between R${index} and ` + `R${index + 1}.`,
      computable: (state: Readonly<CalcState>) => {
        const vin = finiteStateNumber(state, 'vin');
        if (vin === null) {
          return missing(['vin']);
        }
        let total = 0;
        let below = 0;
        for (let resistor = 1; resistor <= count; resistor += 1) {
          const value = finiteStateNumber(state, resistorName(resistor));
          if (value === null) {
            return missing([resistorName(resistor)]);
          }
          total += value;
          if (resistor > index) {
            below += value;
          }
        }
        if (total === 0) {
          return missing([]);
        }
        return (vin * below) / total;
      },
    });
  }

  // Divider ratios at each tap.
  for (let index = 1; index < count; index += 1) {
    const output = outputName(index);
    vars.push({
      name: ratioName(index),
      label: `Divider ratio ${index}`,
      unit: '1',
      editable: false,
      description:
        `Fraction of the input voltage appearing at output ` + `${index}.`,
      computable: (state: Readonly<CalcState>) => {
        const value = finiteStateNumber(state, output);
        const vin = finiteStateNumber(state, 'vin');
        if (value === null || vin === null || vin === 0) {
          return missing([
            ...(value === null ? [output] : []),
            ...(vin === null || vin === 0 ? ['vin'] : []),
          ]);
        }
        return value / vin;
      },
    });
  }

  return vars;
}

/** Opens the designer seeded with the current input and tap voltages. */
function designFromCurrentDivider(
  context: CalculatorLinkContext,
): CalculatorLinkAction {
  const count = dividerResistorCount(context.config);
  const state: CalcState = {
    r1Select: stateStringOrNull(context.state, 'r1Select'),
    r1: finiteStateNumber(context.state, 'r1'),
    vin: finiteStateNumber(context.state, 'vin'),
  };
  const unitNames = ['vin', 'r1'];
  for (let index = 1; index < count; index += 1) {
    const output = outputName(index);
    state[output] = finiteStateNumber(context.state, output);
    unitNames.push(output);
  }
  return {
    kind: 'openCalculator',
    categoryId: 'electrical',
    calculatorId: 'voltage-divider-designer',
    config: { nResistors: count },
    bookmark: {
      state,
      units: pickUnits(unitNames, context.units),
    },
  };
}

/**
 * Resistor divider with N resistors. Each resistor can be typed directly or
 * chosen from the E-series tables. The output voltages at each tap point
 * follow from the input voltage and the resistor chain.
 */
export const voltageDivider: CalculatorDefinition = {
  id: 'voltage-divider',
  title: 'Voltage divider',
  description:
    'Multi-resistor divider. Set the number of resistors, choose or type ' +
    'each resistance from the E-series tables, and set the input voltage ' +
    'to read the output voltages and divider ratios at each tap.',
  config: [
    {
      name: 'nResistors',
      label: 'Number of resistors',
      kind: 'number',
      min: MIN_DIVIDER_RESISTORS,
      max: MAX_DIVIDER_RESISTORS,
      default: MIN_DIVIDER_RESISTORS,
      description: 'How many resistors in the chain.',
    },
  ],
  variables: buildVariables({}),
  buildVariables,
  links: [
    {
      label: 'Design from output voltages',
      createAction: designFromCurrentDivider,
    },
  ],
  testCases: [
    {
      r1Select: '1k',
      r1: 1000,
      r2Select: '2.2k',
      r2: 2200,
      vin: 12,
      output1Heading: null,
      vout_1: 8.25,
      ratio_1: 0.6875,
    },
    {
      r1Select: '4.7k',
      r1: 4700,
      r2Select: '4.7k',
      r2: 4700,
      vin: 5,
      output1Heading: null,
      vout_1: 2.5,
      ratio_1: 0.5,
    },
    {
      r1Select: '330',
      r1: 330,
      r2Select: '470',
      r2: 470,
      vin: 3.3,
      output1Heading: null,
      vout_1: 1.93875,
      ratio_1: 0.5875,
    },
  ],
};
