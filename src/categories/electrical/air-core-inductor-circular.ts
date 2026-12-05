import { missing } from '../../framework/missing.js';
import type { CalcState, CalculatorDefinition } from '../../framework/types.js';

/** Vacuum permeability μ0, in henries per metre. */
const VACUUM_PERMEABILITY = Math.PI * 4e-7;

function valueOf(state: Readonly<CalcState>, name: string): number | null {
  const value = state[name];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Nagaoka's coefficient for a single-layer solenoid, where `ratio` is the coil
 * diameter divided by its length. Computed from the complete elliptic
 * integrals by the arithmetic–geometric mean, following Lorenz's current-sheet
 * solution; the coefficient falls below 1 as the coil becomes shorter.
 */
function nagaokaCoefficient(ratio: number): number {
  if (ratio === 0) {
    return 1;
  }
  const squared = ratio * ratio;
  let series = squared / (1 + squared);
  let c = 1;
  let a = 1;
  let b = Math.sqrt(1 - series);
  let e = 1 - series / 2;
  let factor = 1;
  let previous;
  do {
    previous = c;
    c = (a - b) / 2;
    e -= factor * c * c;
    const nextA = (a + b) / 2;
    b = Math.sqrt(a * b);
    factor *= 2;
    series += factor * c * c;
    a = nextA;
  } while (c < previous);
  const k = Math.PI / (2 * a);
  const ke = (k * series) / 2;
  e *= k;
  const root = Math.sqrt(1 + squared);
  return (
    (1 / (3 * Math.PI)) *
    (((4 * root) / squared) * ke + 4 * root * e - 4 * ratio)
  );
}

/**
 * Inductance of a single-layer circular air-core solenoid.
 * L = μ0 N² A K_N / ℓ, with Nagaoka's coefficient K_N for the field
 * non-uniformity. Wire diameter and proximity effects are not modelled.
 */
export const airCoreInductorCircular: CalculatorDefinition = {
  id: 'air-core-inductor-circular',
  title: 'Air-core inductor (circular)',
  description:
    'Inductance of a single-layer air-core solenoid wound on a circular ' +
    'former, using the Lorenz current-sheet formula with Nagaoka’s ' +
    'coefficient. Enter the turns, coil diameter, and winding length.',
  variables: [
    {
      name: 'turns',
      label: 'Turns',
      unit: '1',
      description: 'Number of turns in the single layer.',
      validate: (state) => {
        const turns = valueOf(state, 'turns');
        return turns !== null && turns <= 0
          ? 'Turns must be greater than zero.'
          : undefined;
      },
    },
    {
      name: 'diameter',
      label: 'Coil diameter',
      unit: 'm',
      defaultDisplayUnit: 'mm',
      description:
        'Diameter of the coil, measured centre to centre of the wire.',
      equivalent: {
        radius: (diameter: number) => diameter / 2,
      },
      validate: (state) => {
        const diameter = valueOf(state, 'diameter');
        return diameter !== null && diameter <= 0
          ? 'Coil diameter must be greater than zero.'
          : undefined;
      },
    },
    {
      name: 'radius',
      label: 'Coil radius',
      unit: 'm',
      defaultDisplayUnit: 'mm',
      description: 'Radius of the coil, measured to the centre of the wire.',
      equivalent: {
        diameter: (radius: number) => 2 * radius,
      },
    },
    {
      name: 'length',
      label: 'Coil length',
      unit: 'm',
      defaultDisplayUnit: 'mm',
      description:
        'Length of the winding, measured centre to centre of the ends.',
      validate: (state) => {
        const length = valueOf(state, 'length');
        return length !== null && length <= 0
          ? 'Coil length must be greater than zero.'
          : undefined;
      },
    },
    {
      name: 'inductance',
      label: 'Inductance',
      unit: 'H',
      defaultDisplayUnit: 'uH',
      editable: false,
      description: 'Inductance of the solenoid.',
      computable: (state) => {
        const turns = valueOf(state, 'turns');
        const diameter = valueOf(state, 'diameter');
        const length = valueOf(state, 'length');
        if (turns === null || diameter === null || length === null) {
          return missing([
            ...(turns === null ? ['turns'] : []),
            ...(diameter === null ? ['diameter'] : []),
            ...(length === null ? ['length'] : []),
          ]);
        }
        if (length === 0) {
          return missing(['length']);
        }
        const area = (Math.PI * diameter ** 2) / 4;
        const coefficient = nagaokaCoefficient(diameter / length);
        return (VACUUM_PERMEABILITY * turns ** 2 * area * coefficient) / length;
      },
    },
  ],
  testCases: [
    {
      turns: 10,
      diameter: 0.0254,
      radius: 0.0127,
      length: 0.0254,
      inductance: 1.7257925339347245e-6,
    },
    {
      turns: 20,
      diameter: 0.05,
      radius: 0.025,
      length: 0.1,
      inductance: 8.074676217983299e-6,
    },
    {
      turns: 50,
      diameter: 0.01,
      radius: 0.005,
      length: 0.02,
      inductance: 1.0093345272479125e-5,
    },
    {
      turns: 5,
      diameter: 0.1,
      radius: 0.05,
      length: 0.005,
      inductance: 6.1001463495096645e-6,
    },
  ],
};
