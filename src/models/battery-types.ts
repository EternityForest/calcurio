/**
 * Cell voltage against state of charge for common battery chemistries, and a
 * model that relates state of charge, cell voltage, and pack voltage. Each
 * chemistry supplies its own measured voltage curve as an arbitrary list of
 * state-of-charge and voltage points. The table samples that curve against
 * temperature, and the model interpolates it forwards to a cell voltage and
 * inverts it by binary search back to a state of charge.
 *
 * The reference curves are measured discharge voltages at 25 °C. Where only
 * loaded data is available it is quoted as measured, not as an open-circuit
 * voltage. The temperature coefficient shifts them a few millivolts per
 * degree, rising with temperature for lead-acid and falling for the rest.
 */

import {
  interpolateLookup,
  invertLookup,
  lookupCellOf,
} from '../framework/interpolate.js';
import type { LookupCell } from '../framework/interpolate.js';
import { findRow, numericCell, textCell } from '../framework/tables.js';
import type { TableDefinition, TableRow } from '../framework/types.js';

/** Temperature sample points, in degrees Celsius. */
const TEMPERATURE_POINTS = [-10, 25, 45] as const;
/** Temperature the reference curves are quoted at, in degrees Celsius. */
export const REFERENCE_TEMPERATURE = 25;
/** Decimals kept when writing a sampled voltage into a cell. */
const VOLTAGE_DECIMALS = 4;

/**
 * One point on a chemistry's voltage curve: state of charge in percent and
 * the cell voltage at that charge in volts. Curves may hold any number of
 * points, in ascending state-of-charge order.
 */
type VoltagePoint = readonly [soc: number, volts: number];

/** One chemistry's reference curve and its temperature dependence. */
interface ChemistrySpec {
  readonly id: string;
  readonly label: string;
  /** Nominal cell voltage, for reference. */
  readonly nominal: number;
  /** Measured cell voltage against state of charge, at 25 °C. */
  readonly curve: readonly VoltagePoint[];
  /** Volts per degree Celsius away from 25 °C. */
  readonly temperatureCoefficient: number;
}

