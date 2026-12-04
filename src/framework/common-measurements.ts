import { TableDefinitionError } from './errors.js';
import { numericCell, textCell } from './tables.js';
import type { TableDefinition, TableRow } from './types.js';
import { convertUnit, measureOf } from './units.js';
import type { MeasureName, UnitSymbol } from './units.js';

/** A familiar object or quantity used as a scale comparison. */
export interface CommonMeasurement {
  readonly name: string;
  /** Value converted into the unit that was asked for. */
  readonly value: number;
  readonly unit: UnitSymbol;
}

/** One match returned by `getCloseMeasurements`, nearest first. */
export interface CommonMeasurementMatch extends CommonMeasurement {
  /** Absolute difference divided by the queried value. */
  readonly relativeDifference: number;
}

export interface CommonMeasurementOptions {
  /** Largest relative difference accepted. Defaults to 80%. */
  readonly tolerance?: number;
  /** Maximum number of matches returned. Defaults to 3. */
  readonly limit?: number;
}

/** Default match window: within 80% of the value entered. */
export const DEFAULT_COMMON_MEASUREMENT_TOLERANCE = 0.8;
export const DEFAULT_COMMON_MEASUREMENT_LIMIT = 3;

type MeasurementEntry = readonly [id: string, name: string, value: number];

/**
 * Builds one comparison table. The value column always uses the SI base unit
 * for the measurement kind, so rows hold raw SI values and conversions happen
 * in the API rather than in the data.
 */
function measurementTable(
  id: string,
  title: string,
  description: string,
  unit: UnitSymbol,
  entries: readonly MeasurementEntry[],
): TableDefinition {
  return {
    id,
    title,
    description,
    keyColumn: 'id',
    labelColumn: 'name',
    columns: [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name' },
      { key: 'value', label: 'Value', unit },
    ],
    rows: entries.map<TableRow>(([key, name, value]) => ({
      id: key,
      name,
      value,
    })),
  };
}

/**
 * Everyday reference quantities, grouped by measurement kind. All values are
 * stored in the SI base unit of their column. Entries favour objects that are
 * widely recognised and unambiguous across regions.
 */
