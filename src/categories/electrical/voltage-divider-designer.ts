import { missing } from '../../framework/missing.js';
import type {
  CalcState,
  CalculatorConfig,
  CalculatorDefinition,
  CalculatorLinkAction,
  CalculatorLinkContext,
  VariableDefinition,
} from '../../framework/types.js';
import type { UnitSymbol } from '../../framework/units.js';
import {
  dividerResistorCount,
  finiteStateNumber,
  outputName,
  pickUnits,
  ratioName,
  resistorName,
  resistorSelectName,
  MAX_DIVIDER_RESISTORS,
  MIN_DIVIDER_RESISTORS,
} from './voltage-divider-common.js';

/** Names of the input and tap voltages needed to design the chain. */
function voltageNames(count: number): string[] {
  const names = ['vin'];
  for (let index = 1; index < count; index += 1) {
    names.push(outputName(index));
  }
  return names;
}

/** Voltage at node 0..N, where node 0 is Vin and node N is ground. */
function nodeVoltage(
  state: Readonly<CalcState>,
  count: number,
  node: number,
): number | null {
  if (node === 0) {
    return finiteStateNumber(state, 'vin');
  }
  if (node === count) {
    return 0;
  }
  return finiteStateNumber(state, outputName(node));
}

/** All node voltages, or null when any voltage is missing. */
function nodeVoltages(
  state: Readonly<CalcState>,
  count: number,
): readonly number[] | null {
  const values: number[] = [];
  for (let node = 0; node <= count; node += 1) {
    const value = nodeVoltage(state, count, node);
    if (value === null) {
      return null;
    }
    values.push(value);
  }
  return values;
}

/** Validation for Vin: zero volts cannot determine a resistor ratio. */
function validateVin(state: Readonly<CalcState>): readonly string[] {
  const vin = finiteStateNumber(state, 'vin');
  return vin === 0
    ? ['Input voltage must not be zero for a resistor design.']
    : [];
}

/** Validation for R1: the chain needs a positive reference resistor. */
function validateR1(state: Readonly<CalcState>): readonly string[] {
  const r1 = finiteStateNumber(state, 'r1');
  return r1 !== null && r1 <= 0 ? ['R1 must be greater than zero.'] : [];
}

/** Validation for one tap voltage in a monotonic input-to-ground chain. */
function validateOutput(
  state: Readonly<CalcState>,
  index: number,
): readonly string[] {
  const messages: string[] = [];
  const vin = finiteStateNumber(state, 'vin');
  const value = finiteStateNumber(state, outputName(index));
  if (vin === null || vin === 0 || value === null) {
    return messages;
  }
  const direction = Math.sign(vin);
  if (direction * value <= 0 || direction * value >= direction * vin) {
    messages.push(
      'Each output must lie strictly between the input and ground.',
    );
  }
  const previous =
    index === 1 ? vin : finiteStateNumber(state, outputName(index - 1));
  if (previous !== null && direction * value >= direction * previous) {
    messages.push('Output voltages must be ordered toward ground.');
  }
  return messages;
}

/** Computes a divider ratio from an output voltage. */
function dividerRatio(
  state: Readonly<CalcState>,
  index: number,
): number | ReturnType<typeof missing> {
  const output = outputName(index);
  const vin = finiteStateNumber(state, 'vin');
  const value = finiteStateNumber(state, output);
  if (vin === null || vin === 0 || value === null) {
    return missing([
      ...(value === null ? [output] : []),
      ...(vin === null || vin === 0 ? ['vin'] : []),
    ]);
  }
  return value / vin;
}

/** Computes R2..RN from voltage drops across one unloaded series chain. */
function chainResistor(
  state: Readonly<CalcState>,
  count: number,
  resistor: number,
): number | ReturnType<typeof missing> {
  const r1 = finiteStateNumber(state, 'r1');
  const voltages = nodeVoltages(state, count);
  const needed: string[] = [];
  if (r1 === null) {
    needed.push('r1');
  }
  if (voltages === null) {
    needed.push(...voltageNames(count));
  }
  if (needed.length > 0) {
    return missing(needed);
  }
  if (r1 === null || voltages === null || r1 <= 0) {
    return missing([]);
  }
  const topDrop = voltages[0]! - voltages[1]!;
  const above = voltages[resistor - 1];
  const below = voltages[resistor];
  if (topDrop === 0 || above === undefined || below === undefined) {
    return missing([]);
  }
  const value = (r1 * (above - below)) / topDrop;
  return Number.isFinite(value) && value > 0 ? value : missing([]);
}

