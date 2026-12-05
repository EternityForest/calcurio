import { describe, expect, it } from 'vitest';
import { CalculatorRuntime } from '../../framework/runtime.js';
import { assertCalculatorTests } from '../../framework/testing.js';
import { airCoreInductorCircular } from './air-core-inductor-circular.js';

function runtime(): CalculatorRuntime {
  return new CalculatorRuntime(airCoreInductorCircular);
}

describe('Air-core inductor (circular)', () => {
  it('passes every definition test case', () => {
    expect(() => assertCalculatorTests(airCoreInductorCircular)).not.toThrow();
  });

  it('fills the radius from a typed diameter', () => {
    const calc = runtime();
    calc.setDisplayText('diameter', '25');
    expect(calc.state['diameter']).toBeCloseTo(0.025, 12);
    expect(calc.state['radius']).toBeCloseTo(0.0125, 12);
  });

  it('fills the diameter from a typed radius', () => {
    const calc = runtime();
    calc.setDisplayText('radius', '10');
    expect(calc.state['radius']).toBeCloseTo(0.01, 12);
    expect(calc.state['diameter']).toBeCloseTo(0.02, 12);
  });

  it('computes inductance from turns, diameter, and length', () => {
    const calc = runtime();
    calc.setDisplayText('turns', '10');
    calc.setDisplayText('diameter', '25.4');
    calc.setDisplayText('length', '25.4');
    expect(calc.state['inductance']).toBeCloseTo(1.7257925339347245e-6, 12);
    expect(calc.errors).toEqual([]);
  });
});
