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

/** Duty cycle of an ideal continuous-conduction boost. */
function dutyCycle(inputVoltage: number, outputVoltage: number): number {
  return 1 - inputVoltage / outputVoltage;
}

/** Inductor ripple current for an ideal continuous-conduction boost. */
function rippleCurrentFor(
  inputVoltage: number,
  outputVoltage: number,
  frequency: number,
  inductance: number,
): number {
  return (
    (inputVoltage * (outputVoltage - inputVoltage)) /
    (outputVoltage * frequency * inductance)
  );
}

/** Capacitor ripple voltage for an ideal boost output capacitor. */
function rippleVoltageFor(
  outputCurrent: number,
  duty: number,
  frequency: number,
  capacitance: number,
): number {
  return (outputCurrent * duty) / (frequency * capacitance);
}

/**
 * Boost converter ripple. Input and output voltage, switching frequency, and
 * output current are entered; the inductor and its ripple current solve from
 * each other, and the output capacitor and its ripple voltage solve from each
 * other. Boost output ripple depends on the load current, so that current is
 * a separate input. Ideal continuous-conduction operation and an ideal
 * capacitor (no ESR) are assumed.
 */
export const boostConverterRipple: CalculatorDefinition = {
  id: 'boost-converter-ripple',
  title: 'Boost converter ripple',
  description:
    'Ideal continuous-conduction boost: inductor ripple current and output ' +
    'capacitor ripple voltage. Enter the input, output, switching frequency, ' +
    'and output current, then either member of each pair.',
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
      description: 'Regulated output voltage; must be above the input voltage.',
      validate: (state) => {
        const outputVoltage = valueOf(state, 'outputVoltage');
        if (outputVoltage !== null && outputVoltage <= 0) {
          return 'Output voltage must be greater than zero.';
        }
        const inputVoltage = valueOf(state, 'inputVoltage');
        if (
          outputVoltage !== null &&
          inputVoltage !== null &&
          outputVoltage <= inputVoltage
        ) {
          return 'Output voltage must be above the input voltage.';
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
      name: 'outputCurrent',
      label: 'Output current',
      unit: 'A',
      description:
        'DC current drawn from the output. Boost output ripple depends on it.',
      validate: (state) => aboveZero(state, 'outputCurrent', 'Output current'),
    },
    {
      name: 'inductance',
      label: 'Inductance',
      unit: 'H',
      defaultDisplayUnit: 'uH',
      description: 'Boost inductor value. Enter it or the ripple current.',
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
          outputVoltage <= inputVoltage
        ) {
          return missing([]);
        }
        return (
          (inputVoltage * (outputVoltage - inputVoltage)) /
          (outputVoltage * frequency * rippleCurrent)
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
          outputVoltage <= inputVoltage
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
        const inputVoltage = valueOf(state, 'inputVoltage');
        const outputVoltage = valueOf(state, 'outputVoltage');
        const outputCurrent = valueOf(state, 'outputCurrent');
        const rippleVoltage = valueOf(state, 'rippleVoltage');
        const frequency = valueOf(state, 'frequency');
        if (
          inputVoltage === null ||
          outputVoltage === null ||
          outputCurrent === null ||
          rippleVoltage === null ||
          frequency === null
        ) {
          return missing([
            ...(inputVoltage === null ? ['inputVoltage'] : []),
            ...(outputVoltage === null ? ['outputVoltage'] : []),
            ...(outputCurrent === null ? ['outputCurrent'] : []),
            ...(rippleVoltage === null ? ['rippleVoltage'] : []),
            ...(frequency === null ? ['frequency'] : []),
          ]);
        }
        if (
          inputVoltage <= 0 ||
          outputVoltage <= 0 ||
          outputCurrent <= 0 ||
          rippleVoltage <= 0 ||
          frequency <= 0 ||
          outputVoltage <= inputVoltage
        ) {
          return missing([]);
        }
        return (
          (outputCurrent * dutyCycle(inputVoltage, outputVoltage)) /
          (frequency * rippleVoltage)
        );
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
        const inputVoltage = valueOf(state, 'inputVoltage');
        const outputVoltage = valueOf(state, 'outputVoltage');
        const outputCurrent = valueOf(state, 'outputCurrent');
        const capacitance = valueOf(state, 'capacitance');
        const frequency = valueOf(state, 'frequency');
        if (
          inputVoltage === null ||
          outputVoltage === null ||
          outputCurrent === null ||
          capacitance === null ||
          frequency === null
        ) {
          return missing([
            ...(inputVoltage === null ? ['inputVoltage'] : []),
            ...(outputVoltage === null ? ['outputVoltage'] : []),
            ...(outputCurrent === null ? ['outputCurrent'] : []),
            ...(capacitance === null ? ['capacitance'] : []),
            ...(frequency === null ? ['frequency'] : []),
          ]);
        }
        if (
          inputVoltage <= 0 ||
          outputVoltage <= 0 ||
          outputCurrent <= 0 ||
          capacitance <= 0 ||
          frequency <= 0 ||
          outputVoltage <= inputVoltage
        ) {
          return missing([]);
        }
        return rippleVoltageFor(
          outputCurrent,
          dutyCycle(inputVoltage, outputVoltage),
          frequency,
          capacitance,
        );
      },
      validate: (state) =>
        aboveZero(state, 'rippleVoltage', 'Output ripple voltage'),
    },
  ],
  testCases: [
    {
      inputVoltage: 5,
      outputVoltage: 12,
      frequency: 500e3,
      outputCurrent: 0.5,
      inductance: 10e-6,
      rippleCurrent: rippleCurrentFor(5, 12, 500e3, 10e-6),
      capacitance: 22e-6,
      rippleVoltage: rippleVoltageFor(0.5, dutyCycle(5, 12), 500e3, 22e-6),
    },
    {
      inputVoltage: 3.7,
      outputVoltage: 12,
      frequency: 1e6,
      outputCurrent: 0.3,
      inductance: 4.7e-6,
      rippleCurrent: rippleCurrentFor(3.7, 12, 1e6, 4.7e-6),
      capacitance: 47e-6,
      rippleVoltage: rippleVoltageFor(0.3, dutyCycle(3.7, 12), 1e6, 47e-6),
    },
    {
      inputVoltage: 12,
      outputVoltage: 48,
      frequency: 200e3,
      outputCurrent: 0.2,
      inductance: 100e-6,
      rippleCurrent: rippleCurrentFor(12, 48, 200e3, 100e-6),
      capacitance: 100e-6,
      rippleVoltage: rippleVoltageFor(0.2, dutyCycle(12, 48), 200e3, 100e-6),
    },
  ],
};
