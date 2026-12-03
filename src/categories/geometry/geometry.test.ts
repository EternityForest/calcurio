import { describe, expect, it } from 'vitest';
import { CalculatorRuntime } from '../../framework/runtime.js';
import { assertCalculatorTests } from '../../framework/testing.js';
import { circles } from './circles.js';
import { riseRunAngle } from './rise-run-angle.js';
import { sphere } from './sphere.js';

const CALCULATORS = [riseRunAngle, circles, sphere];

describe('Geometry category', () => {
  it('passes every calculator test case', () => {
    for (const definition of CALCULATORS) {
      expect(() => assertCalculatorTests(definition)).not.toThrow();
    }
  });
});

describe('Circles equivalents', () => {
  function emptyRuntime(): CalculatorRuntime {
    const runtime = new CalculatorRuntime(circles);
    runtime.loadState({
      radius: null,
      diameter: null,
      area: null,
      circumference: null,
    });
    return runtime;
  }

  it.each([
    ['radius', 2],
    ['diameter', 4],
    ['area', 4 * Math.PI],
    ['circumference', 4 * Math.PI],
  ] as const)('fills every value from %s alone', (name, value) => {
    const runtime = emptyRuntime();
    runtime.setDisplayText(name, String(value));
    expect(runtime.state['radius']).toBeCloseTo(2, 9);
    expect(runtime.state['diameter']).toBeCloseTo(4, 9);
    expect(runtime.state['area']).toBeCloseTo(4 * Math.PI, 9);
    expect(runtime.state['circumference']).toBeCloseTo(4 * Math.PI, 9);
    expect(runtime.errors).toEqual([]);
  });

  it('updates the group when another form is edited', () => {
    const runtime = emptyRuntime();
    runtime.setDisplayText('diameter', '4');
    runtime.setDisplayText('area', '5');
    const radius = Math.sqrt(5 / Math.PI);
    expect(runtime.state['radius']).toBeCloseTo(radius, 9);
    expect(runtime.state['diameter']).toBeCloseTo(2 * radius, 9);
    expect(runtime.state['circumference']).toBeCloseTo(2 * Math.PI * radius, 9);
    expect(runtime.state['area']).toBeCloseTo(5, 9);
  });
});
