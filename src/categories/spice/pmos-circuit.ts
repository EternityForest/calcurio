/**
 * Pure helpers that turn the high-side PMOS inrush circuit into an ngspice
 * netlist. No simulation runs here, so the wiring and initial conditions can
 * be inspected and tested. The FET uses the native LEVEL=1 PMOS model; the
 * gate-drain and drain-source capacitors are external so their values are
 * visible in the netlist rather than buried in a model card.
 */

import type { TranAnalysis } from './circuit.js';

/** Element values for a high-side PMOS inrush circuit. */
export interface PmosInrushCircuit {
  /** Supply voltage in volts. */
  readonly sourceVoltage: number;
  /** Resistance between the supply and the PMOS source, in ohms. */
  readonly supplyResistance: number;
  /** PMOS threshold voltage in volts; negative for an enhancement device. */
  readonly thresholdVoltage: number;
  /** PMOS transconductance parameter KP, in A/V^2. */
  readonly transconductance: number;
  /** Channel-length modulation LAMBDA, in V^-1. */
  readonly channelLengthModulation: number;
  /** Gate-drain capacitance in farads. */
  readonly gateDrainCapacitance: number;
  /** Drain-source capacitance in farads. */
  readonly drainSourceCapacitance: number;
  /** Gate-source voltage at the start of the run, in volts. */
  readonly initialGateSourceVoltage: number;
  /** Gate-source voltage reached after the gate transition, in volts. */
  readonly finalGateSourceVoltage: number;
  /** Gate series resistance in ohms. */
  readonly gateResistance: number;
  /** Gate capacitance from gate to source, in farads. */
  readonly gateCapacitance: number;
  /** Delay before the gate starts moving, in seconds. */
  readonly gateDelay: number;
  /** Time the gate takes to reach its final voltage, in seconds. */
  readonly gateTransitionTime: number;
  /** Load series inductance in henries. */
  readonly loadInductance: number;
  /** Output capacitance to ground in farads. */
  readonly loadCapacitance: number;
  /** Static load resistance to ground in ohms. */
  readonly loadResistance: number;
  /** Output capacitor voltage at the start of the run, in volts. */
  readonly initialOutputVoltage: number;
}

/** Node carrying the supply before the series resistance. */
const NODE_SUPPLY = 1;
/** PMOS source, after the supply resistance. */
const NODE_SOURCE = 2;
/** PMOS drain. */
const NODE_DRAIN = 3;
/** Load-side end of the current-sense source. */
const NODE_LOAD = 4;
/** Gate-drive source output, before the gate resistance. */
const NODE_GATE_CTRL = 5;
/** PMOS gate. */
const NODE_GATE = 6;
/** Output capacitor and static load node. */
const NODE_OUTPUT = 7;

/** Senses the drain current under a stable vector name. */
const FET_SENSE = 'Vsense';

/** Rawfile vector names, lowercased to match ngspice output. */
export const VECTOR_TIME = 'time';
export const VECTOR_SOURCE_VOLTAGE = `v(${NODE_SOURCE})`;
export const VECTOR_DRAIN_VOLTAGE = `v(${NODE_DRAIN})`;
export const VECTOR_OUTPUT_VOLTAGE = `v(${NODE_OUTPUT})`;
export const VECTOR_FET_CURRENT = `i(${FET_SENSE.toLowerCase()})`;

/**
 * Builds a batch-mode netlist for the high-side PMOS circuit. The supply feeds
 * the PMOS source through `Rsupply`. The drain drives the load inductor, output
 * capacitor, and static load. The gate is driven relative to the source so the
 * initial and final gate-source voltages mean what the fields say.
 */
