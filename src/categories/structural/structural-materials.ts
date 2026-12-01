/**
 * Structural materials table with properties for steel, aluminum, and common
 * wood species. Properties are used for structural calculations including
 * fastener capacity (NDS yield limit equations).
 */

import { findRow, numericCell, textCell } from '../../framework/tables.js';
import type { TableDefinition, TableRow } from '../../framework/types.js';

interface StructuralMaterialRowInput {
  readonly id: string;
  readonly label: string;
  readonly category: 'steel' | 'aluminum' | 'wood';
  readonly youngsModulus: number;
  readonly yieldStrength: number | null;
  readonly ultimateTensile: number | null;
  readonly ultimateCompressive: number | null;
  readonly specificGravity: number | null;
  readonly density: number;
}

function row(input: StructuralMaterialRowInput): TableRow {
  return { ...input };
}

export const structuralMaterialsTable: TableDefinition = {
  id: 'structural-materials',
  title: 'Structural Materials',
  description:
    'Mechanical properties of structural metals and wood species. Wood ' +
    'properties include specific gravity (G) for NDS fastener calculations. ' +
    'Steel and aluminum values are typical for common alloys.',
  keyColumn: 'id',
  labelColumn: 'label',
  columns: [
    { key: 'id', label: 'Material ID' },
    { key: 'label', label: 'Material' },
    { key: 'category', label: 'Category' },
    {
      key: 'youngsModulus',
      label: "Young's Modulus",
      unit: 'MPa',
      description: "Young's modulus (E) - modulus of elasticity.",
    },
    {
      key: 'yieldStrength',
      label: 'Yield Strength',
      unit: 'MPa',
      description:
        'Yield strength ( Fy). For wood, this is compression perpendicular ' +
        'to grain (Fc⊥).',
    },
    {
      key: 'ultimateTensile',
      label: 'Ultimate Tensile',
      unit: 'MPa',
      description: 'Ultimate tensile strength (Fu).',
    },
    {
      key: 'ultimateCompressive',
      label: 'Ultimate Compressive',
      unit: 'MPa',
      description: 'Ultimate compressive strength.',
    },
    {
      key: 'specificGravity',
      label: 'Specific Gravity',
      unit: '1',
      description:
        'Specific gravity (G) for wood, used in NDS yield limit equations. ' +
        'Omitted for metals.',
    },
    {
      key: 'density',
      label: 'Density',
      unit: 'kg/m^3',
      description: 'Density at approximately 20 °C.',
    },
  ],
  rows: [
    // Steel
    row({
      id: 'steel-astm-a36',
      label: 'Carbon Steel (A36)',
      category: 'steel',
      youngsModulus: 200000,
      yieldStrength: 250,
      ultimateTensile: 400,
      ultimateCompressive: 400,
      specificGravity: null,
      density: 7850,
    }),
    row({
      id: 'steel-astm-a572',
      label: 'High-Strength Steel (A572 Gr50)',
      category: 'steel',
      youngsModulus: 200000,
      yieldStrength: 345,
      ultimateTensile: 450,
      ultimateCompressive: 450,
      specificGravity: null,
      density: 7850,
    }),
    row({
      id: 'stainless-304',
      label: 'Stainless Steel 304',
      category: 'steel',
      youngsModulus: 193000,
      yieldStrength: 215,
      ultimateTensile: 505,
      ultimateCompressive: 505,
      specificGravity: null,
      density: 8000,
    }),
    row({
      id: 'stainless-316',
      label: 'Stainless Steel 316',
      category: 'steel',
      youngsModulus: 193000,
      yieldStrength: 205,
      ultimateTensile: 515,
      ultimateCompressive: 515,
      specificGravity: null,
      density: 8000,
    }),
    // Aluminum
    row({
      id: 'aluminum-6061-t6',
      label: 'Aluminum 6061-T6',
      category: 'aluminum',
      youngsModulus: 69000,
      yieldStrength: 276,
      ultimateTensile: 310,
      ultimateCompressive: 310,
      specificGravity: null,
      density: 2700,
    }),
    row({
      id: 'aluminum-7075-t6',
      label: 'Aluminum 7075-T6',
      category: 'aluminum',
      youngsModulus: 72000,
      yieldStrength: 503,
      ultimateTensile: 572,
      ultimateCompressive: 572,
      specificGravity: null,
      density: 2810,
    }),
    // Hardwoods
    row({
      id: 'oak-red',
      label: 'Red Oak',
      category: 'wood',
      youngsModulus: 12300,
      yieldStrength: 4.8,
      ultimateTensile: null,
      ultimateCompressive: 51,
      specificGravity: 0.63,
      density: 705,
    }),
    row({
      id: 'oak-white',
      label: 'White Oak',
      category: 'wood',
      youngsModulus: 12300,
      yieldStrength: 5.2,
      ultimateTensile: null,
      ultimateCompressive: 54,
      specificGravity: 0.68,
      density: 753,
    }),
    // Softwoods (major structural species)
    row({
      id: 'douglas-fir',
      label: 'Douglas Fir-Larch',
      category: 'wood',
      youngsModulus: 13800,
      yieldStrength: 5.4,
      ultimateTensile: null,
      ultimateCompressive: 62,
      specificGravity: 0.50,
      density: 540,
    }),
    row({
      id: 'southern-pine',
      label: 'Southern Pine',
      category: 'wood',
      youngsModulus: 13800,
      yieldStrength: 5.7,
      ultimateTensile: null,
      ultimateCompressive: 64,
      specificGravity: 0.55,
      density: 590,
    }),
    row({
      id: 'western-hemlock',
      label: 'Western Hemlock',
      category: 'wood',
      youngsModulus: 11700,
      yieldStrength: 4.3,
      ultimateTensile: null,
      ultimateCompressive: 55,
      specificGravity: 0.43,
      density: 500,
    }),
    row({
      id: 'eastern-spruce',
      label: 'Eastern Spruce',
      category: 'wood',
      youngsModulus: 11000,
      yieldStrength: 4.0,
      ultimateTensile: null,
      ultimateCompressive: 51,
      specificGravity: 0.42,
      density: 450,
    }),
    row({
      id: 'eastern-white-pine',
      label: 'Eastern White Pine',
      category: 'wood',
      youngsModulus: 9000,
      yieldStrength: 2.9,
      ultimateTensile: null,
      ultimateCompressive: 37,
      specificGravity: 0.36,
      density: 380,
    }),
    row({
      id: 'ponderosa-pine',
      label: 'Ponderosa Pine',
      category: 'wood',
      youngsModulus: 9300,
      yieldStrength: 3.4,
      ultimateTensile: null,
      ultimateCompressive: 41,
      specificGravity: 0.40,
      density: 430,
    }),
  ],
};

