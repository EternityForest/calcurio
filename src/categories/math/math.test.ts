import { describe, expect, it } from 'vitest';
import { CalculatorRuntime } from '../../framework/runtime.js';
import { assertCalculatorTests } from '../../framework/testing.js';
import { add } from './add.js';
import { divide } from './divide.js';
import { divisors } from './divisors.js';
import { gcd } from './gcd.js';
import { lcm } from './lcm.js';
import { multiply } from './multiply.js';
import { subtract } from './subtract.js';

const CALCULATORS = [add, subtract, multiply, divide, divisors, gcd, lcm];

describe('Math category', () => {
  it('passes every calculator test case', () => {
    for (const definition of CALCULATORS) {
      expect(() => assertCalculatorTests(definition)).not.toThrow();
    }
  });
});

describe('Add', () => {
  it('adds the configured number of values', () => {
    const calc = new CalculatorRuntime(add, undefined, { slots: 4 });
    calc.setDisplayText('value1', '1');
    calc.setDisplayText('value2', '2');
    calc.setDisplayText('value3', '3');
    calc.setDisplayText('value4', '4');
    expect(calc.state['sum']).toBe(10);
    expect(calc.errors).toEqual([]);
  });

  it('rebuilds its variables when the slot count changes', () => {
    const calc = new CalculatorRuntime(add);
    calc.setDisplayText('value1', '5');
    calc.setDisplayText('value2', '6');
    expect(calc.variables.map((variable) => variable.name)).toEqual([
      'value1',
      'value2',
      'sum',
    ]);
    calc.setConfig({ slots: 3 });
    expect(calc.variables.map((variable) => variable.name)).toEqual([
      'value1',
      'value2',
      'value3',
      'sum',
    ]);
    // Values whose names survive a config change are preserved.
    expect(calc.state['value1']).toBe(5);
    expect(calc.state['value2']).toBe(6);
    calc.setDisplayText('value3', '4');
    expect(calc.state['sum']).toBe(15);
  });
});

describe('Divide', () => {
  it('reports nothing when the divisor is zero', () => {
    const calc = new CalculatorRuntime(divide);
    calc.setDisplayText('value1', '5');
    calc.setDisplayText('value2', '0');
    expect(calc.state['quotient']).toBeNull();
    expect(calc.errors).toEqual([]);
  });
});

describe('Divisors', () => {
  it('lists every divisor as a comma-separated string', () => {
    const calc = new CalculatorRuntime(divisors);
    calc.setDisplayText('n', '36');
    expect(calc.state['divisors']).toBe('1, 2, 3, 4, 6, 9, 12, 18, 36');
    expect(calc.errors).toEqual([]);
  });

  it('rejects values that are not positive whole numbers', () => {
    const calc = new CalculatorRuntime(divisors);
    calc.setDisplayText('n', '2.5');
    expect(calc.validationIssues.map((issue) => issue.variable)).toContain('n');
    calc.setDisplayText('n', '0');
    expect(calc.validationIssues.map((issue) => issue.variable)).toContain('n');
  });
});

describe('GCD', () => {
  it('computes the greatest common divisor', () => {
    const calc = new CalculatorRuntime(gcd);
    calc.setDisplayText('value1', '12');
    calc.setDisplayText('value2', '18');
    expect(calc.state['gcd']).toBe(6);
    expect(calc.errors).toEqual([]);
  });

  it('rebuilds its variables when the slot count changes', () => {
    const calc = new CalculatorRuntime(gcd);
    calc.setDisplayText('value1', '12');
    calc.setDisplayText('value2', '18');
    calc.setConfig({ slots: 3 });
    calc.setDisplayText('value3', '30');
    expect(calc.state['gcd']).toBe(6);
  });

  it('rejects values that are not whole numbers', () => {
    const calc = new CalculatorRuntime(gcd);
    calc.setDisplayText('value1', '4.5');
    expect(calc.validationIssues.map((issue) => issue.variable)).toContain(
      'value1',
    );
  });
});

describe('LCM', () => {
  it('computes the least common multiple', () => {
    const calc = new CalculatorRuntime(lcm);
    calc.setDisplayText('value1', '4');
    calc.setDisplayText('value2', '6');
    expect(calc.state['lcm']).toBe(12);
    expect(calc.errors).toEqual([]);
  });

  it('treats a zero operand as zero', () => {
    const calc = new CalculatorRuntime(lcm);
    calc.setDisplayText('value1', '0');
    calc.setDisplayText('value2', '5');
    expect(calc.state['lcm']).toBe(0);
  });
});
