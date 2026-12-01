/**
 * Wood screws table with metric dimensions. Values are maximums across common
 * vendors (McMaster, GRK, Spax, etc.) for standard flat-head and round-head
 * wood screws.
 */

import { findRow, numericCell, textCell } from '../../framework/tables.js';
import type { TableDefinition, TableRow } from '../../framework/types.js';

/** Screw families, matched to the ids in the screw-types table. */
export type WoodScrewType = 'standard' | 'lag';

interface WoodScrewRowInput {
  readonly id: string;
  readonly label: string;
  readonly type: WoodScrewType;
  readonly size: string;
  readonly threadsPerInch: number;
  readonly maxHeadDiameter: number;
  readonly maxHeadHeight: number;
  readonly shaftDiameter: number;
  readonly clearanceHole: number;
  readonly pilotSoftwood: number;
  readonly pilotHardwood: number;
}

function row(input: WoodScrewRowInput): TableRow {
  return { ...input };
}

export const woodScrewsTable: TableDefinition = {
  id: 'wood-screws',
  title: 'Wood Screws',
  description:
    'Metric dimensions for common wood screw sizes. Values are maximums ' +
    'across major vendors. Shaft diameter is the unthreaded portion; use ' +
    'clearance hole for pilot in metal; pilot holes are for wood members.',
  keyColumn: 'id',
  labelColumn: 'label',
  columns: [
    { key: 'id', label: 'Screw ID' },
    { key: 'label', label: 'Size' },
    {
      key: 'type',
      label: 'Type',
      description: 'Screw family: standard wood screw or lag screw.',
    },
    { key: 'size', label: 'Size Designation' },
    { key: 'threadsPerInch', label: 'Threads per Inch', unit:"count" },
    {
      key: 'maxHeadDiameter',
      label: 'Max Head Diameter',
      unit: 'mm',
      description:
        'Maximum head diameter (major diameter for flat head measured ' +
        'across flats).',
    },
    {
      key: 'maxHeadHeight',
      label: 'Max Head Height',
      unit: 'mm',
      description: 'Total head height from underside to top.',
    },
    {
      key: 'shaftDiameter',
      label: 'Shaft Diameter',
      unit: 'mm',
      description:
        'Unthreaded shank diameter (between threads). Also the drill size ' +
        'for the screw body in the side member.',
    },
    {
      key: 'clearanceHole',
      label: 'Clearance Hole',
      unit: 'mm',
      description:
        'Clearance hole in metal (slightly larger than major diameter).',
    },
    {
      key: 'pilotSoftwood',
      label: 'Pilot Hole (Softwood)',
      unit: 'mm',
      description: 'Recommended pilot hole diameter for softwoods.',
    },
    {
      key: 'pilotHardwood',
      label: 'Pilot Hole (Hardwood)',
      unit: 'mm',
      description: 'Recommended pilot hole diameter for hardwoods.',
    },
  ],
  rows: [
    // #4 - small
    row({
      id: 'ws-4',
      label: '#4',
      type: 'standard',
      size: '#4',
      threadsPerInch: 20,
      maxHeadDiameter: 8.0,
      maxHeadHeight: 2.3,
      shaftDiameter: 2.3,
      clearanceHole: 3.2,
      pilotSoftwood: 2.0,
      pilotHardwood: 1.5,
    }),
    // #5
    row({
      id: 'ws-5',
      label: '#5',
      type: 'standard',
      size: '#5',
      threadsPerInch: 18,
      maxHeadDiameter: 9.5,
      maxHeadHeight: 2.7,
      shaftDiameter: 2.6,
      clearanceHole: 3.7,
      pilotSoftwood: 2.3,
      pilotHardwood: 1.8,
    }),
    // #6 - very common
    row({
      id: 'ws-6',
      label: '#6',
      type: 'standard',
      size: '#6',
      threadsPerInch: 16,
      maxHeadDiameter: 10.3,
      maxHeadHeight: 2.8,
      shaftDiameter: 3.0,
      clearanceHole: 4.0,
      pilotSoftwood: 2.5,
      pilotHardwood: 2.0,
    }),
    // #7
    row({
      id: 'ws-7',
      label: '#7',
      type: 'standard',
      size: '#7',
      threadsPerInch: 15,
      maxHeadDiameter: 11.1,
      maxHeadHeight: 3.1,
      shaftDiameter: 3.3,
      clearanceHole: 4.4,
      pilotSoftwood: 2.8,
      pilotHardwood: 2.3,
    }),
    // #8 - most common
    row({
      id: 'ws-8',
      label: '#8',
      type: 'standard',
      size: '#8',
      threadsPerInch: 15,
      maxHeadDiameter: 11.9,
      maxHeadHeight: 3.4,
      shaftDiameter: 3.5,
      clearanceHole: 4.6,
      pilotSoftwood: 3.0,
      pilotHardwood: 2.4,
    }),
    // #9
    row({
      id: 'ws-9',
      label: '#9',
      type: 'standard',
      size: '#9',
      threadsPerInch: 14,
      maxHeadDiameter: 12.7,
      maxHeadHeight: 3.5,
      shaftDiameter: 3.8,
      clearanceHole: 5.0,
      pilotSoftwood: 3.3,
      pilotHardwood: 2.6,
    }),
    // #10
    row({
      id: 'ws-10',
      label: '#10',
      type: 'standard',
      size: '#10',
      threadsPerInch: 13,
      maxHeadDiameter: 14.2,
      maxHeadHeight: 3.8,
      shaftDiameter: 4.2,
      clearanceHole: 5.5,
      pilotSoftwood: 3.6,
      pilotHardwood: 2.8,
    }),
    // #12
    row({
      id: 'ws-12',
      label: '#12',
      type: 'standard',
      size: '#12',
      threadsPerInch: 11,
      maxHeadDiameter: 16.8,
      maxHeadHeight: 4.3,
      shaftDiameter: 4.9,
      clearanceHole: 6.5,
      pilotSoftwood: 4.2,
      pilotHardwood: 3.3,
    }),
    // #14
    row({
      id: 'ws-14',
      label: '#14',
      type: 'standard',
      size: '#14',
      threadsPerInch: 10,
      maxHeadDiameter: 19.1,
      maxHeadHeight: 4.8,
      shaftDiameter: 5.5,
      clearanceHole: 7.5,
      pilotSoftwood: 4.8,
      pilotHardwood: 3.8,
    }),
    // Lag screws. Dimensions are typical values (imperial nominal sizes
    // converted to metric); lag screws are sold by nominal diameter, not
    // gauge, and vendor heads vary more than for standard wood screws.
    row({
      id: 'lag-1-4',
      label: '1/4"',
      type: 'lag',
      size: '1/4"',
      threadsPerInch: 10,
      maxHeadDiameter: 11.9,
      maxHeadHeight: 4.0,
      shaftDiameter: 6.35,
      clearanceHole: 7.1,
      pilotSoftwood: 4.0,
      pilotHardwood: 5.2,
    }),
    row({
      id: 'lag-5-16',
      label: '5/16"',
      type: 'lag',
      size: '5/16"',
      threadsPerInch: 9,
      maxHeadDiameter: 15.1,
      maxHeadHeight: 4.8,
      shaftDiameter: 7.94,
      clearanceHole: 8.7,
      pilotSoftwood: 5.2,
      pilotHardwood: 6.4,
    }),
    row({
      id: 'lag-3-8',
      label: '3/8"',
      type: 'lag',
      size: '3/8"',
      threadsPerInch: 9,
      maxHeadDiameter: 17.5,
      maxHeadHeight: 5.6,
      shaftDiameter: 9.53,
      clearanceHole: 10.3,
      pilotSoftwood: 6.4,
      pilotHardwood: 7.9,
    }),
    row({
      id: 'lag-1-2',
      label: '1/2"',
      type: 'lag',
      size: '1/2"',
      threadsPerInch: 8,
      maxHeadDiameter: 22.2,
      maxHeadHeight: 7.1,
      shaftDiameter: 12.7,
      clearanceHole: 13.5,
      pilotSoftwood: 7.9,
      pilotHardwood: 10.3,
    }),
  ],
};

