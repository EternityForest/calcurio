import { describe, expect, it } from 'vitest';
import { CalculatorRuntime } from '../../framework/runtime.js';
import { assertCalculatorTests } from '../../framework/testing.js';
import { buckConverterRipple } from './buck-converter-ripple.js';

const INPUT_VOLTAGE = 12;
const OUTPUT_VOLTAGE = 5;
const FREQUENCY = 500e3;
const INDUCTANCE = 10e-6;
const RIPPLE_CURRENT =
  (OUTPUT_VOLTAGE * (INPUT_VOLTAGE - OUTPUT_VOLTAGE)) /
  (INPUT_VOLTAGE * FREQUENCY * INDUCTANCE);
const CAPACITANCE = 22e-6;
const RIPPLE_VOLTAGE = RIPPLE_CURRENT / (8 * FREQUENCY * CAPACITANCE);

function buckRuntime(): CalculatorRuntime {
  const calc = new CalculatorRuntime(buckConverterRipple);
  calc.setDisplayText('inputVoltage', String(INPUT_VOLTAGE));
  calc.setDisplayText('outputVoltage', String(OUTPUT_VOLTAGE));
  calc.setDisplayText('frequency', String(FREQUENCY / 1e3));
  return calc;
}

describe('Buck converter ripple', () => {
  it('passes every definition test case', () => {
    expect(() => assertCalculatorTests(buckConverterRipple)).not.toThrow();
  });

  it('computes ripple current from the inductance', () => {
    const calc = buckRuntime();
    calc.setDisplayText('inductance', String(INDUCTANCE / 1e-6));
    expect(calc.state['rippleCurrent']).toBeCloseTo(RIPPLE_CURRENT, 9);
  });

  it('computes the inductance from the ripple current', () => {
    const calc = buckRuntime();
    calc.setDisplayText('rippleCurrent', String(RIPPLE_CURRENT));
    expect(calc.state['inductance']).toBeCloseTo(INDUCTANCE, 9);
  });

  it('computes ripple voltage from the capacitance once ripple current exists', () => {
    const calc = buckRuntime();
    calc.setDisplayText('inductance', String(INDUCTANCE / 1e-6));
    calc.setDisplayText('capacitance', String(CAPACITANCE / 1e-6));
    expect(calc.state['rippleVoltage']).toBeCloseTo(RIPPLE_VOLTAGE, 9);
  });

  it('computes capacitance from ripple voltage once ripple current exists', () => {
    const calc = buckRuntime();
    calc.setDisplayText('inductance', String(INDUCTANCE / 1e-6));
    calc.setDisplayText('rippleVoltage', String(RIPPLE_VOLTAGE / 1e-3));
    expect(calc.state['capacitance']).toBeCloseTo(CAPACITANCE, 9);
  });

  it('cannot derive ripple voltage without a ripple current', () => {
    const calc = buckRuntime();
    calc.setDisplayText('capacitance', String(CAPACITANCE / 1e-6));
    expect(calc.isMissing('rippleVoltage')).toBe(true);
    expect(calc.missingNeedsFor('rippleVoltage')).toContain('rippleCurrent');
  });

  it('rejects an output voltage at or above the input', () => {
    const calc = new CalculatorRuntime(buckConverterRipple);
    calc.setDisplayText('inputVoltage', '5');
    calc.setDisplayText('outputVoltage', '5');
    expect(
      calc.issuesFor('outputVoltage').map((issue) => issue.message),
    ).toContain('Output voltage must be below the input voltage.');
  });

  it('rejects a zero switching frequency', () => {
    const calc = new CalculatorRuntime(buckConverterRipple);
    calc.setDisplayText('frequency', '0');
    expect(calc.issuesFor('frequency').map((issue) => issue.message)).toContain(
      'Switching frequency must be greater than zero.',
    );
  });
});
