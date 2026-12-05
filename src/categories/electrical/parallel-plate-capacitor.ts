import { missing } from '../../framework/missing.js';
import type { CalcState, CalculatorDefinition } from '../../framework/types.js';

/** Vacuum permittivity ε0, in farads per metre. */
const VACUUM_PERMITTIVITY = 8.8541878128e-12;

function valueOf(state: Readonly<CalcState>, name: string): number | null {
  const value = state[name];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Capacitance of a parallel-plate capacitor.
 * C = ε0 εr A / d
 * A dielectric row supplies εr, or its value can be typed directly.
 */
export const parallelPlateCapacitor: CalculatorDefinition = {
  id: 'parallel-plate-capacitor',
  title: 'Parallel plate capacitor',
  description:
    'Capacitance of two parallel plates separated by a dielectric, using ' +
    'C = ε₀εᵣA/d. Pick a dielectric to bring in its relative permittivity, ' +
    'then set the plate area (or a circular plate diameter) and separation.',
  variables: [
    {
      name: 'dielectric',
      label: 'Dielectric',
      table: 'dielectrics',
      default: 'air',
      description:
        'Insulating material between the plates, which sets εr. Type a ' +
        'relative permittivity below to use a material not listed.',
    },
    {
      name: 'dielectricConstant',
      label: 'Relative permittivity',
      unit: '1',
      tableSelect: 'dielectric',
      tableField: 'relativePermittivity',
      description: 'Dielectric constant εr of the material between the plates.',
      validate: (state) => {
        const relative = valueOf(state, 'dielectricConstant');
        return relative !== null && relative < 1
          ? 'Relative permittivity must be at least 1.'
          : undefined;
      },
    },
    {
      name: 'area',
      label: 'Plate area',
      unit: 'm^2',
      defaultDisplayUnit: 'cm^2',
      description:
        'Overlapping area of the two plates. A circular plate diameter can ' +
        'be entered instead.',
      equivalent: {
        diameter: (area: number) => 2 * Math.sqrt(area / Math.PI),
      },
      validate: (state) => {
        const area = valueOf(state, 'area');
        return area !== null && area <= 0
          ? 'Plate area must be greater than zero.'
          : undefined;
      },
    },
    {
      name: 'diameter',
      label: 'Plate diameter',
      unit: 'm',
      defaultDisplayUnit: 'cm',
      description: 'Diameter of circular plates with this area.',
      equivalent: {
        area: (diameter: number) => (Math.PI * diameter ** 2) / 4,
      },
    },
    {
      name: 'distance',
      label: 'Plate separation',
      unit: 'm',
      defaultDisplayUnit: 'mm',
      description: 'Gap between the plates, filled by the dielectric.',
      validate: (state) => {
        const distance = valueOf(state, 'distance');
        return distance !== null && distance <= 0
          ? 'Plate separation must be greater than zero.'
          : undefined;
      },
    },
    {
      name: 'capacitance',
      label: 'Capacitance',
      unit: 'F',
      defaultDisplayUnit: 'pF',
      editable: false,
      description: 'Capacitance of the parallel-plate structure.',
      computable: (state) => {
        const relative = valueOf(state, 'dielectricConstant');
        const area = valueOf(state, 'area');
        const distance = valueOf(state, 'distance');
        if (relative === null || area === null || distance === null) {
          return missing([
            ...(relative === null ? ['dielectricConstant'] : []),
            ...(area === null ? ['area'] : []),
            ...(distance === null ? ['distance'] : []),
          ]);
        }
        if (distance === 0) {
          return missing(['distance']);
        }
        return (VACUUM_PERMITTIVITY * relative * area) / distance;
      },
    },
  ],
  testCases: [
    {
      dielectric: 'air',
      dielectricConstant: 1.00059,
      area: 0.01,
      diameter: 0.11283791670955126,
      distance: 0.001,
      capacitance: 8.859411783609553e-11,
    },
    {
      dielectric: 'ptfe',
      dielectricConstant: 2.1,
      area: 0.005,
      diameter: 0.07978845608028654,
      distance: 0.0001,
      capacitance: 9.29689720344e-10,
    },
    {
      dielectric: 'fr4',
      dielectricConstant: 4.4,
      area: 0.002,
      diameter: 0.050462650440403205,
      distance: 0.0016,
      capacitance: 4.86980329704e-11,
    },
  ],
};
