import { describe, expect, it } from 'vitest';
import { CalculatorRuntime } from '../../framework/runtime.js';
import { TableRegistry } from '../../framework/tables.js';
import { assertCalculatorTests } from '../../framework/testing.js';
import type { CalculatorLinkContext } from '../../framework/types.js';
import { eSeriesResistors } from './e-series.js';
import { voltageDivider } from './voltage-divider.js';
import { voltageDividerDesigner } from './voltage-divider-designer.js';

const registry = new TableRegistry([eSeriesResistors]);

/** Builds the context a CalculatorView passes to link action factories. */
function linkContext(runtime: CalculatorRuntime): CalculatorLinkContext {
  return {
    state: runtime.state,
    units: runtime.snapshot().units,
    config: runtime.config,
  };
}

describe('Design voltage divider', () => {
  it('passes every definition test case', () => {
    expect(() =>
      assertCalculatorTests(voltageDividerDesigner, { tables: registry }),
    ).not.toThrow();
  });

  it('designs a two-resistor chain from one output voltage', () => {
    const design = new CalculatorRuntime(voltageDividerDesigner, registry);
    design.setDisplayText('r1', '10000');
    design.setDisplayText('vin', '5');
    design.setDisplayText('vout_1', '2');

    expect(design.state['ratio_1']).toBeCloseTo(0.4, 9);
    expect(design.state['r2']).toBeCloseTo(6666.666666666667, 9);
    expect(design.errors).toEqual([]);
  });

  it('designs one three-resistor chain from all voltage drops', () => {
    const design = new CalculatorRuntime(voltageDividerDesigner, registry);
    design.setConfig({ nResistors: 3 });
    design.setDisplayText('r1', '1000');
    design.setDisplayText('vin', '12');
    design.setDisplayText('vout_1', '10');
    design.setDisplayText('vout_2', '6');

    expect(design.state['ratio_1']).toBeCloseTo(10 / 12, 9);
    expect(design.state['ratio_2']).toBeCloseTo(0.5, 9);
    expect(design.state['r2']).toBeCloseTo(2000, 9);
    expect(design.state['r3']).toBeCloseTo(3000, 9);
    expect(design.errors).toEqual([]);
  });

  it('reports tap voltages outside the input-to-ground chain', () => {
    const design = new CalculatorRuntime(voltageDividerDesigner, registry);
    design.setConfig({ nResistors: 3 });
    design.setDisplayText('r1', '1000');
    design.setDisplayText('vin', '12');
    design.setDisplayText('vout_1', '20');
    design.setDisplayText('vout_2', '6');

    expect(design.issuesFor('vout_1').length).toBeGreaterThan(0);
    expect(design.state['r2']).toBeNull();
    expect(design.state['r3']).toBeNull();
  });

  it('seeds the forward divider with exact theoretical resistor values', () => {
    const design = new CalculatorRuntime(voltageDividerDesigner, registry, {
      nResistors: 3,
    });
    design.setDisplayText('r1', '1000');
    design.setDisplayText('vin', '12');
    design.setDisplayText('vout_1', '10');
    design.setDisplayText('vout_2', '6');

    const link = voltageDividerDesigner.links?.[0];
    if (link === undefined) {
      throw new Error('Missing experiment link.');
    }
    const action = link.createAction(linkContext(design));
    expect(action.kind).toBe('openCalculator');
    expect(action.categoryId).toBe('electrical');
    expect(action.calculatorId).toBe('voltage-divider');
    expect(action.config?.['nResistors']).toBe(3);
    expect(action.bookmark.state['vin']).toBe(12);
    expect(action.bookmark.state['r1']).toBe(1000);
    expect(action.bookmark.state['r2']).toBeCloseTo(2000, 9);
    expect(action.bookmark.state['r3']).toBeCloseTo(3000, 9);

    const config = action.config;
    if (config === undefined) {
      throw new Error('Missing forward-divider config.');
    }
    const forward = new CalculatorRuntime(voltageDivider, registry);
    forward.setConfig(config);
    forward.applySnapshot(action.bookmark);

    expect(forward.config['nResistors']).toBe(3);
    expect(forward.state['vout_1']).toBeCloseTo(10, 9);
    expect(forward.state['vout_2']).toBeCloseTo(6, 9);
    expect(forward.errors).toEqual([]);
  });
});
