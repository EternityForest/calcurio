/**
 * Builds the output-display graph for the high-side PMOS run: FET current on
 * the left axis and both FET and output-capacitor voltages on the right axis.
 * Chart.js is imported on demand so it stays out of the category bundle until a
 * simulation actually runs.
 */

import type { Chart, ChartConfiguration } from 'chart.js';
import { chartIndices } from './decimate.js';

const DEFAULT_MAX_POINTS = 1000;
const DEFAULT_CURRENT_COLOR = '#2563eb';
const DEFAULT_FET_VOLTAGE_COLOR = '#dc2626';
const DEFAULT_OUTPUT_VOLTAGE_COLOR = '#16a34a';
const GRID_COLOR = 'rgba(128, 128, 128, 0.25)';

/** Vectors drawn by the PMOS graph, all the same length. */
export interface PmosChartData {
  /** Time in seconds. */
  readonly time: Float64Array;
  /** Drain current through the FET, in amps. */
  readonly fetCurrent: Float64Array;
  /** Source-drain voltage across the FET, in volts. */
  readonly fetVoltage: Float64Array;
  /** Output capacitor voltage, in volts. */
  readonly outputVoltage: Float64Array;
}

/** A ready-to-display graph and the hook that tears it down. */
export interface PmosChart {
  readonly node: HTMLElement;
  dispose(): void;
}

/**
 * Draws the FET waveforms into a detached element. The caller decides when to
 * show it and must call `dispose` (the runtime does this for items from
 * `context.display`) so the chart instance is released.
 */
export async function createPmosChart(
  data: PmosChartData,
  maxPoints = DEFAULT_MAX_POINTS,
): Promise<PmosChart> {
  const node = document.createElement('div');
  node.className = 'calc-output-canvas';
  const canvas = document.createElement('canvas');
  node.append(canvas);

  const scale = timeScale(lastValue(data.time));
  const indices = chartIndices(
    [data.fetCurrent, data.fetVoltage, data.outputVoltage],
    maxPoints,
  );
  const seconds = (index: number): number => data.time[index]! * scale.factor;
  const currentPoints = indices.map((index) => ({
    x: seconds(index),
    y: data.fetCurrent[index]!,
  }));
  const fetVoltagePoints = indices.map((index) => ({
    x: seconds(index),
    y: data.fetVoltage[index]!,
  }));
  const outputVoltagePoints = indices.map((index) => ({
    x: seconds(index),
    y: data.outputVoltage[index]!,
  }));

  const styles = getComputedStyle(node);
  const textColor = styles.color || 'currentColor';
  const currentColor =
    styles.getPropertyValue('--accent-color').trim() || DEFAULT_CURRENT_COLOR;

  const config: ChartConfiguration<'line'> = {
    type: 'line',
    data: {
      datasets: [
        {
          label: 'FET current',
          data: currentPoints,
          yAxisID: 'current',
          borderColor: currentColor,
          backgroundColor: currentColor,
          borderWidth: 2,
        },
        {
          label: 'FET voltage (S-D)',
          data: fetVoltagePoints,
          yAxisID: 'voltage',
          borderColor: DEFAULT_FET_VOLTAGE_COLOR,
          backgroundColor: DEFAULT_FET_VOLTAGE_COLOR,
          borderWidth: 2,
        },
        {
          label: 'Output capacitor voltage',
          data: outputVoltagePoints,
          yAxisID: 'voltage',
          borderColor: DEFAULT_OUTPUT_VOLTAGE_COLOR,
          backgroundColor: DEFAULT_OUTPUT_VOLTAGE_COLOR,
          borderWidth: 2,
        },
      ],
    },
    options: {
      animation: false,
      responsive: true,
      maintainAspectRatio: false,
      parsing: false,
      color: textColor,
      interaction: { mode: 'nearest', axis: 'x', intersect: false },
      scales: {
        x: {
          type: 'linear',
          title: { display: true, text: `Time (${scale.label})` },
          grid: { color: GRID_COLOR },
        },
        current: {
          type: 'linear',
          position: 'left',
          title: { display: true, text: 'FET current (A)' },
          grid: { color: GRID_COLOR },
        },
        voltage: {
          type: 'linear',
          position: 'right',
          title: { display: true, text: 'Voltage (V)' },
          grid: { drawOnChartArea: false },
        },
      },
      plugins: { legend: { display: true } },
    },
  };

  const module = await import('chart.js/auto');
  const ChartConstructor = module.default;
  const chart: Chart = new ChartConstructor(canvas, config);

  return {
    node,
    dispose(): void {
      chart.destroy();
    },
  };
}

/** Last sample of a vector, or zero when it is empty. */
function lastValue(values: Float64Array): number {
  return values.length === 0 ? 0 : values[values.length - 1]!;
}

/**
 * Picks a time multiplier and axis label from the run length so the x axis
 * reads in whole units instead of exponents.
 */
function timeScale(seconds: number): {
  readonly factor: number;
  readonly label: string;
} {
  if (seconds >= 1) {
    return { factor: 1, label: 's' };
  }
  if (seconds >= 1e-3) {
    return { factor: 1e3, label: 'ms' };
  }
  if (seconds >= 1e-6) {
    return { factor: 1e6, label: 'µs' };
  }
  return { factor: 1e9, label: 'ns' };
}
