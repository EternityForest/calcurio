import { describe, expect, it } from 'vitest';
import { CalculatorRuntime } from '../../framework/runtime.js';
import { assertCalculatorTests } from '../../framework/testing.js';
import { boostConverterRipple } from './boost-converter-ripple.js';

const INPUT_VOLTAGE = 5;
const OUTPUT_VOLTAGE = 12;
const FREQUENCY = 500e3;
const OUTPUT_CURRENT = 0.5;
const INDUCTANCE = 10e-6;
const RIPPLE_CURRENT =
  (INPUT_VOLTAGE * (OUTPUT_VOLTAGE - INPUT_VOLTAGE)) /
  (OUTPUT_VOLTAGE * FREQUENCY * INDUCTANCE);
const DUTY_CYCLE = 1 - INPUT_VOLTAGE / OUTPUT_VOLTAGE;
const CAPACITANCE = 22e-6;
const RIPPLE_VOLTAGE =
  (OUTPUT_CURRENT * DUTY_CYCLE) / (FREQUENCY * CAPACITANCE);

function boostRuntime(): CalculatorRuntime {
  const calc = new CalculatorRuntime(boostConverterRipple);
  calc.setDisplayText('inputVoltage', String(INPUT_VOLTAGE));
  calc.setDisplayText('outputVoltage', String(OUTPUT_VOLTAGE));
  calc.setDisplayText('frequency', String(FREQUENCY / 1e3));
  calc.setDisplayText('outputCurrent', String(OUTPUT_CURRENT));
  return calc;
}

describe('Boost converter ripple', () => {
  it('passes every definition test case', () => {
    expect(() => assertCalculatorTests(boostConverterRipple)).not.toThrow();
  });

  it('computes ripple current from the inductance', () => {
    const calc = boostRuntime();
    calc.setDisplayText('inductance', String(INDUCTANCE / 1e-6));
    expect(calc.state['rippleCurrent']).toBeCloseTo(RIPPLE_CURRENT, 9);
  });

  it('computes the inductance from the ripple current', () => {
    const calc = boostRuntime();
    calc.setDisplayText('rippleCurrent', String(RIPPLE_CURRENT));
    expect(calc.state['inductance']).toBeCloseTo(INDUCTANCE, 9);
  });

  it('computes ripple voltage from the capacitance', () => {
    const calc = boostRuntime();
    calc.setDisplayText('capacitance', String(CAPACITANCE / 1e-6));
    expect(calc.state['rippleVoltage']).toBeCloseTo(RIPPLE_VOLTAGE, 9);
  });

  it('computes capacitance from the ripple voltage', () => {
    const calc = boostRuntime();
    calc.setDisplayText('rippleVoltage', String(RIPPLE_VOLTAGE / 1e-3));
    expect(calc.state['capacitance']).toBeCloseTo(CAPACITANCE, 9);
  });

  it('needs the output current for the output ripple', () => {
    const calc = new CalculatorRuntime(boostConverterRipple);
    calc.setDisplayText('inputVoltage', String(INPUT_VOLTAGE));
    calc.setDisplayText('outputVoltage', String(OUTPUT_VOLTAGE));
    calc.setDisplayText('frequency', String(FREQUENCY / 1e3));
    calc.setDisplayText('capacitance', String(CAPACITANCE / 1e-6));
    expect(calc.isMissing('rippleVoltage')).toBe(true);
    expect(calc.missingNeedsFor('rippleVoltage')).toContain('outputCurrent');
  });

  it('rejects an output voltage at or below the input', () => {
    const calc = new CalculatorRuntime(boostConverterRipple);
    calc.setDisplayText('inputVoltage', '12');
    calc.setDisplayText('outputVoltage', '12');
    expect(
      calc.issuesFor('outputVoltage').map((issue) => issue.message),
    ).toContain('Output voltage must be above the input voltage.');
  });

  it('rejects a zero output current', () => {
    const calc = new CalculatorRuntime(boostConverterRipple);
    calc.setDisplayText('outputCurrent', '0');
    expect(
      calc.issuesFor('outputCurrent').map((issue) => issue.message),
    ).toContain('Output current must be greater than zero.');
  });
});
