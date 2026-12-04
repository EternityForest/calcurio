import { missing } from '../../framework/missing.js';
import type { CalcState, CalculatorDefinition } from '../../framework/types.js';

function valueOf(state: Readonly<CalcState>, name: string): number | null {
  const value = state[name];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function aboveZero(
  state: Readonly<CalcState>,
  name: string,
  label: string,
): string | undefined {
  const value = valueOf(state, name);
  return value !== null && value <= 0
    ? `${label} must be greater than zero.`
    : undefined;
}

/** Inductor ripple current for an ideal continuous-conduction buck. */
function rippleCurrentFor(
  inputVoltage: number,
  outputVoltage: number,
  frequency: number,
  inductance: number,
): number {
  return (
    (outputVoltage * (inputVoltage - outputVoltage)) /
    (inputVoltage * frequency * inductance)
  );
}

/** Capacitor ripple voltage for an ideal buck output capacitor. */
function rippleVoltageFor(
  rippleCurrent: number,
  frequency: number,
  capacitance: number,
): number {
  return rippleCurrent / (8 * frequency * capacitance);
}

/**
 * Buck converter ripple. Input and output voltage and switching frequency are
 * entered; the inductor and its ripple current solve from each other, and the
 * output capacitor and its ripple voltage solve from each other once the
 * ripple current is known. Ideal continuous-conduction operation and an ideal
 * capacitor (no ESR) are assumed.
 */
export const buckConverterRipple: CalculatorDefinition = {
  id: 'buck-converter-ripple',
  title: 'Buck converter ripple',
  description:
    'Ideal continuous-conduction buck: inductor ripple current and output ' +
    'capacitor ripple voltage. Enter the input, output, and switching ' +
    'frequency, then either member of each pair.',
  variables: [
    {
      name: 'inputVoltage',
      label: 'Input voltage',
      unit: 'V',
      description: 'DC input voltage.',
      validate: (state) => aboveZero(state, 'inputVoltage', 'Input voltage'),
    },
    {
      name: 'outputVoltage',
      label: 'Output voltage',
      unit: 'V',
      description: 'Regulated output voltage; must be below the input voltage.',
      validate: (state) => {
        const outputVoltage = valueOf(state, 'outputVoltage');
        if (outputVoltage !== null && outputVoltage <= 0) {
          return 'Output voltage must be greater than zero.';
        }
        const inputVoltage = valueOf(state, 'inputVoltage');
        if (
          outputVoltage !== null &&
          inputVoltage !== null &&
          outputVoltage >= inputVoltage
        ) {
          return 'Output voltage must be below the input voltage.';
        }
        return undefined;
      },
    },
    {
      name: 'frequency',
      label: 'Switching frequency',
      unit: 'Hz',
      defaultDisplayUnit: 'kHz',
      description: 'Switching frequency.',
      validate: (state) => aboveZero(state, 'frequency', 'Switching frequency'),
    },
    {
      name: 'inductance',
      label: 'Inductance',
      unit: 'H',
      defaultDisplayUnit: 'uH',
      description: 'Buck inductor value. Enter it or the ripple current.',
      computable: (state) => {
        const inputVoltage = valueOf(state, 'inputVoltage');
        const outputVoltage = valueOf(state, 'outputVoltage');
        const frequency = valueOf(state, 'frequency');
        const rippleCurrent = valueOf(state, 'rippleCurrent');
        if (
          inputVoltage === null ||
          outputVoltage === null ||
          frequency === null ||
          rippleCurrent === null
        ) {
          return missing([
            ...(inputVoltage === null ? ['inputVoltage'] : []),
            ...(outputVoltage === null ? ['outputVoltage'] : []),
            ...(frequency === null ? ['frequency'] : []),
            ...(rippleCurrent === null ? ['rippleCurrent'] : []),
          ]);
        }
        if (
          inputVoltage <= 0 ||
          outputVoltage <= 0 ||
          frequency <= 0 ||
          rippleCurrent <= 0 ||
          outputVoltage >= inputVoltage
        ) {
          return missing([]);
        }
        return (
          (outputVoltage * (inputVoltage - outputVoltage)) /
          (inputVoltage * frequency * rippleCurrent)
        );
      },
      validate: (state) => aboveZero(state, 'inductance', 'Inductance'),
    },
    {
      name: 'rippleCurrent',
      label: 'Inductor ripple current',
      unit: 'A',
      description: 'Peak-to-peak inductor current. Enter it or the inductance.',
      computable: (state) => {
        const inputVoltage = valueOf(state, 'inputVoltage');
        const outputVoltage = valueOf(state, 'outputVoltage');
        const frequency = valueOf(state, 'frequency');
        const inductance = valueOf(state, 'inductance');
        if (
          inputVoltage === null ||
          outputVoltage === null ||
          frequency === null ||
          inductance === null
        ) {
          return missing([
            ...(inputVoltage === null ? ['inputVoltage'] : []),
            ...(outputVoltage === null ? ['outputVoltage'] : []),
            ...(frequency === null ? ['frequency'] : []),
            ...(inductance === null ? ['inductance'] : []),
          ]);
        }
        if (
          inputVoltage <= 0 ||
          outputVoltage <= 0 ||
          frequency <= 0 ||
          inductance <= 0 ||
          outputVoltage >= inputVoltage
        ) {
          return missing([]);
        }
        return rippleCurrentFor(
          inputVoltage,
          outputVoltage,
          frequency,
          inductance,
        );
      },
      validate: (state) =>
        aboveZero(state, 'rippleCurrent', 'Inductor ripple current'),
    },
    {
      name: 'capacitance',
      label: 'Output capacitance',
      unit: 'F',
      defaultDisplayUnit: 'uF',
      description: 'Output capacitor value. Enter it or the ripple voltage.',
      computable: (state) => {
        const rippleCurrent = valueOf(state, 'rippleCurrent');
        const rippleVoltage = valueOf(state, 'rippleVoltage');
        const frequency = valueOf(state, 'frequency');
        if (
          rippleCurrent === null ||
          rippleVoltage === null ||
          frequency === null
        ) {
          return missing([
            ...(rippleCurrent === null ? ['rippleCurrent'] : []),
            ...(rippleVoltage === null ? ['rippleVoltage'] : []),
            ...(frequency === null ? ['frequency'] : []),
          ]);
        }
        if (rippleCurrent <= 0 || rippleVoltage <= 0 || frequency <= 0) {
          return missing([]);
        }
        return rippleCurrent / (8 * frequency * rippleVoltage);
      },
      validate: (state) =>
        aboveZero(state, 'capacitance', 'Output capacitance'),
    },
    {
      name: 'rippleVoltage',
      label: 'Output ripple voltage',
      unit: 'V',
      defaultDisplayUnit: 'mV',
      description:
        'Peak-to-peak output voltage ripple. Enter it or the capacitance.',
      computable: (state) => {
        const rippleCurrent = valueOf(state, 'rippleCurrent');
        const capacitance = valueOf(state, 'capacitance');
        const frequency = valueOf(state, 'frequency');
        if (
          rippleCurrent === null ||
          capacitance === null ||
          frequency === null
        ) {
          return missing([
            ...(rippleCurrent === null ? ['rippleCurrent'] : []),
            ...(capacitance === null ? ['capacitance'] : []),
            ...(frequency === null ? ['frequency'] : []),
          ]);
        }
        if (rippleCurrent <= 0 || capacitance <= 0 || frequency <= 0) {
          return missing([]);
        }
        return rippleVoltageFor(rippleCurrent, frequency, capacitance);
      },
      validate: (state) =>
        aboveZero(state, 'rippleVoltage', 'Output ripple voltage'),
    },
  ],
  testCases: [
    {
      inputVoltage: 12,
      outputVoltage: 5,
      frequency: 500e3,
      inductance: 10e-6,
      rippleCurrent: rippleCurrentFor(12, 5, 500e3, 10e-6),
      capacitance: 22e-6,
      rippleVoltage: rippleVoltageFor(
        rippleCurrentFor(12, 5, 500e3, 10e-6),
        500e3,
        22e-6,
      ),
    },
    {
      inputVoltage: 24,
      outputVoltage: 12,
      frequency: 250e3,
      inductance: 47e-6,
      rippleCurrent: rippleCurrentFor(24, 12, 250e3, 47e-6),
      capacitance: 100e-6,
      rippleVoltage: rippleVoltageFor(
        rippleCurrentFor(24, 12, 250e3, 47e-6),
        250e3,
        100e-6,
      ),
    },
    {
      inputVoltage: 5,
      outputVoltage: 3.3,
      frequency: 1e6,
      inductance: 4.7e-6,
      rippleCurrent: rippleCurrentFor(5, 3.3, 1e6, 4.7e-6),
      capacitance: 10e-6,
      rippleVoltage: rippleVoltageFor(
        rippleCurrentFor(5, 3.3, 1e6, 4.7e-6),
        1e6,
        10e-6,
      ),
    },
  ],
};
