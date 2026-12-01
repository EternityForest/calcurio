/**
 * Screw Info calculator: displays all dimensions for a selected wood screw
 * for easy reference and unit conversion.
 */

import { missing } from '../../framework/missing.js';
import type { CalculatorDefinition } from '../../framework/types.js';
import { findWoodScrew } from './wood-screws.js';

/**
 * Screw dimensions displayed for reference and unit conversion.
 */
export const screwInfo: CalculatorDefinition = {
  id: 'screw-info',
  title: 'Screw Info',
  description:
    'Display all dimensions for a selected wood screw. Useful for reference ' +
    'and converting to other units.',
  variables: [
    {
      name: 'screw',
      label: 'Wood Screw',
      table: 'wood-screws',
      description: 'Select a wood screw size.',
    },
    {
      name: 'type',
      label: 'Screw Type',
      editable: false,
      description: 'Standard wood screw or lag screw.',
      computable: (state) => {
        const screwId = state['screw'];
        if (typeof screwId !== 'string') {
          return missing(['screw']);
        }
        const screw = findWoodScrew(screwId);
        if (screw === undefined) {
          return missing(['screw']);
        }
        return screw.type === 'lag' ? 'Lag Screw' : 'Standard Wood Screw';
      },
    },
    {
      name: 'size',
      label: 'Size Designation',
      editable: false,
      description: 'Screw size designation (e.g., #8).',
      computable: (state) => {
        const screwId = state['screw'];
        if (typeof screwId !== 'string') {
          return missing(['screw']);
        }
        const screw = findWoodScrew(screwId);
        if (screw === undefined) {
          return missing(['screw']);
        }
        return screw.size;
      },
    },
    {
      name: 'threadsPerInch',
      label: 'Threads per Inch',
      unit: '1',
      editable: false,
      tableSelect: 'screw',
      tableField: 'threadsPerInch',
      description: 'Thread density.',
    },
    {
      name: 'maxHeadDiameter',
      label: 'Max Head Diameter',
      unit: 'mm',
      defaultDisplayUnit: 'in',
      editable: false,
      tableSelect: 'screw',
      tableField: 'maxHeadDiameter',
      description: 'Maximum head diameter.',
    },
    {
      name: 'maxHeadHeight',
      label: 'Max Head Height',
      unit: 'mm',
      defaultDisplayUnit: 'in',
      editable: false,
      tableSelect: 'screw',
      tableField: 'maxHeadHeight',
      description: 'Total head height.',
    },
    {
      name: 'shaftDiameter',
      label: 'Shaft Diameter',
      unit: 'mm',
      defaultDisplayUnit: 'in',
      editable: false,
      tableSelect: 'screw',
      tableField: 'shaftDiameter',
      description: 'Unthreaded shank diameter.',
    },
    {
      name: 'clearanceHole',
      label: 'Clearance Hole',
      unit: 'mm',
      defaultDisplayUnit: 'in',
      editable: false,
      tableSelect: 'screw',
      tableField: 'clearanceHole',
      description: 'Clearance hole for metal.',
    },
    {
      name: 'pilotSoftwood',
      label: 'Pilot Hole (Softwood)',
      unit: 'mm',
      defaultDisplayUnit: 'in',
      editable: false,
      tableSelect: 'screw',
      tableField: 'pilotSoftwood',
      description: 'Recommended pilot hole for softwoods.',
    },
    {
      name: 'pilotHardwood',
      label: 'Pilot Hole (Hardwood)',
      unit: 'mm',
      defaultDisplayUnit: 'in',
      editable: false,
      tableSelect: 'screw',
      tableField: 'pilotHardwood',
      description: 'Recommended pilot hole for hardwoods.',
    },
  ],
};