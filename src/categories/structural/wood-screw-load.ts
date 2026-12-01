/**
 * NDS Wood Screw Load calculator. Computes withdrawal (pull-out) and single
 * shear (lateral) design values for standard wood screws and lag screws using
 * the NDS yield limit equations.
 *
 * References:
 * - NDS for Wood Construction, Chapter 12: Table 12.3.1A yield limit
 *   equations, Table 12.3.1B reduction term, Sections 12.1.4.6 and 12.1.5.6
 *   minimum penetration, Sections 12.2.1 and 12.2.2 withdrawal.
 * - NDS Appendix I, Table I1 for default bending yield strength (Fyb).
 *
 * Both members are assumed to be the same wood species, so Re = 1 and
 * Fes = Fem. Because the yield limit equations are used directly, penetration
 * enters as the bearing length; the tabulated-value reduction factor Cd is not
 * applied on top. The minimum penetration (4D for lag screws, 6D for standard
 * wood screws) still governs: below it the lateral capacity is zero.
 */

import { isMissing, missing, type MissingValue } from '../../framework/missing.js';
import type { CalcState, CalculatorDefinition } from '../../framework/types.js';
import { findScrewType } from './screw-types.js';
import { findWoodScrew } from './wood-screws.js';

const MM_PER_IN = 25.4;
const PSI_TO_MPA = 0.006894757293168361;
const LB_TO_N = 4.4482216152605;
const LB_PER_IN_TO_N_PER_MM = LB_TO_N / MM_PER_IN;