/** Measured cell voltages of the common chemistries. */
const CHEMISTRIES: readonly ChemistrySpec[] = [
  {
    id: 'li-ion-lco',
    label: 'Lithium cobalt oxide (LCO)',
    nominal: 3.6,
    curve: [
      [0, 3.0],
      [25, 3.65],
      [50, 3.8],
      [75, 3.95],
      [100, 4.2],
    ],
    temperatureCoefficient: -0.0002,
  },
  {
    id: 'li-ion-lmo',
    label: 'Lithium manganese oxide (LMO)',
    nominal: 3.7,
    curve: [
      [0, 3.0],
      [25, 3.7],
      [50, 3.85],
      [75, 4.0],
      [100, 4.2],
    ],
    temperatureCoefficient: -0.0002,
  },
  {
    id: 'li-ion-nmc',
    label: 'Lithium nickel manganese cobalt (NMC)',
    nominal: 3.6,
    curve: [
      [0, 3.0],
      [25, 3.55],
      [50, 3.7],
      [75, 3.95],
      [100, 4.2],
    ],
    temperatureCoefficient: -0.0002,
  },
  {
    id: 'li-ion-nca',
    label: 'Lithium nickel cobalt aluminium (NCA)',
    nominal: 3.6,
    curve: [
      [0, 3.0],
      [25, 3.5],
      [50, 3.65],
      [75, 3.9],
      [100, 4.2],
    ],
    temperatureCoefficient: -0.0002,
  },
  {
    id: 'lifepo4',
    label: 'Lithium iron phosphate (LiFePO₄)',
    nominal: 3.2,
    // Measured loaded discharge curve, over the full depth of discharge.
    // The long flat plateau makes voltage a weak state-of-charge indicator.
    curve: [
      [0, 2.5],
      [5, 2.68],
      [10, 2.79],
      [15, 2.84],
      [20, 2.86],
      [30, 2.88],
      [40, 2.895],
      [50, 2.905],
      [60, 2.915],
      [70, 2.92],
      [80, 2.928],
      [90, 2.93],
      [95, 2.933],
      [98, 2.95],
      [100, 3.01],
    ],
    temperatureCoefficient: -0.0002,
  },
  {
    id: 'lithium-titanate',
    label: 'Lithium titanate (LTO)',
    nominal: 2.4,
    curve: [
      [0, 1.5],
      [25, 2.2],
      [50, 2.35],
      [75, 2.45],
      [100, 2.8],
    ],
    temperatureCoefficient: -0.0002,
  },
  {
    id: 'sodium-nfpp',
    label: 'Sodium NFPP',
    nominal: 3.1,
    // Measured 0.1 C discharge curve, close to open-circuit voltage. The
    // source chart quotes 106 mAh/g, charged at 0.1 C to 4.00 V and held at
    // 4.00 V until the current falls to 0.02 C, then discharged at 0.1 C to
    // 2.00 V. The steep knee below 10 percent matters most: that is where a
    // loaded curve otherwise reads much higher than the cell really is.
    curve: [
      [0, 2.02],
      [1, 2.11],
      [2, 2.2],
      [3, 2.27],
      [4, 2.32],
      [5, 2.38],
      [6, 2.46],
      [7, 2.57],
      [8, 2.72],
      [9, 2.8],
      [10, 2.84],
      [12, 2.875],
      [15, 2.889],
      [20, 2.898],
      [25, 2.904],
      [30, 2.908],
      [35, 2.937],
      [40, 2.991],
      [45, 3.037],
      [50, 3.068],
      [55, 3.097],
      [60, 3.117],
      [65, 3.148],
      [70, 3.175],
      [75, 3.197],
      [80, 3.211],
      [85, 3.214],
      [90, 3.216],
      [93, 3.222],
      [95, 3.227],
      [96, 3.233],
      [97, 3.245],
      [98, 3.265],
      [99, 3.32],
      [100, 3.45],
    ],
    temperatureCoefficient: -0.0002,
  },
  {
    id: 'sodium-layered-oxide',
    label: 'Sodium layered oxide',
    nominal: 3.2,
    // Measured loaded discharge curve, over the full depth of discharge.
    curve: [
      [0, 1.8],
      [5, 2.05],
      [10, 2.24],
      [15, 2.36],
      [20, 2.45],
      [25, 2.53],
      [30, 2.55],
      [35, 2.6],
      [40, 2.68],
      [45, 2.79],
      [50, 2.9],
      [55, 2.99],
      [60, 3.07],
      [65, 3.15],
      [70, 3.23],
      [75, 3.29],
      [80, 3.35],
      [85, 3.41],
      [90, 3.48],
      [95, 3.58],
      [100, 3.72],
    ],
    temperatureCoefficient: -0.0002,
  },
  {
    id: 'nimh',
    label: 'Nickel metal hydride (NiMH)',
    nominal: 1.2,
    curve: [
      [0, 1.0],
      [25, 1.25],
      [50, 1.28],
      [75, 1.32],
      [100, 1.45],
    ],
    temperatureCoefficient: -0.0003,
  },
  {
    id: 'lithium-coin-3v',
    label: 'Lithium coin cell (3 V)',
    nominal: 3.0,
    curve: [
      [0, 2.0],
      [25, 2.9],
      [50, 3.0],
      [75, 3.1],
      [100, 3.3],
    ],
    temperatureCoefficient: -0.0002,
  },
  {
    id: 'lithium-1.5v',
    label: 'Lithium (1.5 V)',
    nominal: 1.5,
    curve: [
      [0, 0.9],
      [25, 1.5],
      [50, 1.6],
      [75, 1.7],
      [100, 1.8],
    ],
    temperatureCoefficient: -0.0003,
  },
  {
    id: 'alkaline',
    label: 'Alkaline',
    nominal: 1.5,
    curve: [
      [0, 0.9],
      [25, 1.25],
      [50, 1.35],
      [75, 1.45],
      [100, 1.6],
    ],
    temperatureCoefficient: -0.0003,
  },
  {
    id: 'flooded-lead-acid',
    label: 'Flooded lead-acid',
    nominal: 2.0,
    curve: [
      [0, 1.983],
      [25, 2.0],
      [50, 2.033],
      [75, 2.067],
      [100, 2.117],
    ],
    temperatureCoefficient: 0.0003,
  },
];