/** Builds the variable list for an N-resistor design. */
function buildVariables(
  config: CalculatorConfig,
): readonly VariableDefinition[] {
  const count = dividerResistorCount(config);
  const vars: VariableDefinition[] = [];

  vars.push({
    name: 'r1Select',
    label: 'R1 (E-series)',
    table: 'e-series-resistors',
    description:
      'Pick a preferred value, or type R1 directly below to match one.',
  });
  vars.push({
    name: 'r1',
    label: 'R1',
    unit: 'ohm',
    tableSelect: 'r1Select',
    tableField: 'value',
    description: 'Reference resistance from the input rail to output 1.',
    validate: validateR1,
  });
  vars.push({
    name: 'vin',
    label: 'Input voltage',
    unit: 'V',
    defaultDisplayUnit: 'V',
    default: 1,
    description:
      'Voltage across the whole divider. Set to 1 V to work directly ' +
      'with ratios.',
    validate: validateVin,
  });

  for (let index = 1; index < count; index += 1) {
    const output = outputName(index);
    vars.push({
      kind: 'heading',
      name: `output${index}Heading`,
      label: `Output ${index}`,
      description:
        `Output ${index} voltage, ratio, and resistor value to the ` +
        `next node.`,
    });
    vars.push({
      name: output,
      label: `Output ${index} voltage`,
      unit: 'V',
      defaultDisplayUnit: 'V',
      description: `Desired voltage at tap ${index}, measured to ground.`,
      validate: (state: Readonly<CalcState>) => validateOutput(state, index),
    });
    vars.push({
      name: ratioName(index),
      label: `Ratio ${index}`,
      unit: '1',
      editable: false,
      description: `Divider ratio at output ${index}.`,
      computable: (state: Readonly<CalcState>) => dividerRatio(state, index),
    });
    vars.push({
      name: resistorName(index + 1),
      label: `R${index + 1}`,
      unit: 'ohm',
      editable: false,
      description:
        `Exact resistance from output ${index} to the next node ` +
        'in the same series chain.',
      computable: (state: Readonly<CalcState>) =>
        chainResistor(state, count, index + 1),
    });
  }

  return vars;
}

/** Builds display units for the forward divider experiment. */
function experimentUnits(
  context: CalculatorLinkContext,
  count: number,
): Record<string, UnitSymbol> {
  const names = ['vin'];
  for (let resistor = 1; resistor <= count; resistor += 1) {
    names.push(resistorName(resistor));
  }
  for (let index = 1; index < count; index += 1) {
    names.push(outputName(index));
  }
  const units = pickUnits(names, context.units);
  if (units['vin'] === undefined) {
    units['vin'] = 'V';
  }
  for (let resistor = 1; resistor <= count; resistor += 1) {
    const name = resistorName(resistor);
    if (units[name] === undefined) {
      units[name] = 'ohm';
    }
  }
  for (let index = 1; index < count; index += 1) {
    const name = outputName(index);
    if (units[name] === undefined) {
      units[name] = 'V';
    }
  }
  return units;
}

/** Opens the forward divider with exact theoretical resistor values. */
function experimentWithDesign(
  context: CalculatorLinkContext,
): CalculatorLinkAction {
  const count = dividerResistorCount(context.config);
  const state: CalcState = {
    r1Select: null,
    r1: finiteStateNumber(context.state, 'r1'),
    vin: finiteStateNumber(context.state, 'vin'),
  };
  for (let resistor = 2; resistor <= count; resistor += 1) {
    state[resistorSelectName(resistor)] = null;
    state[resistorName(resistor)] = finiteStateNumber(
      context.state,
      resistorName(resistor),
    );
  }
  for (let index = 1; index < count; index += 1) {
    state[outputName(index)] = null;
  }
  return {
    kind: 'openCalculator',
    categoryId: 'electrical',
    calculatorId: 'voltage-divider',
    config: { nResistors: count },
    bookmark: {
      state,
      units: experimentUnits(context, count),
    },
  };
}

/**
 * Designs one unloaded series resistor chain in reverse. The user supplies
 * R1, Vin, and N-1 tap voltages; the calculator derives exact ratios and
 * R2..RN from the voltage drops between adjacent nodes.
 */
export const voltageDividerDesigner: CalculatorDefinition = {
  id: 'voltage-divider-designer',
  title: 'Design voltage divider',
  description:
    'Choose the number of resistors, set R1 and the input voltage, and ' +
    'enter the desired tap voltages. The calculator derives exact ratios ' +
    'and resistor values for one series divider chain.',
  config: [
    {
      name: 'nResistors',
      label: 'Number of resistors',
      kind: 'number',
      min: MIN_DIVIDER_RESISTORS,
      max: MAX_DIVIDER_RESISTORS,
      default: MIN_DIVIDER_RESISTORS,
      description: 'How many resistors in the designed chain.',
    },
  ],
  variables: buildVariables({}),
  buildVariables,
  links: [
    {
      label: 'Experiment and find real component values',
      createAction: experimentWithDesign,
    },
  ],
  testCases: [
    {
      r1Select: '10k',
      r1: 10000,
      vin: 5,
      output1Heading: null,
      vout_1: 2,
      ratio_1: 0.4,
      r2: 6666.666666666667,
    },
    {
      r1Select: '1k',
      r1: 1000,
      vin: 1,
      output1Heading: null,
      vout_1: 0.5,
      ratio_1: 0.5,
      r2: 1000,
    },
  ],
};
