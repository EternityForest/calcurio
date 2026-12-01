/**
 * Screw types table. Its ids match the `type` column of the wood-screws table
 * so a calculator can bind a screw selection to a screw-type selection. The
 * type drives the NDS penetration rules and the bending yield strength (Fyb)
 * lookup used by the wood screw load calculator.
 */

import { findRow, numericCell, textCell } from '../../framework/tables.js';
import type { TableDefinition, TableRow } from '../../framework/types.js';

export const screwTypesTable: TableDefinition = {
  id: 'screw-types',
  title: 'Screw Types',
  description:
    'Screw families with distinct NDS design rules. Standard wood screws ' +
    'require 6D minimum penetration into the main member; lag screws require ' +
    '4D.',
  keyColumn: 'id',
  labelColumn: 'label',
  columns: [
    { key: 'id', label: 'Type ID' },
    { key: 'label', label: 'Screw Type' },
    {
      key: 'minPenetration',
      label: 'Min Penetration',
      unit: '1',
      description:
        'Minimum penetration into the main member, in multiples of the ' +
        'screw diameter D (4D for lag screws, 6D for standard wood screws).',
    },
  ],
  rows: [
    { id: 'standard', label: 'Standard Wood Screw', minPenetration: 6 },
    { id: 'lag', label: 'Lag Screw', minPenetration: 4 },
  ],
};

/** A screw type row. */
export interface ScrewType {
  readonly id: string;
  readonly label: string;
  readonly minPenetration: number | null;
}

/** Reads a screw type row. */
export function screwTypeFromRow(row: TableRow): ScrewType {
  return {
    id: textCell(row['id']) ?? '',
    label: textCell(row['label']) ?? '',
    minPenetration: numericCell(row['minPenetration']),
  };
}

/** Finds a screw type by id, or returns undefined. */
export function findScrewType(id: string): ScrewType | undefined {
  const row = findRow(screwTypesTable, id);
  return row === undefined ? undefined : screwTypeFromRow(row);
}