function valueOf(state: Readonly<CalcState>, name: string): number | null {
  const value = state[name];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** NDS Appendix I Table I1 default bending yield strength, in psi. */
function fybPsi(screwType: string, diameterMm: number): number {
  const dIn = diameterMm / MM_PER_IN;
  if (screwType === 'lag') {
    if (dIn <= 0.28) return 70000;
    if (dIn <= 0.34) return 60000;
    return 45000;
  }
  // Standard wood screws and nails.
  if (dIn <= 0.142) return 100000;
  if (dIn <= 0.177) return 90000;
  if (dIn <= 0.236) return 80000;
  if (dIn <= 0.273) return 70000;
  return 45000;
}

/** Dowel bearing strength at an angle to grain, in psi (Hankinson). */
function dowelBearingPsi(G: number, angleDeg: number): number {
  const feParallel = 11200 * Math.pow(G, 1.84);
  const fePerp = 2120 * Math.pow(G, 1.53);
  const rad = (angleDeg * Math.PI) / 180;
  const sin = Math.sin(rad);
  const cos = Math.cos(rad);
  return (feParallel * fePerp) / (feParallel * sin * sin + fePerp * cos * cos);
}

type YieldMode = 'Im' | 'Is' | 'II' | 'IIIm' | 'IIIs' | 'IV';

const YIELD_MODES: readonly YieldMode[] = [
  'Im',
  'Is',
  'II',
  'IIIm',
  'IIIs',
  'IV',
];

/** Kθ = 1 + (θ/90)/4. */
function kTheta(angleDeg: number): number {
  return 1 + 0.25 * (angleDeg / 90);
}

/** Reduction term Rd for a yield mode (NDS Table 12.3.1B). */
function reductionTerm(mode: YieldMode, dIn: number, angleDeg: number): number {
  const kt = kTheta(angleDeg);
  if (dIn < 0.25) {
    return kt;
  }
  if (mode === 'Im' || mode === 'Is') return 4 * kt;
  if (mode === 'II') return 3.6 * kt;
  return 3.2 * kt;
}

interface LateralResult {
  readonly governingMode: YieldMode;
  /** Design lateral capacity in N, or 0 below the minimum penetration. */
  readonly capacity: number;
  readonly meetsMinimum: boolean;
}

/**
 * Single shear capacity from the NDS yield limit equations. Both members use
 * the same wood species, so Re = 1 and Fes = Fem.
 */
function lateralCapacity(
  G: number,
  diameterMm: number,
  sideThicknessMm: number,
  mainPenetrationMm: number,
  angleDeg: number,
  fyb: number,
  minPenetration: number,
): LateralResult {
  const d = diameterMm / MM_PER_IN;
  const ts = sideThicknessMm / MM_PER_IN;
  const tm = mainPenetrationMm / MM_PER_IN;
  const fem = dowelBearingPsi(G, angleDeg);
  const fes = fem;
  const re = fem / fes;
  const rt = tm / ts;

  const k1 =
    Math.sqrt(
      re +
        2 * re * re * (1 + rt + rt * rt) +
        rt * rt * Math.pow(re, 3) -
        re * (1 + rt),
    ) /
    (1 + re);
  const k2 =
    -1 +
    Math.sqrt(
      (2 * (1 + re)) / re +
        (2 * fyb * (1 + 2 * re) * d * d) / (3 * fem * tm * tm),
    );
  const k3 =
    -1 +
    Math.sqrt(
      (2 * (1 + re)) / re +
        (2 * fyb * (2 + re) * d * d) / (3 * fem * ts * ts),
    );

  const modes: Record<YieldMode, number> = {
    Im: (d * tm * fem) / reductionTerm('Im', d, angleDeg),
    Is: (d * ts * fes) / reductionTerm('Is', d, angleDeg),
    II: (k1 * d * ts * fem) / reductionTerm('II', d, angleDeg),
    IIIm:
      (k2 * d * tm * fem) /
      ((1 + 2 * re) * reductionTerm('IIIm', d, angleDeg)),
    IIIs:
      (k3 * d * ts * fes) /
      ((2 + re) * reductionTerm('IIIs', d, angleDeg)),
    IV:
      ((d * d) / reductionTerm('IV', d, angleDeg)) *
      Math.sqrt((2 * fem * fyb) / (3 * (1 + re))),
  };

  let governingMode: YieldMode = 'Im';
  let governing = modes.Im;
  for (const mode of YIELD_MODES) {
    if (modes[mode] < governing) {
      governing = modes[mode];
      governingMode = mode;
    }
  }

  const meetsMinimum = mainPenetrationMm >= minPenetration * diameterMm;
  return {
    governingMode,
    capacity: meetsMinimum ? governing * LB_TO_N : 0,
    meetsMinimum,
  };
}

/** Withdrawal design value per mm of thread penetration, in N/mm. */
function withdrawalPerMm(
  screwType: string,
  G: number,
  diameterMm: number,
): number {
  const dIn = diameterMm / MM_PER_IN;
  const wLbPerIn =
    screwType === 'lag'
      ? 1800 * Math.pow(G, 1.5) * Math.pow(dIn, 0.75)
      : 2850 * G * G * dIn;
  return wLbPerIn * LB_PER_IN_TO_N_PER_MM;
}

/** Reads the screw type and its minimum penetration multiple, or reports why. */
function screwTypeInfo(
  state: Readonly<CalcState>,
): { type: string; minPenetration: number } | MissingValue {
  const type = state['screwType'];
  if (typeof type !== 'string') {
    return missing(['screwType']);
  }
  const screwType = findScrewType(type);
  if (screwType === undefined || screwType.minPenetration === null) {
    return missing(['screwType']);
  }
  return { type, minPenetration: screwType.minPenetration };
}

/** Computes the lateral result from the calculator state. */
function lateralFromState(
  state: Readonly<CalcState>,
): LateralResult | MissingValue {
  const typeInfo = screwTypeInfo(state);
  if (isMissing(typeInfo)) {
    return typeInfo;
  }
  const G = valueOf(state, 'specificGravity');
  if (G === null) return missing(['specificGravity']);
  const d = valueOf(state, 'diameter');
  if (d === null) return missing(['diameter']);
  const ts = valueOf(state, 'sideThickness');
  if (ts === null) return missing(['sideThickness']);
  const tm = valueOf(state, 'mainPenetration');
  if (tm === null) return missing(['mainPenetration']);
  const angle = valueOf(state, 'grainAngle');
  if (angle === null) return missing(['grainAngle']);

  return lateralCapacity(
    G,
    d,
    ts,
    tm,
    angle,
    fybPsi(typeInfo.type, d),
    typeInfo.minPenetration,
  );
}

export const woodScrewLoad: CalculatorDefinition = {
  id: 'wood-screw-load',
  title: 'Wood Screw Load',
  description:
    'NEW/ALPHA: Withdrawal (pull-out) and single shear (lateral) design values for wood ' +
    'screws using the NDS yield limit equations. Pick a table screw or enter a ' +
    'custom diameter and screw type, choose a wood species, and set the ' +
    'connection geometry. Both members are assumed to be the same species.',
  variables: [
    { name: 'screwHeading', label: 'Screw', kind: 'heading' },
    {
      name: 'screw',
      label: 'Wood Screw',
      table: 'wood-screws',
      description:
        'Pick a table screw to fill its diameter and type, or clear it to ' +
        'enter a custom diameter.',
    },
    {
      name: 'screwType',
      label: 'Screw Type',
      table: 'screw-types',
      tableSelect: 'screw',
      tableField: 'type',
      description:
        'Follows the selected screw. Choose it by hand to design a custom ' +
        'screw; this clears the table screw.',
    },
    {
      name: 'customDiameter',
      label: 'Custom Diameter',
      unit: 'mm',
      defaultDisplayUnit: 'mm',
      description:
        'Screw diameter used when no table screw is selected. Ignored while ' +
        'a table screw is chosen.',
    },
    {
      name: 'diameter',
      label: 'Screw Diameter (D)',
      unit: 'mm',
      defaultDisplayUnit: 'mm',
      editable: false,
      description:
        'Shaft diameter of the selected screw, or the custom diameter.',
      computable: (state): number | MissingValue => {
        const screwId = state['screw'];
        if (typeof screwId === 'string') {
          const screw = findWoodScrew(screwId);
          if (screw !== undefined && screw.shaftDiameter !== null) {
            return screw.shaftDiameter;
          }
          return missing(['screw']);
        }
        const custom = valueOf(state, 'customDiameter');
        if (custom !== null) {
          return custom;
        }
        return missing(['screw', 'customDiameter']);
      },
    },

    { name: 'connectionHeading', label: 'Connection', kind: 'heading' },
    {
      name: 'sideThickness',
      label: 'Side Member Thickness (ts)',
      unit: 'mm',
      defaultDisplayUnit: 'mm',
      default: 19,
      description: 'Thickness of the side member the screw passes through.',
    },
    {
      name: 'mainPenetration',
      label: 'Penetration into Main Member (p)',
      unit: 'mm',
      defaultDisplayUnit: 'mm',
      default: 25,
      description:
        'Thread penetration into the main member. For shear this is the ' +
        'bearing length lm. For lag screws exclude the tapered tip; for ' +
        'standard wood screws include it.',
    },
    {
      name: 'grainAngle',
      label: 'Load-to-Grain Angle (θ)',
      unit: 'deg',
      defaultDisplayUnit: 'deg',
      default: 90,
      description:
        'Angle between the load and the main member grain. 0° is parallel ' +
        'to grain, 90° is perpendicular.',
    },

    { name: 'woodHeading', label: 'Wood', kind: 'heading' },
    {
      name: 'wood',
      label: 'Wood Species',
      table: 'structural-materials',
      filter: 'specificGravity',
      description: 'Wood species that supplies the specific gravity (G).',
    },
    {
      name: 'specificGravity',
      label: 'Specific Gravity (G)',
      unit: '1',
      editable: false,
      tableSelect: 'wood',
      tableField: 'specificGravity',
      description: 'Specific gravity of the selected species.',
    },

    { name: 'resultsHeading', label: 'Results', kind: 'heading' },
    {
      name: 'fyb',
      label: 'Bending Yield Strength (Fyb)',
      unit: 'MPa',
      editable: false,
      description:
        'Default fastener bending yield strength from NDS Table I1, chosen ' +
        'by screw type and diameter.',
      computable: (state): number | MissingValue => {
        const type = state['screwType'];
        if (typeof type !== 'string') {
          return missing(['screwType']);
        }
        const d = valueOf(state, 'diameter');
        if (d === null) {
          return missing(['diameter']);
        }
        return fybPsi(type, d) * PSI_TO_MPA;
      },
    },
    {
      name: 'dowelBearing',
      label: 'Dowel Bearing Strength (Fe)',
      unit: 'MPa',
      editable: false,
      description:
        'Dowel bearing strength at the load-to-grain angle, interpolated ' +
        'with the Hankinson formula.',
      computable: (state): number | MissingValue => {
        const G = valueOf(state, 'specificGravity');
        if (G === null) {
          return missing(['specificGravity']);
        }
        const angle = valueOf(state, 'grainAngle');
        if (angle === null) {
          return missing(['grainAngle']);
        }
        return dowelBearingPsi(G, angle) * PSI_TO_MPA;
      },
    },
    {
      name: 'minimumPenetration',
      label: 'Minimum Penetration',
      unit: 'mm',
      editable: false,
      description:
        'Minimum penetration for lateral capacity: 4D for lag screws, 6D for ' +
        'standard wood screws. Below this the shear capacity is zero.',
      computable: (state): number | MissingValue => {
        const typeInfo = screwTypeInfo(state);
        if (isMissing(typeInfo)) {
          return typeInfo;
        }
        const d = valueOf(state, 'diameter');
        if (d === null) {
          return missing(['diameter']);
        }
        return typeInfo.minPenetration * d;
      },
    },
    {
      name: 'withdrawalPerInch',
      label: 'Withdrawal per 25.4 mm',
      unit: 'N',
      editable: false,
      description:
        'Withdrawal design value per 25.4 mm (inch) of thread penetration.',
      computable: (state): number | MissingValue => {
        const type = state['screwType'];
        if (typeof type !== 'string') {
          return missing(['screwType']);
        }
        const G = valueOf(state, 'specificGravity');
        if (G === null) {
          return missing(['specificGravity']);
        }
        const d = valueOf(state, 'diameter');
        if (d === null) {
          return missing(['diameter']);
        }
        return withdrawalPerMm(type, G, d) * MM_PER_IN;
      },
    },
    {
      name: 'withdrawalTotal',
      label: 'Total Withdrawal (Pull)',
      unit: 'N',
      editable: false,
      description:
        'Withdrawal capacity over the full penetration length. No Cd ' +
        'reduction applies to withdrawal.',
      computable: (state): number | MissingValue => {
        const perInch = valueOf(state, 'withdrawalPerInch');
        if (perInch === null) {
          return missing(['withdrawalPerInch']);
        }
        const length = valueOf(state, 'mainPenetration');
        if (length === null) {
          return missing(['mainPenetration']);
        }
        return (perInch / MM_PER_IN) * length;
      },
    },
    {
      name: 'shearCapacity',
      label: 'Lateral (Shear) Capacity',
      unit: 'N',
      editable: false,
      description:
        'Single shear design value from the governing NDS yield mode. Zero ' +
        'below the minimum penetration.',
      computable: (state): number | MissingValue => {
        const result = lateralFromState(state);
        return isMissing(result) ? result : result.capacity;
      },
    },
    {
      name: 'governingMode',
      label: 'Governing Yield Mode',
      editable: false,
      description: 'Yield mode that controls the lateral capacity.',
      computable: (state): string | MissingValue => {
        const result = lateralFromState(state);
        return isMissing(result) ? result : result.governingMode;
      },
    },
  ],
  testCases: [
    // #8 standard wood screw in Douglas Fir-Larch, loaded perpendicular to
    // grain.
    {
      screwHeading: null,
      connectionHeading: null,
      woodHeading: null,
      resultsHeading: null,
      screw: 'ws-8',
      screwType: 'standard',
      diameter: 3.5,
      customDiameter: null,
      wood: 'douglas-fir',
      specificGravity: 0.5,
      sideThickness: 19,
      mainPenetration: 25,
      grainAngle: 90,
      fyb: 689.4757293168361,
      dowelBearing: 5.0614966117600035,
      minimumPenetration: 21,
      withdrawalPerInch: 436.72254539590045,
      withdrawalTotal: 429.845024995965,
      shearCapacity: 236.90020555746216,
      governingMode: 'IIIs',
    },
    // 3/8" lag screw in Southern Pine, loaded parallel to grain.
    {
      screwHeading: null,
      connectionHeading: null,
      woodHeading: null,
      resultsHeading: null,
      screw: 'lag-3-8',
      screwType: 'lag',
      diameter: 9.53,
      customDiameter: null,
      wood: 'southern-pine',
      specificGravity: 0.55,
      sideThickness: 38,
      mainPenetration: 50,
      grainAngle: 0,
      fyb: 310.2640781925762,
      dowelBearing: 25.7042155369681,
      minimumPenetration: 38.12,
      withdrawalPerInch: 1565.6595936347942,
      withdrawalTotal: 3082.0070740842407,
      shearCapacity: 1308.1577229588272,
      governingMode: 'IIIs',
    },
  ],
};