export const COMMON_MEASUREMENT_TABLES: readonly TableDefinition[] = [
  measurementTable(
    'common-length',
    'Familiar lengths',
    'Everyday lengths from a human hair to the observable universe.',
    'm',
    [
      ['hair-thickness', 'Thickness of a human hair', 0.0001],
      ['raindrop-diameter', 'Diameter of a raindrop', 0.002],
      ['grain-of-rice', 'Length of a grain of rice', 0.006],
      ['paperclip', 'Length of a paperclip', 0.033],
      ['credit-card', 'Long side of a credit card', 0.0856],
      ['smartphone', 'Length of a smartphone', 0.15],
      ['pencil', 'Length of a pencil', 0.19],
      ['a4-paper-long-side', 'Long side of an A4 sheet', 0.297],
      ['adult-height', 'Height of an adult human', 1.7],
      ['door-height', 'Height of a door', 2.03],
      ['midsize-sedan-length', 'Length of a midsize sedan', 4.8],
      ['city-bus', 'Length of a city bus', 12],
      ['tennis-court', 'Length of a tennis court', 23.77],
      ['blue-whale', 'Length of a blue whale', 24],
      ['olympic-pool', 'Length of an Olympic pool', 50],
      ['eiffel-tower', 'Height of the Eiffel Tower', 330],
      ['mount-everest', 'Height of Mount Everest', 8849],
      ['earth-diameter', 'Diameter of the Earth', 1.2742e7],
      ['moon-distance', 'Distance from the Earth to the Moon', 3.844e8],
      ['sun-distance', 'Distance from the Earth to the Sun', 1.496e11],
      ['light-year', 'Distance light travels in one year', 9.4607e15],
      [
        'milky-way-diameter',
        'Diameter of the Milky Way',
        9.5e20,
      ],
      [
        'observable-universe-diameter',
        'Diameter of the observable universe',
        8.8e26,
      ],
    ],
  ),
  measurementTable(
    'common-mass',
    'Familiar masses',
    'Everyday masses from a raindrop to the observable universe.',
    'kg',
    [
      ['large-sand-mass', 'Mass of a large grain of sand', 0.000011],
      ['raindrop-mass', 'Mass of a raindrop', 0.00005],
      ['grain-of-rice-mass', 'Mass of a grain of rice', 0.00003],
      ['paperclip-mass', 'Mass of a paperclip', 0.001],
      ['a4-paper-mass', 'Mass of an A4 sheet of paper', 0.005],
      ['aa-battery', 'Mass of an AA battery', 0.023],
      ['apple', 'Mass of an apple', 0.18],
      ['smartphone-mass', 'Mass of a smartphone', 0.2],
      ['liter-of-water', 'Mass of one liter of water', 1],
      ['gallon-of-water', 'Mass of one gallon of water', 3.79],
      ['adult-mass', 'Mass of an adult human', 70],
      ['midsize-sedan', 'Mass of a midsize sedan', 1500],
      ['elephant', 'Mass of an elephant', 5000],
      ['blue-whale-mass', 'Mass of a blue whale', 150000],
      ['milky-way-mass', 'Mass of the Milky Way', 3e42],
      [
        'observable-universe-mass',
        'Mass of the observable universe',
        1.5e53,
      ],
    ],
  ),
  measurementTable(
    'common-area',
    'Familiar areas',
    'Everyday areas from a credit card to a tennis court.',
    'm^2',
    [
      ['credit-card-area', 'Area of a credit card', 0.0046],
      ['smartphone-screen', 'Area of a smartphone screen', 0.009],
      ['a4-paper-area', 'Area of an A4 sheet of paper', 0.0624],
      ['dinner-plate', 'Area of a dinner plate', 0.05],
      ['parking-space', 'Area of a parking space', 12.5],
      ['tennis-court-area', 'Area of a tennis court', 260.87],
      ['basketball-court', 'Area of a basketball court', 420],
      ['olympic-pool-area', 'Area of an Olympic swimming pool', 1250],
    ],
  ),
  measurementTable(
    'common-volume',
    'Familiar volumes',
    'Everyday volumes from a raindrop to an Olympic pool.',
    'm^3',
    [
      ['raindrop-volume', 'Volume of a raindrop', 5e-8],
      ['can-of-soda', 'Volume of a can of soda', 0.000355],
      ['bottle-of-water', 'Volume of a bottle of water', 0.0005],
      ['gallon-of-water-volume', 'Volume of one gallon of water', 0.003785],
      ['bathtub', 'Volume of a bathtub', 0.15],
      ['olympic-pool-volume', 'Volume of an Olympic pool', 2500],
    ],
  ),
  measurementTable(
    'common-time',
    'Familiar times',
    'Everyday durations from a blink to a year.',
    's',
    [
      ['blink', 'Duration of a blink', 0.1],
      ['heartbeat', 'Duration of a heartbeat', 1],
      ['minute', 'One minute', 60],
      ['hour', 'One hour', 3600],
      ['day', 'One day', 86400],
      ['week', 'One week', 604800],
      ['year', 'One year', 31557600],
    ],
  ),
  measurementTable(
    'common-energy',
    'Familiar energies',
    'Everyday energies from an apple falling to a car in motion.',
    'J',
    [
      ['apple-falling', 'Energy of an apple falling one meter', 1],
      ['food-calorie', 'Energy in one food calorie', 4184],
      ['aa-battery-energy', 'Energy stored in an AA battery', 15000],
      ['car-at-speed', 'Kinetic energy of a car at highway speed', 145000],
      ['lightning-bolt', 'Energy in a lightning bolt', 1e9],
    ],
  ),
  measurementTable(
    'common-power',
    'Familiar powers',
    'Everyday power levels from an LED to a car engine.',
    'W',
    [
      ['led-bulb', 'Power of an LED bulb', 10],
      ['laptop-power', 'Power of a laptop', 50],
      ['human-power', 'Power output of a resting human', 100],
      ['solar-panel', 'Power of a solar panel', 300],
      ['microwave', 'Power of a microwave oven', 1000],
      ['hairdryer', 'Power of a hairdryer', 1500],
      ['kettle', 'Power of an electric kettle', 2000],
      ['car-engine', 'Power of a car engine', 100000],
    ],
  ),
  measurementTable(
    'common-force',
    'Familiar forces',
    'Everyday forces from an apple to a car.',
    'N',
    [
      ['apple-force', 'Weight of an apple', 1],
      ['human-force', 'Weight of an adult human', 700],
      ['car-force', 'Weight of a midsize sedan', 15000],
    ],
  ),
  measurementTable(
    'common-pressure',
    'Familiar pressures',
    'Everyday pressures from the atmosphere to a bicycle tire.',
    'Pa',
    [
      ['atmospheric-pressure', 'Atmospheric pressure at sea level', 101325],
      ['car-tire', 'Pressure in a car tire', 220000],
      ['bicycle-tire', 'Pressure in a bicycle tire', 600000],
    ],
  ),
  measurementTable(
    'common-velocity',
    'Familiar speeds',
    'Everyday speeds from walking to the speed of light.',
    'm/s',
    [
      ['walking-speed', 'Walking speed', 1.4],
      ['running-speed', 'Running speed', 5],
      ['highway-speed', 'Highway driving speed', 30],
      ['sound-in-air', 'Speed of sound in air', 343],
      ['passenger-jet', 'Cruising speed of a passenger jet', 250],
      ['bullet-speed', 'Speed of a rifle bullet', 900],
      ['earth-orbital-speed', 'Orbital speed of the Earth', 29800],
      ['light-speed', 'Speed of light in vacuum', 299792458],
    ],
  ),
  measurementTable(
    'common-frequency',
    'Familiar frequencies',
    'Everyday frequencies from hearing to wireless signals.',
    'Hz',
    [
      ['hearing-low', 'Lowest audible frequency', 20],
      ['middle-c', 'Frequency of middle C', 261.63],
      ['hearing-high', 'Highest audible frequency', 20000],
      ['microwave-oven', 'Frequency used by a microwave oven', 2.45e9],
      ['wifi', 'Frequency of Wi-Fi', 2.4e9],
    ],
  ),
  measurementTable(
    'common-data',
    'Familiar data sizes',
    'Everyday data sizes from a text character to a smartphone.',
    'bit',
    [
      ['text-character', 'Data in one text character', 8],
      ['typical-email', 'Data in a typical email', 400000],
      ['typical-photo', 'Data in a typical photo', 160000000],
      ['cd', 'Data on a CD', 5.6e9],
      ['dvd', 'Data on a DVD', 3.76e10],
      ['bluray', 'Data on a Blu-ray disc', 2e11],
      ['smartphone-storage', 'Storage in a smartphone', 1.024e12],
    ],
  ),
  measurementTable(
    'common-current',
    'Familiar currents',
    'Everyday currents from an LED indicator to a car starter.',
    'A',
    [
      ['led-current', 'Current through a bright LED indicator', 0.015],
      ['phone-charger', 'Current from a phone charger', 2],
      ['car-starter', 'Current drawn by a car starter', 200],
    ],
  ),
  measurementTable(
    'common-acceleration',
    'Familiar accelerations',
    'Everyday accelerations from braking to a rocket launch.',
    'm/s^2',
    [
      ['braking', 'Acceleration of a car braking', 8],
      ['standard-gravity', 'Standard acceleration due to gravity', 9.80665],
      ['rocket-launch', 'Acceleration of a rocket launch', 30],
    ],
  ),
  measurementTable(
    'common-flow-rate',
    'Familiar flow rates',
    'Everyday flow rates from a faucet to Niagara Falls.',
    'm^3/s',
    [
      ['faucet', 'Flow rate of a faucet', 0.0002],
      ['garden-hose', 'Flow rate of a garden hose', 0.0005],
      ['shower', 'Flow rate of a shower', 0.0001],
      ['niagara-falls', 'Flow rate of Niagara Falls', 2400],
    ],
  ),
];