/** Rounds to a fixed number of decimals, dropping floating point noise. */
function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Builds a lookup cell for one chemistry: every measured point at every
 * temperature point, each the reference voltage shifted by the temperature
 * coefficient. Written as "voltage@soc,temperature" samples.
 */
function voltageCell(spec: ChemistrySpec): string {
  const samples: string[] = [];
  for (const [soc, reference] of spec.curve) {
    for (const temperature of TEMPERATURE_POINTS) {
      const volts =
        reference +
        spec.temperatureCoefficient * (temperature - REFERENCE_TEMPERATURE);
      samples.push(`${round(volts, VOLTAGE_DECIMALS)}@${soc},${temperature}`);
    }
  }
  return samples.join('; ');
}

export const batteryTypesTable: TableDefinition = {
  id: 'battery-types',
  title: 'Battery chemistries',
  description:
    'Measured discharge voltages of common battery chemistries, sampled ' +
    'against state of charge (percent) and temperature (°C). The voltage ' +
    'column is written as "voltage@charge,temperature" samples; the nominal ' +
    'voltage is the familiar label value.',
  keyColumn: 'id',
  labelColumn: 'label',
  columns: [
    { key: 'id', label: 'Chemistry ID' },
    { key: 'label', label: 'Chemistry' },
    {
      key: 'nominal',
      label: 'Nominal voltage',
      unit: 'V',
      description: 'Nominal cell voltage.',
    },
    {
      key: 'voltage',
      label: 'Cell voltage',
      unit: 'V@percent,degC',
      kind: 'lookup',
      standards: { degC: REFERENCE_TEMPERATURE },
      description:
        'Measured cell voltage sampled against state of charge and ' +
        'temperature, written as "voltage@charge,temperature" samples.',
    },
  ],
  rows: CHEMISTRIES.map((spec) => ({
    id: spec.id,
    label: spec.label,
    nominal: spec.nominal,
    voltage: voltageCell(spec),
  })),
};

/** One chemistry's voltage data, with its lookup column parsed. */
export interface BatteryType {
  readonly id: string;
  readonly label: string;
  readonly nominal: number | null;
  readonly voltage: LookupCell | null;
}

/** Converts one table row into a battery chemistry. */
export function batteryTypeFrom(row: TableRow): BatteryType {
  const id = textCell(row['id']);
  const label = textCell(row['label']);
  if (id === null || label === null) {
    throw new Error('Battery types table has an incomplete row.');
  }
  return {
    id,
    label,
    nominal: numericCell(row['nominal']),
    voltage: lookupCellOf(row['voltage']),
  };
}

/** Finds a chemistry by its table key, or null when unknown. */
export function findBatteryType(id: string): BatteryType | null {
  const row = findRow(batteryTypesTable, id);
  return row === undefined ? null : batteryTypeFrom(row);
}

/**
 * Cell voltage at a state of charge and temperature, or null when the
 * chemistry has no voltage data.
 */
export function cellVoltageAt(
  type: BatteryType,
  socPercent: number,
  temperature: number,
): number | null {
  if (type.voltage === null) {
    return null;
  }
  return interpolateLookup(
    type.voltage,
    [socPercent, temperature],
    [null, REFERENCE_TEMPERATURE],
  );
}

/**
 * State of charge that produces a cell voltage, by inverse search along the
 * state-of-charge axis with the temperature fixed. Returns null when the
 * chemistry has no voltage data. Targets outside the sampled range clamp to
 * the nearer end.
 */
export function stateOfChargeAt(
  type: BatteryType,
  cellVoltage: number,
  temperature: number,
  clamp = true,
): number | null {
  if (type.voltage === null) {
    return null;
  }
  return invertLookup(
    type.voltage,
    0,
    [null, temperature],
    [null, REFERENCE_TEMPERATURE],
    cellVoltage,
    40,
    clamp,
  );
}
