import { describe, expect, it } from 'vitest';
import { computePmosMetrics } from './pmos-metrics.js';
import type { RawFile } from './rawfile.js';

/** Builds a rawfile from named, aligned vectors. */
function rawFile(
  vectors: Readonly<Record<string, readonly number[]>>,
): RawFile {
  const names = Object.keys(vectors);
  const series = names.map((name) => Float64Array.from(vectors[name]!));
  return { names, pointCount: series[0]?.length ?? 0, series };
}

const data = rawFile({
  time: [0, 1, 2],
  'v(2)': [10, 10, 10],
  'v(3)': [0, 4, 10],
  'v(7)': [0, 2, 12],
  'i(vsense)': [0, 2, -1],
});

describe('computePmosMetrics', () => {
  it('reports the largest magnitude of each waveform', () => {
    const metrics = computePmosMetrics(data);

    expect(metrics.peakFetCurrent).toBe(2);
    expect(metrics.peakFetVoltage).toBe(10);
    expect(metrics.peakOutputVoltage).toBe(12);
  });

  it('integrates the instantaneous FET power over the sampled time', () => {
    // Source-drain voltage is 10, 6, 0 V and current is 0, 2, -1 A, so the
    // power is 0, 12, 0 W and the trapezoidal integral is 12 J.
    expect(computePmosMetrics(data).energyFet).toBeCloseTo(12);
  });

  it('names a missing vector in the error', () => {
    const broken = rawFile({ time: [0, 1] });

    expect(() => computePmosMetrics(broken)).toThrow('v(2)');
  });
});