interface MeasurementIndex {
  readonly unit: UnitSymbol;
  readonly entries: readonly { readonly name: string; readonly value: number }[];
}

/**
 * Matches a measured value against the familiar reference quantities.
 * Tables store raw SI values; the API converts the query in and matches back
 * out into whichever display unit the caller uses.
 */
export class CommonMeasurements {
  private readonly byMeasure = new Map<MeasureName, MeasurementIndex>();

  constructor(tables: readonly TableDefinition[] = COMMON_MEASUREMENT_TABLES) {
    for (const table of tables) {
      const column = table.columns.find((entry) => entry.key === 'value');
      if (column === undefined || column.unit === undefined) {
        throw new TableDefinitionError(
          `Common measurement table "${table.id}" must have a "value" ` +
            'column with a unit.',
        );
      }

      let measure: MeasureName;
      try {
        measure = measureOf(column.unit as UnitSymbol);
      } catch {
        throw new TableDefinitionError(
          `Common measurement table "${table.id}" has an unknown unit ` +
            `"${column.unit}".`,
        );
      }
      if (this.byMeasure.has(measure)) {
        throw new TableDefinitionError(
          `Common measurements already have a table for "${measure}".`,
        );
      }

      const entries: { name: string; value: number }[] = [];
      for (const row of table.rows) {
        const name = textCell(row[table.labelColumn]);
        const value = numericCell(row['value']);
        if (name === null || value === null) {
          throw new TableDefinitionError(
            `Common measurement table "${table.id}" has a row without a ` +
              'name or finite value.',
          );
        }
        entries.push({ name, value });
      }
      this.byMeasure.set(measure, {
        unit: column.unit as UnitSymbol,
        entries,
      });
    }
  }

