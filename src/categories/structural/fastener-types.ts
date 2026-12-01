/**
 * Fastener types table for wood screw load calculator. Contains bending yield
 * strength values for different fastener materials.
 */

import { findRow, numericCell, textCell } from '../../framework/tables.js';
import type { TableDefinition, TableRow } from '../../framework/types.js';

export const fastenerTypesTable: TableDefinition = {
  id: 'fastener-types',
  title: 'Fastener Types',
  description:
    'Fastener material properties for NDS yield limit calculations.',
  keyColumn: 'id',
  labelColumn: 'label',
  columns: [
    { key: 'id', label: 'Type ID' },
    { key: 'label', label: 'Material' },
    {
      key: 'fyb',
      label: 'Fyb (Bending Yield)',
      unit: 'MPa',
      description: 'Fastener bending yield strength.',
    },
  ],
  rows: [
    {
      id: 'carbon-steel',
      label: 'Carbon Steel',
      fyb: 310,
    },
    {
      id: 'stainless-304',
      label: 'Stainless Steel 304',
      fyb: 240,
    },
    {
      id: 'stainless-316',
      label: 'Stainless Steel 316',
      fyb: 220,
    },
    {
      id: 'aluminum',
      label: 'Aluminum',
      fyb: 150,
    },
  ],
};

/** A fastener type row. */
export interface FastenerType {
  readonly id: string;
  readonly label: string;
  readonly fyb: number | null;
}

/** Reads a fastener type row. */
export function fastenerTypeFromRow(row: TableRow): FastenerType {
  return {
    id: textCell(row['id']) ?? '',
    label: textCell(row['label']) ?? '',
    fyb: numericCell(row['fyb']),
  };
}

/** Finds a fastener type by id, or returns undefined. */
export function findFastenerType(id: string): FastenerType | undefined {
  const row = findRow(fastenerTypesTable, id);
  return row === undefined ? undefined : fastenerTypeFromRow(row);
}