/** A structural material row. */
export interface StructuralMaterial {
  readonly id: string;
  readonly label: string;
  readonly category: 'steel' | 'aluminum' | 'wood';
  readonly youngsModulus: number | null;
  readonly yieldStrength: number | null;
  readonly ultimateTensile: number | null;
  readonly ultimateCompressive: number | null;
  readonly specificGravity: number | null;
  readonly density: number | null;
}

/** Reads a material row. */
export function structuralMaterialFromRow(row: TableRow): StructuralMaterial {
  return {
    id: textCell(row['id']) ?? '',
    label: textCell(row['label']) ?? '',
    category: (textCell(row['category']) as StructuralMaterial['category']) ?? 'steel',
    youngsModulus: numericCell(row['youngsModulus']),
    yieldStrength: numericCell(row['yieldStrength']),
    ultimateTensile: numericCell(row['ultimateTensile']),
    ultimateCompressive: numericCell(row['ultimateCompressive']),
    specificGravity: numericCell(row['specificGravity']),
    density: numericCell(row['density']),
  };
}

/** Finds a material by id, or returns undefined. */
export function findStructuralMaterial(id: string): StructuralMaterial | undefined {
  const row = findRow(structuralMaterialsTable, id);
  return row === undefined ? undefined : structuralMaterialFromRow(row);
}