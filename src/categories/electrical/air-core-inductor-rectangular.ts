import { missing } from '../../framework/missing.js';
import type { CalcState, CalculatorDefinition } from '../../framework/types.js';

/** Vacuum permeability μ0, in henries per metre. */
const VACUUM_PERMEABILITY = Math.PI * 4e-7;

function valueOf(state: Readonly<CalcState>, name: string): number | null {
  const value = state[name];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asinh(x: number): number {
  return Math.log(x + Math.sqrt(x * x + 1));
}

/**
 * Current-sheet inductance of a single-layer rectangular coil, from Niwa's
 * 1924 general formula (Grover, *Inductance Calculations*, p. 70). `width` and
 * `height` are the cross-section sides and `length` is the winding length, all
 * centre to centre of the wire. Valid for long and short coils alike.
 */
function rectangularCurrentSheet(
  width: number,
  height: number,
  length: number,
  turns: number,
): number {
  const ls = length * length;
  const ws = width * width;
  const hs = height * height;
  const sum = ws + hs;
  const diagonal = Math.sqrt(sum);

  const t1 = ((0.5 * length) / width) * asinh(height / length);
  const t2 = ((0.5 * length) / height) * asinh(width / length);
  const t3 =
    ((0.5 * (1 - ws / ls) * length) / width) *
    asinh(height / (length * Math.sqrt(1 + ws / ls)));
  const t4 =
    ((0.5 * (1 - hs / ls) * length) / height) *
    asinh(width / (length * Math.sqrt(1 + hs / ls)));
  const t5 = ((0.5 * width) / length) * asinh(height / width);
  const t6 = ((0.5 * height) / length) * asinh(width / height);
  const t7 =
    Math.PI / 2 - Math.atan((height * width) / (ls * Math.sqrt(1 + sum / ls)));
  const t8 =
    (ls / (3 * height * width)) *
    Math.sqrt(1 + sum / ls) *
    (1 - (0.5 * sum) / ls);
  const t9 = ls / (3 * height * width);
  const t10 =
    (ls / (3 * height * width)) *
    Math.sqrt(1 + hs / ls) *
    (1 - (0.5 * hs) / ls);
  const t11 =
    (ls / (3 * height * width)) *
    Math.sqrt(1 + ws / ls) *
    (1 - (0.5 * ws) / ls);
  const t12 =
    ((length / (6 * height * width)) *
      (diagonal * sum - height * hs - width * ws)) /
    ls;

  const series = t1 + t2 - t3 - t4 - t5 - t6 + t7 + t8 + t9 - t10 - t11 + t12;
  return (
    ((2 * VACUUM_PERMEABILITY) / Math.PI) *
    turns ** 2 *
    ((width * height) / length) *
    series
  );
}

/**
 * Inductance of a single-layer rectangular air-core coil. Niwa's current-sheet
 * formula handles both long and short rectangular coils; wire diameter and
 * proximity effects are not modelled.
 */
export const airCoreInductorRectangular: CalculatorDefinition = {
  id: 'air-core-inductor-rectangular',
  title: 'Air-core inductor (rectangular)',
  description:
    'Inductance of a single-layer air-core coil wound on a rectangular ' +
    'former, using Niwa’s current-sheet formula. Enter the turns, ' +
    'cross-section sides, and winding length.',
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
      name: 'width',
      label: 'Cross-section width',
      unit: 'm',
      defaultDisplayUnit: 'mm',
      description: 'One side of the rectangular cross-section.',
      validate: (state) => {
        const width = valueOf(state, 'width');
        return width !== null && width <= 0
          ? 'Cross-section width must be greater than zero.'
          : undefined;
      },
    },
    {
      name: 'height',
      label: 'Cross-section height',
      unit: 'm',
      defaultDisplayUnit: 'mm',
      description: 'The other side of the rectangular cross-section.',
      validate: (state) => {
        const height = valueOf(state, 'height');
        return height !== null && height <= 0
          ? 'Cross-section height must be greater than zero.'
          : undefined;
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
      description: 'Inductance of the rectangular coil.',
      computable: (state) => {
        const turns = valueOf(state, 'turns');
        const width = valueOf(state, 'width');
        const height = valueOf(state, 'height');
        const length = valueOf(state, 'length');
        if (
          turns === null ||
          width === null ||
          height === null ||
          length === null
        ) {
          return missing([
            ...(turns === null ? ['turns'] : []),
            ...(width === null ? ['width'] : []),
            ...(height === null ? ['height'] : []),
            ...(length === null ? ['length'] : []),
          ]);
        }
        if (length === 0) {
          return missing(['length']);
        }
        return rectangularCurrentSheet(width, height, length, turns);
      },
    },
  ],
  testCases: [
    {
      turns: 10,
      width: 0.01,
      height: 0.02,
      length: 0.03,
      inductance: 6.846008098223882e-7,
    },
    {
      turns: 20,
      width: 0.05,
      height: 0.05,
      length: 0.1,
      inductance: 1.007425633960076e-5,
    },
    {
      turns: 5,
      width: 0.02,
      height: 0.04,
      length: 0.005,
      inductance: 1.4795378651436312e-6,
    },
  ],
};
