import { describe, expect, it } from 'vitest';
import { CalculatorRuntime } from '../../framework/runtime.js';
import { assertCalculatorTests } from '../../framework/testing.js';
import { smallLoopRadiationResistance } from './small-loop-radiation-resistance.js';

function runtime(): CalculatorRuntime {
  return new CalculatorRuntime(smallLoopRadiationResistance);
}

describe('Electrically small loop radiation resistance', () => {
  it('passes every definition test case', () => {
    expect(() =>
      assertCalculatorTests(smallLoopRadiationResistance),
    ).not.toThrow();
  });

  it('computes radiation resistance from area, turns, and wavelength', () => {
    const calc = runtime();
    // Loop area is shown in cm^2, so 100 cm^2 stores 0.01 m^2.
    calc.setDisplayText('loopArea', '100');
    calc.setDisplayText('perimeter', '0.4');
    calc.setDisplayText('turns', '1');
    calc.setDisplayText('wavelength', '3');
    expect(calc.state['loopArea']).toBeCloseTo(0.01, 12);
    expect(calc.state['radiationResistance']).toBeCloseTo(
      0.0384826038652849,
      9,
    );
    expect(calc.state['perimeterToWavelength']).toBeCloseTo(0.4 / 3, 12);
    expect(calc.errors).toEqual([]);
    expect(calc.validationIssues).toEqual([]);
  });

  it('fills the wavelength from the frequency', () => {
    const calc = runtime();
    calc.setDisplayText('loopArea', '100');
    calc.setDisplayText('perimeter', '0.4');
    calc.setDisplayText('turns', '1');
    // Frequency is shown in MHz, so 100 stores 100 MHz in Hz.
    calc.setDisplayText('frequency', '100');
    expect(calc.state['frequency']).toBeCloseTo(100e6, 0);
    expect(calc.state['wavelength']).toBeCloseTo(2.99792458, 10);
    expect(calc.state['radiationResistance']).toBeCloseTo(
      0.03858927838442282,
      9,
    );
    expect(calc.state['perimeterToWavelength']).toBeCloseTo(
      0.4 / 2.99792458,
      10,
    );
    expect(calc.errors).toEqual([]);
    expect(calc.validationIssues).toEqual([]);
  });

  it('fills the frequency from the wavelength', () => {
    const calc = runtime();
    // 10 m is 29.9792458 MHz.
    calc.setDisplayText('wavelength', '10');
    expect(calc.state['frequency']).toBeCloseTo(29979245.8, 2);
  });

  it('keeps wavelength and frequency consistent across edits of either', () => {
    const calc = runtime();
    calc.setDisplayText('frequency', '100');
    expect(calc.state['wavelength']).toBeCloseTo(2.99792458, 10);

    calc.setDisplayText('wavelength', '3');
    expect(calc.state['wavelength']).toBeCloseTo(3, 12);
    expect(calc.state['frequency']).toBeCloseTo(99930819.33333333, 2);

    calc.setDisplayText('frequency', '10');
    expect(calc.state['frequency']).toBeCloseTo(10e6, 0);
    expect(calc.state['wavelength']).toBeCloseTo(29.9792458, 10);
  });

  it('does not change the resistance when only the perimeter changes', () => {
    const calc = runtime();
    calc.setDisplayText('loopArea', '100');
    calc.setDisplayText('perimeter', '0.4');
    calc.setDisplayText('turns', '2');
    calc.setDisplayText('wavelength', '3');
    const baseline = calc.state['radiationResistance'] as number;
    const baselineRatio = calc.state['perimeterToWavelength'] as number;

    calc.setDisplayText('perimeter', '0.6');
    expect(calc.state['radiationResistance']).toBe(baseline);
    expect(calc.state['perimeterToWavelength']).not.toBe(baselineRatio);
  });

  it('leaves the resistance empty while a formula input is missing', () => {
    const calc = runtime();
    calc.setDisplayText('loopArea', '100');
    calc.setDisplayText('turns', '1');
    expect(calc.state['radiationResistance']).toBeNull();
  });

  it('warns when the perimeter is at least a third of a wavelength', () => {
    const calc = runtime();
    calc.setDisplayText('loopArea', '100');
    calc.setDisplayText('perimeter', '1');
    calc.setDisplayText('turns', '1');
    calc.setDisplayText('wavelength', '3');
    expect(
      calc.validationIssues.some((issue) =>
        issue.message.includes('at least a third of a wavelength'),
      ),
    ).toBe(true);
  });

  it('reports a non-positive frequency and clears the derived values', () => {
    const calc = runtime();
    calc.setDisplayText('loopArea', '100');
    calc.setDisplayText('perimeter', '0.4');
    calc.setDisplayText('turns', '1');
    calc.setDisplayText('frequency', '0');
    expect(calc.state['radiationResistance']).toBeNull();
    expect(calc.state['perimeterToWavelength']).toBeNull();
    expect(
      calc.validationIssues.some((issue) =>
        issue.message.includes('Frequency must be greater than zero.'),
      ),
    ).toBe(true);
  });

  it('reports a non-positive wavelength and clears the derived values', () => {
    const calc = runtime();
    calc.setDisplayText('loopArea', '100');
    calc.setDisplayText('perimeter', '0.4');
    calc.setDisplayText('turns', '1');
    calc.setDisplayText('wavelength', '0');
    expect(calc.state['radiationResistance']).toBeNull();
    expect(calc.state['perimeterToWavelength']).toBeNull();
    expect(calc.validationIssues.length).toBeGreaterThan(0);
  });
});