/** A wood screw row. */
export interface WoodScrew {
  readonly id: string;
  readonly label: string;
  readonly type: WoodScrewType;
  readonly size: string;
  readonly threadsPerInch: number;
  readonly maxHeadDiameter: number | null;
  readonly maxHeadHeight: number | null;
  readonly shaftDiameter: number | null;
  readonly clearanceHole: number | null;
  readonly pilotSoftwood: number | null;
  readonly pilotHardwood: number | null;
}

/** Reads a wood screw row. */
export function woodScrewFromRow(row: TableRow): WoodScrew {
  return {
    id: textCell(row['id']) ?? '',
    label: textCell(row['label']) ?? '',
    type: (textCell(row['type']) as WoodScrewType) ?? 'standard',
    size: textCell(row['size']) ?? '',
    threadsPerInch: numericCell(row['threadsPerInch']) ?? 0,
    maxHeadDiameter: numericCell(row['maxHeadDiameter']),
    maxHeadHeight: numericCell(row['maxHeadHeight']),
    shaftDiameter: numericCell(row['shaftDiameter']),
    clearanceHole: numericCell(row['clearanceHole']),
    pilotSoftwood: numericCell(row['pilotSoftwood']),
    pilotHardwood: numericCell(row['pilotHardwood']),
  };
}

/** Finds a wood screw by id, or returns undefined. */
export function findWoodScrew(id: string): WoodScrew | undefined {
  const row = findRow(woodScrewsTable, id);
  return row === undefined ? undefined : woodScrewFromRow(row);
}