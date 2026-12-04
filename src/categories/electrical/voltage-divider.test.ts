import { describe, expect, it } from 'vitest';
import { CalculatorRuntime } from '../../framework/runtime.js';
import { TableRegistry } from '../../framework/tables.js';
import { assertCalculatorTests } from '../../framework/testing.js';
import { isNumberVariable } from '../../framework/types.js';
import { eSeriesResistors } from './e-series.js';
import { voltageDivider } from './voltage-divider.js';

const registry = new TableRegistry([eSeriesResistors]);

describe('Voltage divider', () => {
  it('passes every definition test case', () => {
    expect(() =>
      assertCalculatorTests(voltageDivider, { tables: registry }),
    ).not.toThrow();
  });

  it('derives the output and ratio from a selected pair (two resistors)', () => {
    const calc = new CalculatorRuntime(voltageDivider, registry);
    calc.setSelection('r1Select', '1k');
    calc.setSelection('r2Select', '2.2k');
    calc.setDisplayText('vin', '12');
    expect(calc.state['r1']).toBeCloseTo(1000, 9);
    expect(calc.state['r2']).toBeCloseTo(2200, 9);
    expect(calc.state['vout_1']).toBeCloseTo(8.25, 9);
    expect(calc.state['ratio_1']).toBeCloseTo(0.6875, 9);
    expect(calc.errors).toEqual([]);
  });

  it('accepts typed resistances with no table match', () => {
    const calc = new CalculatorRuntime(voltageDivider, registry);
    calc.setDisplayText('r1', '1234');
    calc.setDisplayText('r2', '5678');
    calc.setDisplayText('vin', '5');
    expect(calc.state['r1Select']).toBeNull();
    expect(calc.state['r2Select']).toBeNull();
    expect(calc.state['vout_1']).toBeCloseTo((5 * 5678) / (1234 + 5678), 9);
    expect(calc.state['ratio_1']).toBeCloseTo(5678 / (1234 + 5678), 9);
  });

  it('keeps the divider ratios read-only', () => {
    const variables =
      voltageDivider.buildVariables?.({ nResistors: 2 }) ??
      voltageDivider.variables;
    const found = variables.find((variable) => variable.name === 'ratio_1');
    if (found === undefined || !isNumberVariable(found)) {
      throw new Error('The divider ratio must be a numeric variable.');
    }
    expect(found.editable).toBe(false);
    expect(found.computable).toBeDefined();
  });

  it('supports three resistors when configured', () => {
    const calc = new CalculatorRuntime(voltageDivider, registry);
    calc.setConfig({ nResistors: 3 });
    calc.setSelection('r1Select', '1k');
    calc.setSelection('r2Select', '2k');
    calc.setSelection('r3Select', '3k');
    calc.setDisplayText('vin', '12');
    // Vout_1 = 12 * (2k+3k)/6k = 10, Vout_2 = 12 * 3k/6k = 6
    expect(calc.state['vout_1']).toBeCloseTo(10, 9);
    expect(calc.state['vout_2']).toBeCloseTo(6, 9);
    expect(calc.errors).toEqual([]);
  });

  it('lowers a loaded tap without changing the ratio', () => {
    const calc = new CalculatorRuntime(voltageDivider, registry);
    calc.setSelection('r1Select', '1k');
    calc.setSelection('r2Select', '1k');
    calc.setDisplayText('vin', '10');
    calc.setDisplayText('load_1', '1');
    // 2 Vout/1k = 10/1k - 1mA => Vout = 4.5 V.
    expect(calc.state['vout_1']).toBeCloseTo(4.5, 9);
    expect(calc.state['ratio_1']).toBeCloseTo(0.5, 9);
    expect(calc.errors).toEqual([]);
  });

  it('raises a tap when a negative load injects current', () => {
    const calc = new CalculatorRuntime(voltageDivider, registry);
    calc.setSelection('r1Select', '1k');
    calc.setSelection('r2Select', '1k');
    calc.setDisplayText('vin', '10');
    calc.setDisplayText('load_1', '-1');
    // 2 Vout/1k = 10/1k + 1mA => Vout = 5.5 V.
    expect(calc.state['vout_1']).toBeCloseTo(5.5, 9);
    expect(calc.state['ratio_1']).toBeCloseTo(0.5, 9);
    expect(calc.errors).toEqual([]);
  });

  it('solves every tap of a loaded three-resistor chain', () => {
    const calc = new CalculatorRuntime(voltageDivider, registry);
    calc.setConfig({ nResistors: 3 });
    calc.setSelection('r1Select', '1k');
    calc.setSelection('r2Select', '1k');
    calc.setSelection('r3Select', '1k');
    calc.setDisplayText('vin', '12');
    calc.setDisplayText('load_1', '1');
    calc.setDisplayText('load_2', '1');
    // Node equations: 2V1 - V2 = 11 and -V1 + 2V2 = -1.
    expect(calc.state['vout_1']).toBeCloseTo(7, 9);
    expect(calc.state['vout_2']).toBeCloseTo(3, 9);
    expect(calc.state['ratio_1']).toBeCloseTo(2 / 3, 9);
    expect(calc.state['ratio_2']).toBeCloseTo(1 / 3, 9);
    expect(calc.errors).toEqual([]);
  });
});
