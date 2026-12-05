import { describe, expect, it } from 'vitest';
import { CalculatorRuntime } from '../../framework/runtime.js';
import { TableRegistry } from '../../framework/tables.js';
import { assertCalculatorTests } from '../../framework/testing.js';
import { dielectricsTable } from './dielectrics.js';
import { parallelPlateCapacitor } from './parallel-plate-capacitor.js';

const registry = new TableRegistry([dielectricsTable]);

function runtime(): CalculatorRuntime {
  return new CalculatorRuntime(parallelPlateCapacitor, registry);
}

describe('Parallel plate capacitor', () => {
  it('passes every definition test case', () => {
    expect(() =>
      assertCalculatorTests(parallelPlateCapacitor, { tables: registry }),
    ).not.toThrow();
  });

  it('fills the plate diameter from a typed area', () => {
    const calc = runtime();
    calc.setDisplayText('area', '10');
    expect(calc.state['area']).toBeCloseTo(0.001, 12);
    expect(calc.state['diameter']).toBeCloseTo(
      2 * Math.sqrt(0.001 / Math.PI),
      12,
    );
  });

  it('fills the plate area from a typed diameter', () => {
    const calc = runtime();
    calc.setDisplayText('diameter', '5');
    expect(calc.state['diameter']).toBeCloseTo(0.05, 12);
    expect(calc.state['area']).toBeCloseTo((Math.PI * 0.05 ** 2) / 4, 12);
  });

  it('uses the selected dielectric to compute capacitance', () => {
    const calc = runtime();
    calc.setSelection('dielectric', 'ptfe');
    calc.setDisplayText('area', '20');
    calc.setDisplayText('distance', '1');
    expect(calc.state['dielectricConstant']).toBeCloseTo(2.1, 12);
    expect(calc.state['capacitance']).toBeCloseTo(
      (8.8541878128e-12 * 2.1 * 0.002) / 0.001,
      15,
    );
    expect(calc.errors).toEqual([]);
  });

  it('accepts a typed relative permittivity with no table match', () => {
    const calc = runtime();
    calc.setDisplayText('dielectricConstant', '4.5');
    calc.setDisplayText('area', '10');
    calc.setDisplayText('distance', '1');
    expect(calc.state['dielectric']).toBeNull();
    expect(calc.state['capacitance']).toBeCloseTo(
      (8.8541878128e-12 * 4.5 * 0.001) / 0.001,
      15,
    );
  });

  it('recalculates capacitance when a stacked input changes', () => {
    const calc = runtime();
    calc.setSelection('dielectric', 'ptfe');
    calc.setDisplayText('area', '20');
    calc.setDisplayText('distance', '1');
    const first = calc.state['capacitance'] as number;
    expect(first).toBeCloseTo((8.8541878128e-12 * 2.1 * 0.002) / 0.001, 15);

    calc.setDisplayText('area', '40');
    const wider = calc.state['capacitance'] as number;
    expect(wider).toBeCloseTo((8.8541878128e-12 * 2.1 * 0.004) / 0.001, 15);

    calc.setDisplayText('distance', '2');
    const gap = calc.state['capacitance'] as number;
    expect(gap).toBeCloseTo((8.8541878128e-12 * 2.1 * 0.004) / 0.002, 15);
  });

  it('rejects a zero plate separation', () => {
    const calc = runtime();
    calc.setDisplayText('distance', '0');
    expect(calc.validationIssues.map((issue) => issue.message)).toContain(
      'Plate separation must be greater than zero.',
    );
  });
});
