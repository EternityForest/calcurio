import createNgspiceModule from '@o.z/ngspice-wasm';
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
import { computePmosMetrics } from './pmos-metrics.js';
import { findVector, parseRawFile } from './rawfile.js';
import { runNgspice } from './run.js';

/** The calculator's defaults, with values expressed in base units. */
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

/**
 * End-to-end check against the real ngspice build. It is intentionally slow
 * because it instantiates the WebAssembly module and runs a full transient.
 */
describe('PMOS inrush transient run', () => {
  it('switches a 100 µF load through a high-side PMOS', async () => {
    const bytes = await runNgspice(
      buildPmosNetlist(circuit, { step: 50e-9, stop: 5e-3 }),
      createNgspiceModule,
    );
    const data = parseRawFile(bytes);

    expect(data.names[0]).toBe(VECTOR_TIME);
    expect(data.names).toEqual(
      expect.arrayContaining([
        VECTOR_SOURCE_VOLTAGE,
        VECTOR_DRAIN_VOLTAGE,
        VECTOR_OUTPUT_VOLTAGE,
        VECTOR_FET_CURRENT,
      ]),
    );
    expect(data.pointCount).toBeGreaterThan(10_000);

    const source = findVector(data, VECTOR_SOURCE_VOLTAGE)!;
    const output = findVector(data, VECTOR_OUTPUT_VOLTAGE)!;
    const current = findVector(data, VECTOR_FET_CURRENT)!;
    for (let index = 0; index < current.length; index += 1) {
      expect(Number.isFinite(source[index]!)).toBe(true);
      expect(Number.isFinite(output[index]!)).toBe(true);
      expect(Number.isFinite(current[index]!)).toBe(true);
    }

    // The supply sags while the gate turns on, then the output settles at the
    // static-load divider value: 12 V * 10 ohm / (10.1) ohm.
    expect(source.at(-1)!).toBeGreaterThan(11.5);
    expect(output.at(-1)!).toBeCloseTo(11.88, 1);

    // A hard gate edge drives a large current spike into the bulk capacitor.
    const peakCurrent = current.reduce(
      (peak, value) => Math.max(peak, Math.abs(value)),
      0,
    );
    expect(peakCurrent).toBeGreaterThan(20);
    expect(peakCurrent).toBeLessThan(90);

    // The output overshoots its final value before the load settles.
    expect(
      output.reduce((peak, value) => Math.max(peak, value), 0),
    ).toBeGreaterThan(12.1);

    const metrics = computePmosMetrics(data);
    expect(metrics.peakFetCurrent).toBeCloseTo(peakCurrent);
    expect(metrics.peakFetVoltage).toBeGreaterThan(11.5);
    expect(metrics.peakOutputVoltage).toBeGreaterThan(12.1);
    expect(metrics.energyFet).toBeGreaterThan(0);
  }, 120_000);
});
