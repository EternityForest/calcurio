/**
 * Turns the vectors of a high-side PMOS simulation into the numbers the
 * calculator shows. Peaks use the largest magnitude so ringing after the gate
 * edge is reported rather than hidden, and the FET energy integrates the
 * instantaneous drain-source voltage times the drain current over the run.
 */

import { integrate, peakMagnitude } from './metrics.js';
import {
  VECTOR_DRAIN_VOLTAGE,
  VECTOR_FET_CURRENT,
  VECTOR_OUTPUT_VOLTAGE,
  VECTOR_SOURCE_VOLTAGE,
  VECTOR_TIME,
} from './pmos-circuit.js';
import { findVector } from './rawfile.js';
import type { RawFile } from './rawfile.js';

/** Values reported for one PMOS inrush run. */
export interface PmosMetrics {
  /** Largest magnitude of the drain current, in amps. */
  readonly peakFetCurrent: number;
  /** Largest magnitude of the source-drain voltage, in volts. */
  readonly peakFetVoltage: number;
  /** Largest magnitude of the output capacitor voltage, in volts. */
  readonly peakOutputVoltage: number;
  /** Energy dissipated in the FET, in joules. */
  readonly energyFet: number;
}

/** Computes every reported value from one simulation result. */
export function computePmosMetrics(data: RawFile): PmosMetrics {
  const time = requireVector(data, VECTOR_TIME);
  const source = requireVector(data, VECTOR_SOURCE_VOLTAGE);
  const drain = requireVector(data, VECTOR_DRAIN_VOLTAGE);
  const output = requireVector(data, VECTOR_OUTPUT_VOLTAGE);
  const current = requireVector(data, VECTOR_FET_CURRENT);

  const sourceDrain = new Float64Array(source.length);
  const power = new Float64Array(source.length);
  for (let index = 0; index < source.length; index += 1) {
    const voltage = source[index]! - drain[index]!;
    sourceDrain[index] = voltage;
    power[index] = voltage * current[index]!;
  }

  return {
    peakFetCurrent: peakMagnitude(current),
    peakFetVoltage: peakMagnitude(sourceDrain),
    peakOutputVoltage: peakMagnitude(output),
    energyFet: integrate(power, time),
  };
}

/** Fetches a required vector, blaming the simulation when it is missing. */
function requireVector(data: RawFile, name: string): Float64Array {
  const vector = findVector(data, name);
  if (vector === undefined) {
    throw new Error(`The simulation result has no "${name}" vector.`);
  }
  return vector;
}
