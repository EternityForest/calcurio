import { describe, expect, it } from 'vitest';
import {
  COMMON_MEASUREMENT_TABLES,
  CommonMeasurements,
  DEFAULT_COMMON_MEASUREMENT_LIMIT,
  getCloseMeasurements,
} from './common-measurements.js';
import { TableDefinitionError } from './errors.js';
import type { TableDefinition } from './types.js';

function tableFor(id: string): TableDefinition {
  const table = COMMON_MEASUREMENT_TABLES.find((entry) => entry.id === id);
  if (table === undefined) {
    throw new Error(`Missing table ${id}.`);
  }
  return table;
}

describe('CommonMeasurements', () => {
  it('stores bundled references in SI base units', () => {
    const mass = tableFor('common-mass');
    const gallon = mass.rows.find((row) => row['id'] === 'gallon-of-water');
    expect(gallon?.['value']).toBe(3.79);

    const length = tableFor('common-length');
    const paper = length.rows.find((row) => row['id'] === 'a4-paper-long-side');
    expect(paper?.['value']).toBe(0.297);
  });

  it('finds a familiar mass and converts it into the requested unit', () => {
    const matches = getCloseMeasurements('lb', 8);
    const gallon = matches.find(
      (match) => match.name === 'Mass of one gallon of water',
    );
    expect(gallon).toBeDefined();
    expect(gallon?.unit).toBe('lb');
    expect(gallon?.value).toBeCloseTo(8.3554, 3);
    expect(gallon?.relativeDifference).toBeLessThan(0.8);
  });

  it('returns the nearest matches first and respects the limit', () => {
    const table: TableDefinition = {
      id: 'test-mass',
      title: 'Test masses',
      keyColumn: 'id',
      labelColumn: 'name',
      columns: [
        { key: 'id', label: 'ID' },
        { key: 'name', label: 'Name' },
        { key: 'value', label: 'Value', unit: 'kg' },
      ],
      rows: [
        { id: 'exact', name: 'Exact', value: 2 },
        { id: 'close', name: 'Close', value: 2.05 },
        { id: 'farther', name: 'Farther', value: 2.1 },
        { id: 'farthest', name: 'Farthest', value: 2.2 },
      ],
    };
    const measurements = new CommonMeasurements([table]);
    const matches = measurements.getCloseMeasurements('kg', 2);
    expect(matches.map((match) => match.name)).toEqual([
      'Exact',
      'Close',
      'Farther',
    ]);
    expect(matches).toHaveLength(DEFAULT_COMMON_MEASUREMENT_LIMIT);
  });

  it('accepts a tighter tolerance', () => {
    const matches = getCloseMeasurements('s', 3_600, { tolerance: 0.01 });
    expect(matches.map((match) => match.name)).toEqual(['One hour']);
  });

  it('returns nothing for units without a reference table', () => {
    expect(getCloseMeasurements('V', 12)).toEqual([]);
  });

  it('returns nothing for missing or non-finite values', () => {
    expect(getCloseMeasurements('kg', 0)).toEqual([]);
    expect(getCloseMeasurements('kg', Number.NaN)).toEqual([]);
    expect(getCloseMeasurements('kg', Number.POSITIVE_INFINITY)).toEqual([]);
  });

  it('rejects tables without a numeric value column', () => {
    expect(
      () =>
        new CommonMeasurements([
          {
            id: 'broken',
            title: 'Broken',
            keyColumn: 'id',
            labelColumn: 'name',
            columns: [
              { key: 'id', label: 'ID' },
              { key: 'name', label: 'Name' },
            ],
            rows: [{ id: 'x', name: 'X' }],
          },
        ]),
    ).toThrow(TableDefinitionError);
  });

  it('rejects duplicate tables for the same measurement kind', () => {
    expect(
      () => new CommonMeasurements([tableFor('common-mass'), tableFor('common-mass')]),
    ).toThrow(TableDefinitionError);
  });
});
