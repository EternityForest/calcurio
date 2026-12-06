import { describe, expect, it } from 'vitest';
import {
  VECTOR_DRAIN_VOLTAGE,
  VECTOR_FET_CURRENT,
  VECTOR_OUTPUT_VOLTAGE,
  VECTOR_SOURCE_VOLTAGE,
  VECTOR_TIME,
  buildPmosNetlist,
} from './pmos-circuit.js';
import type { PmosInrushCircuit } from './pmos-circuit.js';
import type { TranAnalysis } from './circuit.js';

const circuit: PmosInrushCircuit = {
  sourceVoltage: 12,
  supplyResistance: 0.1,
  thresholdVoltage: -2,
  transconductance: 100,
  channelLengthModulation: 0.02,
  gateDrainCapacitance: 100e-12,
  drainSourceCapacitance: 500e-12,
  initialGateSourceVoltage: 0,
  finalGateSourceVoltage: -10,
  gateResistance: 1000,
  gateCapacitance: 10e-9,
  gateDelay: 0,
  gateTransitionTime: 1e-6,
  loadInductance: 1e-6,
  loadCapacitance: 100e-6,
  loadResistance: 10,
  initialOutputVoltage: 0,
};

const analysis: TranAnalysis = { step: 50e-9, stop: 5e-3 };

describe('buildPmosNetlist', () => {
  it('wires the high-side PMOS, gate drive, and drain load', () => {
    expect(buildPmosNetlist(circuit, analysis)).toBe(
      [
        '* High-side PMOS inrush transient',
        'V1 1 0 12',
        'Rsupply 1 2 0.1',
        'Vsense 3 4 0',
        'M1 3 6 2 2 PMOD W=1e-3 L=1e-6',
        'Cgs 6 2 1e-8 IC=0',
        'Cgd 6 3 1e-10 IC=12',
        'Cds 2 3 5e-10 IC=12',
        'Rgate 5 6 1000',
        'Vg 5 2 PWL(0 0 0.000001 -10)',
        'Lload 4 7 0.000001',
        'Cout 7 0 0.0001 IC=0',
        'Rload 7 0 10',
        '.model PMOD PMOS (LEVEL=1 VTO=-2 KP=100 LAMBDA=0.02 TOX=1e-7 ' +
          'CGSO=0 CGDO=0 CGBO=0)',
        '.save v(2) v(3) v(7) i(vsense)',
        '.tran 5e-8 100 0 5e-8 uic',
        '.options reltol=0.01 abstol=1e-6 vntol=1e-4 itl4=200',
        '.end',
        '',
      ].join('\n'),
    );
  });

  it('references the gate drive to the PMOS source, not ground', () => {
    const netlist = buildPmosNetlist(circuit, analysis);

    expect(netlist).toContain('Vg 5 2 PWL(0 0 0.000001 -10)');
  });

  it('holds the gate at its initial voltage until the delay elapses', () => {
    const netlist = buildPmosNetlist(
      { ...circuit, gateDelay: 2e-6, gateTransitionTime: 1e-6 },
      analysis,
    );

    expect(netlist).toContain('Vg 5 2 PWL(0 0 0.000002 0 0.000003 -10)');
  });

  it('treats a zero gate transition time as one output step', () => {
    const netlist = buildPmosNetlist(
      { ...circuit, gateTransitionTime: 0 },
      analysis,
    );

    expect(netlist).toContain('Vg 5 2 PWL(0 0 5e-8 -10)');
  });

  it('keeps the capacitor initial conditions consistent for a precharged load', () => {
    const netlist = buildPmosNetlist(
      {
        ...circuit,
        initialGateSourceVoltage: -3,
        initialOutputVoltage: 2,
      },
      analysis,
    );

    // v(GS) + v(SD) = v(GD): -3 + 10 = 7.
    expect(netlist).toContain('Cgs 6 2 1e-8 IC=-3');
    expect(netlist).toContain('Cgd 6 3 1e-10 IC=7');
    expect(netlist).toContain('Cds 2 3 5e-10 IC=10');
    expect(netlist).toContain('Cout 7 0 0.0001 IC=2');
  });

  it('uses the model parameters the fields expose', () => {
    const netlist = buildPmosNetlist(
      {
        ...circuit,
        thresholdVoltage: -1.5,
        transconductance: 0.02,
        channelLengthModulation: 0.05,
      },
      analysis,
    );

    expect(netlist).toContain(
      '.model PMOD PMOS (LEVEL=1 VTO=-1.5 KP=0.02 LAMBDA=0.05 ' +
        'TOX=1e-7 CGSO=0 CGDO=0 CGBO=0)',
    );
  });

  it('uses the vector names the parser and metrics expect', () => {
    expect(VECTOR_TIME).toBe('time');
    expect(VECTOR_SOURCE_VOLTAGE).toBe('v(2)');
    expect(VECTOR_DRAIN_VOLTAGE).toBe('v(3)');
    expect(VECTOR_OUTPUT_VOLTAGE).toBe('v(7)');
    expect(VECTOR_FET_CURRENT).toBe('i(vsense)');
  });

  it('rejects a value that is not a finite number', () => {
    expect(() =>
      buildPmosNetlist({ ...circuit, sourceVoltage: Number.NaN }, analysis),
    ).toThrow(RangeError);
    expect(() =>
      buildPmosNetlist(circuit, {
        ...analysis,
        step: Number.POSITIVE_INFINITY,
      }),
    ).toThrow(RangeError);
  });
});
