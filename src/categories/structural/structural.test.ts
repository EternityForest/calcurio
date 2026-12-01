import { describe, expect, it } from 'vitest';
import { CalculatorRuntime } from '../../framework/runtime.js';
import { TableRegistry } from '../../framework/tables.js';
import { assertCalculatorTests } from '../../framework/testing.js';
import { structuralMaterialsTable } from './structural-materials.js';
import { woodScrewsTable } from './wood-screws.js';
import { screwTypesTable } from './screw-types.js';
import { screwInfo } from './screw-info.js';
import { woodScrewLoad } from './wood-screw-load.js';

const tables = new TableRegistry([
  structuralMaterialsTable,
  woodScrewsTable,
  screwTypesTable,
]);

function loadRuntime(): CalculatorRuntime {
  return new CalculatorRuntime(woodScrewLoad, tables);
}

function infoRuntime(): CalculatorRuntime {
  return new CalculatorRuntime(screwInfo, tables);
}

describe('screw info', () => {
  it('shows the dimensions of the selected screw', () => {
    const rt = infoRuntime();
    rt.setSelection('screw', 'ws-10');
    expect(rt.state['type']).toBe('Standard Wood Screw');
    expect(rt.state['size']).toBe('#10');
    expect(rt.state['maxHeadDiameter']).toBe(14.2);
    expect(rt.state['maxHeadHeight']).toBe(3.8);
    expect(rt.state['shaftDiameter']).toBe(4.2);
    expect(rt.state['clearanceHole']).toBe(5.5);
    expect(rt.state['pilotSoftwood']).toBe(3.6);
    expect(rt.state['pilotHardwood']).toBe(2.8);
    expect(rt.errors).toEqual([]);
  });

  it('labels lag screws', () => {
    const rt = infoRuntime();
    rt.setSelection('screw', 'lag-3-8');
    expect(rt.state['type']).toBe('Lag Screw');
    expect(rt.state['shaftDiameter']).toBe(9.53);
  });

  it('has no values until a screw is selected', () => {
    const rt = infoRuntime();
    expect(rt.state['maxHeadDiameter']).toBeNull();
  });
});

describe('wood screw load', () => {
  it('passes its test cases', () => {
    assertCalculatorTests(woodScrewLoad, { tables });
  });

  it('fills the screw type and diameter from a table screw', () => {
    const rt = loadRuntime();
    rt.setSelection('screw', 'lag-3-8');
    expect(rt.state['screwType']).toBe('lag');
    expect(rt.state['diameter']).toBe(9.53);
  });

  it('needs a wood species before computing a capacity', () => {
    const rt = loadRuntime();
    rt.setSelection('screw', 'ws-8');
    expect(rt.isMissing('shearCapacity')).toBe(true);
    expect(rt.missingLabel('shearCapacity')).toContain('Specific Gravity');
  });

  it('uses a custom diameter when no table screw is selected', () => {
    const rt = loadRuntime();
    rt.setSelection('screwType', 'standard');
    rt.setDisplayText('customDiameter', '4');
    rt.setSelection('wood', 'douglas-fir');
    expect(rt.state['screw']).toBeNull();
    expect(rt.state['diameter']).toBe(4);
    expect(rt.state['minimumPenetration']).toBeCloseTo(24, 9);
  });

  it('reports zero lateral capacity below the minimum penetration', () => {
    const rt = loadRuntime();
    rt.setSelection('screwType', 'standard');
    rt.setDisplayText('customDiameter', '4');
    rt.setSelection('wood', 'douglas-fir');
    rt.setDisplayText('mainPenetration', '10');
    expect(rt.state['shearCapacity']).toBe(0);
  });

  it('computes withdrawal and lateral capacity for a lag screw', () => {
    const rt = loadRuntime();
    rt.setSelection('screw', 'lag-3-8');
    rt.setSelection('wood', 'southern-pine');
    rt.setDisplayText('sideThickness', '38');
    rt.setDisplayText('mainPenetration', '50');
    rt.setDisplayText('grainAngle', '0');
    expect(rt.state['withdrawalTotal']).toBeCloseTo(3082.0070740842407, 6);
    expect(rt.state['shearCapacity']).toBeCloseTo(1308.1577229588272, 6);
    expect(rt.state['governingMode']).toBe('IIIs');
    expect(rt.errors).toEqual([]);
  });
});
