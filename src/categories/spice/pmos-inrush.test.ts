import { describe, expect, it } from 'vitest';
import type { ComputeStateContext } from '../../framework/output.js';
import { CalculatorRuntime } from '../../framework/runtime.js';
import { assertCalculatorTests } from '../../framework/testing.js';
import {
  isHeadingVariable,
  isTableSelectVariable,
} from '../../framework/types.js';
import { isUnchanged } from '../../framework/unchanged.js';
import { pmosInrushTransient } from './pmos-inrush.js';

/** A context that only records that it was asked to display something. */
function context(): ComputeStateContext {
  return { signal: new AbortController().signal, display: () => {} };
}

describe('PMOS inrush transient calculator', () => {
  it('has a stable identity and a state-level solver', () => {
    expect(pmosInrushTransient.id).toBe('pmos-inrush-transient');
    expect(pmosInrushTransient.title).toBe('PMOS Inrush Transient');
    expect(pmosInrushTransient.computeState).toBeTypeOf('function');
  });

  it('shows the topology illustration in the header', () => {
    expect(pmosInrushTransient.headerHtml).toContain('<svg');
    expect(pmosInrushTransient.headerHtml).toContain('High-side PMOS');
  });

  it('defaults the supply, FET, gate, load, and timing values', () => {
    const runtime = new CalculatorRuntime(pmosInrushTransient);
    expect(runtime.state['sourceVoltage']).toBe(12);
    expect(runtime.state['supplyResistance']).toBe(0.1);
    expect(runtime.state['thresholdVoltage']).toBe(-2);
    expect(runtime.state['transconductance']).toBe(100);
    expect(runtime.state['channelLengthModulation']).toBe(0.02);
    expect(runtime.state['gateDrainCapacitance']).toBe(100e-12);
    expect(runtime.state['drainSourceCapacitance']).toBe(500e-12);
    expect(runtime.state['initialGateSourceVoltage']).toBe(0);
    expect(runtime.state['finalGateSourceVoltage']).toBe(-10);
    expect(runtime.state['gateResistance']).toBe(1000);
    expect(runtime.state['gateCapacitance']).toBe(10e-9);
    expect(runtime.state['gateDelay']).toBe(0);
    expect(runtime.state['gateTransitionTime']).toBe(1);
    expect(runtime.state['loadInductance']).toBe(1e-6);
    expect(runtime.state['loadCapacitance']).toBe(100e-6);
    expect(runtime.state['loadResistance']).toBe(10);
    expect(runtime.state['initialOutputVoltage']).toBe(0);
    expect(runtime.state['step']).toBe(50);
    expect(runtime.state['length']).toBe(5);
  });

  it('leaves every computable variable unchanged by design', () => {
    const computable = pmosInrushTransient.variables.flatMap((variable) =>
      isTableSelectVariable(variable) ||
      isHeadingVariable(variable) ||
      variable.computable === undefined
        ? []
        : [variable.computable],
    );
    expect(computable.length).toBeGreaterThan(0);
    for (const compute of computable) {
      expect(isUnchanged(compute({}))).toBe(true);
    }
  });

  it('passes its (empty) definition test suite', () => {
    expect(() => assertCalculatorTests(pmosInrushTransient)).not.toThrow();
  });

  it('rejects a time step longer than the simulation', () => {
    const runtime = new CalculatorRuntime(pmosInrushTransient);
    runtime.setDisplayText('step', '1000');
    runtime.setDisplayText('length', '0.0001');

    expect(runtime.validationIssues.map((issue) => issue.message)).toContain(
      'The time step cannot be longer than the simulation.',
    );
  });

  it('refuses a run whose sample count would be too large', () => {
    const runtime = new CalculatorRuntime(pmosInrushTransient);
    runtime.setDisplayText('step', '1');
    runtime.setDisplayText('length', '1000000');

    expect(
      runtime.validationIssues.some((issue) =>
        issue.message.startsWith('That needs'),
      ),
    ).toBe(true);
  });

  it('rejects a non-negative PMOS threshold voltage', () => {
    const runtime = new CalculatorRuntime(pmosInrushTransient);
    runtime.setDisplayText('thresholdVoltage', '2');

    expect(runtime.validationIssues.map((issue) => issue.message)).toContain(
      'The PMOS threshold voltage must be negative.',
    );
  });

  it('rejects a negative gate delay', () => {
    const runtime = new CalculatorRuntime(pmosInrushTransient);
    runtime.setDisplayText('gateDelay', '-1');

    expect(runtime.validationIssues.map((issue) => issue.message)).toContain(
      'The gate delay cannot be negative.',
    );
  });

  it('reports missing inputs before it starts a simulation', async () => {
    const result = pmosInrushTransient.computeState!(
      { step: 50, length: 5 },
      context(),
    );

    await expect(Promise.resolve(result)).rejects.toThrow('threshold voltage');
  });
});