export function buildPmosNetlist(
  circuit: PmosInrushCircuit,
  analysis: TranAnalysis,
): string {
  const step = spiceNumber(analysis.step);
  return [
    '* High-side PMOS inrush transient',
    `V1 ${NODE_SUPPLY} 0 ${spiceNumber(circuit.sourceVoltage)}`,
    `Rsupply ${NODE_SUPPLY} ${NODE_SOURCE} ${spiceNumber(circuit.supplyResistance)}`,
    `${FET_SENSE} ${NODE_DRAIN} ${NODE_LOAD} 0`,
    `M1 ${NODE_DRAIN} ${NODE_GATE} ${NODE_SOURCE} ${NODE_SOURCE} PMOD ` +
      'W=1e-3 L=1e-6',
    gateSourceCapacitor(circuit),
    gateDrainCapacitor(circuit),
    drainSourceCapacitor(circuit),
    `Rgate ${NODE_GATE_CTRL} ${NODE_GATE} ${spiceNumber(circuit.gateResistance)}`,
    gateDrive(circuit, analysis),
    `Lload ${NODE_LOAD} ${NODE_OUTPUT} ${spiceNumber(circuit.loadInductance)}`,
    `Cout ${NODE_OUTPUT} 0 ${spiceNumber(circuit.loadCapacitance)} ` +
      `IC=${spiceNumber(circuit.initialOutputVoltage)}`,
    `Rload ${NODE_OUTPUT} 0 ${spiceNumber(circuit.loadResistance)}`,
    modelCard(circuit),
    `.save ${VECTOR_SOURCE_VOLTAGE} ${VECTOR_DRAIN_VOLTAGE} ` +
      `${VECTOR_OUTPUT_VOLTAGE} ${VECTOR_FET_CURRENT}`,
    // `uic` starts the run from the capacitor initial conditions instead of a
    // DC operating point, so the gate step is a genuine transient. Repeating
    // the step as `tmax` forces evenly spaced samples for the chart.
    `.tran ${step} ${spiceNumber(analysis.stop)} 0 ${step} uic`,
    // The FET switches hard enough that the default tolerances can stall the
    // timestep during the gate edge.
    '.options reltol=0.01 abstol=1e-6 vntol=1e-4 itl4=200',
    '.end',
    '',
  ].join('\n');
}

/**
 * Gate-source capacitance. This is the external gate capacitance the user
 * chooses; the initial voltage across it fixes the starting gate charge.
 */
function gateSourceCapacitor(circuit: PmosInrushCircuit): string {
  return (
    `Cgs ${NODE_GATE} ${NODE_SOURCE} ` +
    `${spiceNumber(circuit.gateCapacitance)} ` +
    `IC=${spiceNumber(circuit.initialGateSourceVoltage)}`
  );
}

/**
 * Gate-drain capacitance. Its starting voltage is derived from the other two
 * capacitor initial conditions so the three constraints stay consistent:
 * v(GS) + v(SD) = v(GD).
 */
function gateDrainCapacitor(circuit: PmosInrushCircuit): string {
  const initial = spiceNumber(
    circuit.sourceVoltage +
      circuit.initialGateSourceVoltage -
      circuit.initialOutputVoltage,
  );
  return (
    `Cgd ${NODE_GATE} ${NODE_DRAIN} ` +
    `${spiceNumber(circuit.gateDrainCapacitance)} IC=${initial}`
  );
}

/** Drain-source capacitance, charged to the initial source-drain voltage. */
function drainSourceCapacitor(circuit: PmosInrushCircuit): string {
  const initial = spiceNumber(
    circuit.sourceVoltage - circuit.initialOutputVoltage,
  );
  return (
    `Cds ${NODE_SOURCE} ${NODE_DRAIN} ` +
    `${spiceNumber(circuit.drainSourceCapacitance)} IC=${initial}`
  );
}

/**
 * Gate drive, referenced to the PMOS source rather than ground. With no delay
 * the PWL starts moving at t = 0; otherwise it holds the initial value until
 * the delay elapses. A zero transition time is treated as one output step,
 * which keeps the edge resolvable without silently shortening it.
 */
function gateDrive(circuit: PmosInrushCircuit, analysis: TranAnalysis): string {
  const initial = spiceNumber(circuit.initialGateSourceVoltage);
  const final = spiceNumber(circuit.finalGateSourceVoltage);
  const edge =
    circuit.gateTransitionTime > 0 ? circuit.gateTransitionTime : analysis.step;
  if (circuit.gateDelay > 0) {
    const delay = spiceNumber(circuit.gateDelay);
    const finish = spiceNumber(circuit.gateDelay + edge);
    return (
      `Vg ${NODE_GATE_CTRL} ${NODE_SOURCE} ` +
      `PWL(0 ${initial} ${delay} ${initial} ${finish} ${final})`
    );
  }
  return (
    `Vg ${NODE_GATE_CTRL} ${NODE_SOURCE} ` +
    `PWL(0 ${initial} ${spiceNumber(edge)} ${final})`
  );
}

/** LEVEL=1 PMOS model card with the user's modelling parameters. */
function modelCard(circuit: PmosInrushCircuit): string {
  return (
    '.model PMOD PMOS (LEVEL=1 ' +
    `VTO=${spiceNumber(circuit.thresholdVoltage)} ` +
    `KP=${spiceNumber(circuit.transconductance)} ` +
    `LAMBDA=${spiceNumber(circuit.channelLengthModulation)} ` +
    'TOX=1e-7 CGSO=0 CGDO=0 CGBO=0)'
  );
}

/**
 * Formats a value the way ngspice expects. JavaScript's shortest round-trip
 * output already uses plain or exponent notation that SPICE parses.
 */
function spiceNumber(value: number): string {
  if (!Number.isFinite(value)) {
    throw new RangeError(`Cannot put ${value} in a netlist.`);
  }
  return String(value);
}
