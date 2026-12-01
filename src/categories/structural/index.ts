/**
 * Structural materials category: tables and calculators for structural
 * engineering calculations including fastener capacity.
 */

import type { CalculatorDefinition, TableDefinition } from '../../framework/types.js';
import { structuralMaterialsTable } from './structural-materials.js';
import { woodScrewsTable } from './wood-screws.js';
import { screwTypesTable } from './screw-types.js';
import { screwInfo } from './screw-info.js';
import { woodScrewLoad } from './wood-screw-load.js';

export const tables: readonly TableDefinition[] = [
  structuralMaterialsTable,
  woodScrewsTable,
  screwTypesTable,
];

export const calculators: readonly CalculatorDefinition[] = [
  screwInfo,
  woodScrewLoad,
];
