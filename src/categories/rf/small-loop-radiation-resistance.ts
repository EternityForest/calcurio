import { missing } from '../../framework/missing.js';
import type { CalcState, CalculatorDefinition } from '../../framework/types.js';

function valueOf(state: Readonly<CalcState>, name: string): number | null {
  const value = state[name];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

// 320 * pi^4 = 31168.1..., the constant in the small-loop formula below.
const COEFFICIENT = 320 * Math.PI ** 4;

// Speed of light in vacuum, in metres per second, relating wavelength
// and frequency (wavelength = c / frequency).
const SPEED_OF_LIGHT = 299792458;

/**
 * Radiation resistance of an electrically small loop,
 * R_r = 320 pi^4 N^2 A^2 / lambda^4, for N closely spaced turns each
 * enclosing area A at wavelength lambda. The perimeter does not enter the
 * formula — the loop area already captures size and shape — but the
 * perimeter-to-wavelength ratio shows whether the loop is small enough for
 * the formula to apply.
 */
export const smallLoopRadiationResistance: CalculatorDefinition = {
  id: 'small-loop-radiation-resistance',
  title: 'Electrically small loop radiation resistance',
  description:
    'Radiation resistance of an electrically small loop, ' +
    '320 pi^4 N^2 A^2 / lambda^4. Enter the loop area, perimeter, turns, ' +
    'and wavelength or frequency. The perimeter is not part ' +
    'of the formula; it is used for the perimeter-to-wavelength ' +
    'ratio, which should be well below ' +
    'one — commonly a third of a wavelength or less — for the small-loop ' +
    'approximation to hold.',
  variables: [
    {
      name: 'loopArea',
      label: 'Loop area',
      unit: 'm^2',
      defaultDisplayUnit: 'cm^2',
      description:
        'Area enclosed by a single turn of the loop. For a multi-turn ' +
        'loop, each closely spaced turn encloses about this area.',
      validate: (state) => {
        const loopArea = valueOf(state, 'loopArea');
        return loopArea !== null && loopArea <= 0
          ? 'Loop area must be greater than zero.'
          : undefined;
      },
    },
    {
      name: 'perimeter',
      label: 'Perimeter',
      unit: 'm',
      description:
        'Length around a single turn of the loop. Not part of the ' +
        'radiation resistance formula; used with the wavelength to check ' +
        'that the loop is electrically small.',
      validate: (state) => {
        const perimeter = valueOf(state, 'perimeter');
        const wavelength = valueOf(state, 'wavelength');
        if (perimeter !== null && perimeter <= 0) {
          return 'Perimeter must be greater than zero.';
        }
        if (
          perimeter !== null &&
          perimeter > 0 &&
          wavelength !== null &&
          wavelength > 0 &&
          perimeter >= wavelength / 3
        ) {
          return (
            'Perimeter is at least a third of a wavelength; the ' +
            'small-loop formula may be inaccurate.'
          );
        }
        return undefined;
      },
    },
    {
      name: 'turns',
      label: 'Turns',
      unit: '1',
      default: 1,
      description: 'Number of turns in the loop.',
      validate: (state) => {
        const turns = valueOf(state, 'turns');
        return turns !== null && turns <= 0
          ? 'Turns must be greater than zero.'
          : undefined;
      },
    },
    {
      name: 'wavelength',
      label: 'Wavelength',
      unit: 'm',
      description:
        'Free-space wavelength at the operating frequency. The same ' +
        'quantity as the frequency, related by wavelength = c / frequency.',
      validate: (state) => {
        const wavelength = valueOf(state, 'wavelength');
        return wavelength !== null && wavelength <= 0
          ? 'Wavelength must be greater than zero.'
          : undefined;
      },
      equivalent: {
        frequency: (wavelength: number) => SPEED_OF_LIGHT / wavelength,
      },
    },
    {
      name: 'frequency',
      label: 'Frequency',
      unit: 'Hz',
      defaultDisplayUnit: 'MHz',
      description:
        'Operating frequency. The same quantity as the wavelength, ' +
        'related by frequency = c / wavelength.',
      validate: (state) => {
        const frequency = valueOf(state, 'frequency');
        return frequency !== null && frequency <= 0
          ? 'Frequency must be greater than zero.'
          : undefined;
      },
      equivalent: {
        wavelength: (frequency: number) => SPEED_OF_LIGHT / frequency,
      },
    },
    {
      name: 'radiationResistance',
      label: 'Radiation resistance',
      unit: 'ohm',
      editable: false,
      description:
        'Radiation resistance from 320 pi^4 N^2 A^2 / lambda^4, with the ' +
        'loop area in square metres and the wavelength in metres.',
      computable: (state) => {
        const loopArea = valueOf(state, 'loopArea');
        const turns = valueOf(state, 'turns');
        const wavelength = valueOf(state, 'wavelength');
        if (loopArea === null || turns === null || wavelength === null) {
          return missing([
            ...(loopArea === null ? ['loopArea'] : []),
            ...(turns === null ? ['turns'] : []),
            ...(wavelength === null ? ['wavelength'] : []),
          ]);
        }
        if (loopArea <= 0 || turns <= 0 || wavelength <= 0) {
          return missing([]);
        }
        return (
          (COEFFICIENT * turns * turns * loopArea * loopArea) / wavelength ** 4
        );
      },
    },
    {
      name: 'perimeterToWavelength',
      label: 'Perimeter / wavelength',
      unit: '1',
      editable: false,
      description:
        'Perimeter divided by the wavelength. Well below one — commonly ' +
        'a third or less — for the small-loop approximation to hold.',
      computable: (state) => {
        const perimeter = valueOf(state, 'perimeter');
        const wavelength = valueOf(state, 'wavelength');
        if (perimeter === null || wavelength === null) {
          return missing([
            ...(perimeter === null ? ['perimeter'] : []),
            ...(wavelength === null ? ['wavelength'] : []),
          ]);
        }
        if (perimeter <= 0 || wavelength <= 0) {
          return missing([]);
        }
        return perimeter / wavelength;
      },
    },
  ],
  testCases: [
    {
      // Circular loop 1 m around (lambda/10), one turn:
      // A = pi / (4 pi^2) = 1 / (4 pi) m^2, R_r = 0.019739... ohm.
      loopArea: 0.07957747154594767,
      perimeter: 1,
      turns: 1,
      wavelength: 10,
      frequency: 29979245.8,
      radiationResistance: 0.019739208802178717,
      perimeterToWavelength: 0.1,
    },
    {
      // Square loop 0.4 m around, one turn, lambda = 3 m.
      loopArea: 0.01,
      perimeter: 0.4,
      turns: 1,
      wavelength: 3,
      frequency: 99930819.33333333,
      radiationResistance: 0.0384826038652849,
      perimeterToWavelength: 0.13333333333333333,
    },
    {
      // Circular loop, radius 5 cm, ten turns, lambda = 3 m.
      loopArea: 0.007853981633974483,
      perimeter: 0.3141592653589793,
      turns: 10,
      wavelength: 3,
      frequency: 99930819.33333333,
      radiationResistance: 2.373800477963714,
      perimeterToWavelength: 0.10471975511965978,
    },
  ],
};