  /**
   * Returns the nearest familiar quantities to `value`, expressed in `unit`.
   * Only entries within `tolerance` relative difference are included, nearest
   * first. Non-finite values and units with no comparison table yield none.
   */
  getCloseMeasurements(
    unit: UnitSymbol,
    value: number,
    options: CommonMeasurementOptions = {},
  ): readonly CommonMeasurementMatch[] {
    if (!Number.isFinite(value)) {
      return [];
    }
    const tolerance =
      options.tolerance ?? DEFAULT_COMMON_MEASUREMENT_TOLERANCE;
    const limit = options.limit ?? DEFAULT_COMMON_MEASUREMENT_LIMIT;
    if (tolerance < 0 || limit <= 0) {
      return [];
    }

    let measure: MeasureName;
    try {
      measure = measureOf(unit);
    } catch {
      return [];
    }
    const index = this.byMeasure.get(measure);
    if (index === undefined) {
      return [];
    }

    let baseValue: number;
    try {
      baseValue = convertUnit(value, unit, index.unit);
    } catch {
      return [];
    }

    const denominator = Math.abs(baseValue);
    const matches: {
      readonly name: string;
      readonly value: number;
      readonly relativeDifference: number;
    }[] = [];
    for (const entry of index.entries) {
      const relativeDifference =
        denominator === 0
          ? entry.value === 0
            ? 0
            : Number.POSITIVE_INFINITY
          : Math.abs(entry.value - baseValue) / denominator;
      if (relativeDifference <= tolerance) {
        matches.push({
          name: entry.name,
          value: entry.value,
          relativeDifference,
        });
      }
    }

    matches.sort(
      (left, right) => left.relativeDifference - right.relativeDifference,
    );
    const results: CommonMeasurementMatch[] = [];
    for (const match of matches.slice(0, limit)) {
      try {
        results.push({
          name: match.name,
          value: convertUnit(match.value, index.unit, unit),
          unit,
          relativeDifference: match.relativeDifference,
        });
      } catch {
        // Skip a reference that cannot be shown in the requested unit.
      }
    }
    return results;
  }
}

/** Shared default instance built from the bundled reference tables. */
export const commonMeasurements = new CommonMeasurements();

/** Convenience wrapper around the shared `CommonMeasurements` instance. */
export function getCloseMeasurements(
  unit: UnitSymbol,
  value: number,
  options?: CommonMeasurementOptions,
): readonly CommonMeasurementMatch[] {
  return commonMeasurements.getCloseMeasurements(unit, value, options);
}
