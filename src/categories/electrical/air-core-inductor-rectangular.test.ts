import { describe, expect, it } from 'vitest';
import { CalculatorRuntime } from '../../framework/runtime.js';
import { assertCalculatorTests } from '../../framework/testing.js';
import { airCoreInductorRectangular } from './air-core-inductor-rectangular.js';

function runtime(): CalculatorRuntime {
  return new CalculatorRuntime(airCoreInductorRectangular);
}

describe('Air-core inductor (rectangular)', () => {
  it('passes every definition test case', () => {
    expect(() =>
      assertCalculatorTests(airCoreInductorRectangular),
    ).not.toThrow();
  });

  it('computes inductance from turns and dimensions', () => {
    const calc = runtime();
    calc.setDisplayText('turns', '10');
    calc.setDisplayText('width', '10');
    calc.setDisplayText('height', '20');
    calc.setDisplayText('length', '30');
    expect(calc.state['inductance']).toBeCloseTo(6.846008098223882e-7, 14);
    expect(calc.errors).toEqual([]);
  });

  it('rejects a zero winding length', () => {
    const calc = runtime();
    calc.setDisplayText('length', '0');
    expect(calc.validationIssues.map((issue) => issue.message)).toContain(
      'Coil length must be greater than zero.',
    );
  });
});
