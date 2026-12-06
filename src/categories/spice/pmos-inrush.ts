/**
 * High-side PMOS inrush transient calculator. The gate is stepped from an
 * initial to a final source-referenced voltage behind a gate resistor and gate
 * capacitor, switching the supply onto an inductive load with a bulk output
 * capacitor and a static load. ngspice runs the transient and the calculator
 * reports the FET and output peaks, the energy burned in the FET, and the
 * voltage and current waveforms. The topology is drawn in the header.
 */

import { errorMessage } from '../../framework/errors.js';
import type { ComputeStateContext } from '../../framework/output.js';
import type { CalcState, CalculatorDefinition } from '../../framework/types.js';
import { unchanged } from '../../framework/unchanged.js';
import { convertUnit } from '../../framework/units.js';
import { createPmosChart } from './pmos-chart.js';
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
import { PMOS_TOPOLOGY_SVG } from './pmos-topology.js';
import { findVector } from './rawfile.js';
import type { RawFile } from './rawfile.js';
import { simulate } from './simulate.js';

/** Runs needing more samples than this are refused before ngspice starts. */
const MAX_SAMPLES = 5_000_000;

/**
 * A validator that complains only about values the user has actually entered;
 * blank fields are reported by the runtime's "needs a value" hint instead.
 */
function aboveZero(
  name: string,
  message: string,
): (state: Readonly<CalcState>) => string | undefined {
  return (state) => {
    const value = state[name];
    if (typeof value === 'number' && Number.isFinite(value) && value <= 0) {
      return message;
    }
    return undefined;
  };
}

/** Validator for a value that may be zero but not negative. */
function notNegative(
  name: string,
  message: string,
): (state: Readonly<CalcState>) => string | undefined {
  return (state) => {
    const value = state[name];
    if (typeof value === 'number' && Number.isFinite(value) && value < 0) {
      return message;
    }
    return undefined;
  };
}

/** Validator for a value that must be below zero, such as a PMOS threshold. */
function belowZero(
  name: string,
  message: string,
): (state: Readonly<CalcState>) => string | undefined {
  return (state) => {
    const value = state[name];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      return message;
    }
    return undefined;
  };
}

/** Reads a positive input, failing with a message fit for the UI. */
function positive(
  state: Readonly<CalcState>,
  name: string,
  label: string,
): number {
  const value = state[name];
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be greater than zero.`);
  }
  return value;
}

/** Reads a finite input that may be zero or negative. */
function finite(
  state: Readonly<CalcState>,
  name: string,
  label: string,
): number {
  const value = state[name];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label} must be a number.`);
  }
  return value;
}

/** Reads a finite input that may be zero but not negative. */
function nonNegative(
  state: Readonly<CalcState>,
  name: string,
  label: string,
): number {
  const value = finite(state, name, label);
  if (value < 0) {
    throw new Error(`${label} cannot be negative.`);
  }
  return value;
}

/** Cross-checks the step against the length once both have values. */
function checkTiming(state: Readonly<CalcState>): string | undefined {
  const step = state['step'];
  const length = state['length'];
  if (typeof step !== 'number' || typeof length !== 'number') {
    return undefined;
  }
  if (step <= 0) {
    return 'The time step must be greater than zero.';
  }
  if (length <= 0) {
    return 'The simulation length must be greater than zero.';
  }
  const stepSeconds = convertUnit(step, 'ns', 's');
  const stopSeconds = convertUnit(length, 'ms', 's');
  if (stepSeconds > stopSeconds) {
    return 'The time step cannot be longer than the simulation.';
  }
  const samples = Math.round(stopSeconds / stepSeconds) + 1;
  if (samples > MAX_SAMPLES) {
    return `That needs ${samples} samples; use a longer time step.`;
  }
  return undefined;
}

/** Draws the run's waveforms, falling back to text if plotting is impossible. */
async function drawGraph(
  context: ComputeStateContext,
  data: RawFile,
): Promise<void> {
  const time = findVector(data, VECTOR_TIME);
  const fetCurrent = findVector(data, VECTOR_FET_CURRENT);
  const sourceVoltage = findVector(data, VECTOR_SOURCE_VOLTAGE);
  const drainVoltage = findVector(data, VECTOR_DRAIN_VOLTAGE);
  const outputVoltage = findVector(data, VECTOR_OUTPUT_VOLTAGE);
  if (
    time === undefined ||
    fetCurrent === undefined ||
    sourceVoltage === undefined ||
    drainVoltage === undefined ||
    outputVoltage === undefined ||
    context.signal.aborted
  ) {
    return;
  }

  const fetVoltage = new Float64Array(sourceVoltage.length);
  for (let index = 0; index < sourceVoltage.length; index += 1) {
    fetVoltage[index] = sourceVoltage[index]! - drainVoltage[index]!;
  }

  try {
    const chart = await createPmosChart({
      time,
      fetCurrent,
      fetVoltage,
      outputVoltage,
    });
    context.display(chart.node, () => chart.dispose());
  } catch (error) {
    context.display(`The graph could not be drawn: ${errorMessage(error)}`);
  }
}

export const pmosInrushTransient: CalculatorDefinition = {
  id: 'pmos-inrush-transient',
  title: 'PMOS Inrush Transient',
  description:
    'Simulates a high-side P-channel MOSFET switching a supply onto an ' +
    'inductive load with a bulk output capacitor. The gate steps from an ' +
    'initial to a final source-referenced voltage behind a gate resistor and ' +
    'gate capacitor, so you can trade switching speed against inrush current. ' +
    'The FET uses the ngspice LEVEL=1 PMOS model with a fixed 1 mm by 1 µm ' +
    'channel. Press Run simulation to plot the FET voltage, FET current, and ' +
    'output capacitor voltage.',
  headerHtml: PMOS_TOPOLOGY_SVG,
  variables: [
    { name: 'supplyHeading', label: 'Supply', kind: 'heading' },
    {
      name: 'sourceVoltage',
      label: 'Supply voltage',
      unit: 'V',
      default: 12,
      description: 'Voltage the PMOS switches onto the load.',
      validate: aboveZero('sourceVoltage', 'Enter a voltage above zero.'),
    },
    {
      name: 'supplyResistance',
      label: 'Supply series resistance',
      unit: 'ohm',
      defaultDisplayUnit: 'mohm',
      default: 0.1,
      description:
        'Resistance between the supply and the PMOS source, such as wiring, ' +
        'a fuse, or a battery internal resistance.',
      validate: aboveZero(
        'supplyResistance',
        'The supply resistance must be greater than zero.',
      ),
    },

    { name: 'mosfetHeading', label: 'P-MOSFET', kind: 'heading' },
    {
      name: 'thresholdVoltage',
      label: 'Threshold voltage VTO',
      unit: 'V',
      default: -2,
      description:
        'Gate-source voltage at which the PMOS begins to conduct. Negative ' +
        'for an enhancement-mode P-channel device.',
      validate: belowZero(
        'thresholdVoltage',
        'The PMOS threshold voltage must be negative.',
      ),
    },
    {
      name: 'transconductance',
      label: 'Transconductance KP',
      unit: 'A/V^2',
      default: 100,
      description:
        'Level-1 transconductance parameter. Drain current rises with the ' +
        'square of the gate overdrive.',
      validate: aboveZero(
        'transconductance',
        'The transconductance must be greater than zero.',
      ),
    },
    {
      name: 'channelLengthModulation',
      label: 'Channel-length modulation LAMBDA',
      unit: 'V^-1',
      default: 0.02,
      description:
        'Output conductance parameter. Larger values raise the on-state ' +
        'current slightly as the drain-source voltage rises.',
      validate: notNegative(
        'channelLengthModulation',
        'The channel-length modulation cannot be negative.',
      ),
    },
    {
      name: 'gateDrainCapacitance',
      label: 'Gate-drain capacitance',
      unit: 'F',
      defaultDisplayUnit: 'pF',
      default: 100e-12,
      description:
        'Miller capacitance from gate to drain. It couples drain movement ' +
        'back into the gate and slows the switching transition.',
      validate: notNegative(
        'gateDrainCapacitance',
        'The gate-drain capacitance cannot be negative.',
      ),
    },
    {
      name: 'drainSourceCapacitance',
      label: 'Drain-source capacitance',
      unit: 'F',
      defaultDisplayUnit: 'pF',
      default: 500e-12,
      description:
        'Output capacitance of the PMOS, from drain to source. It carries ' +
        'current during the gate edge and shapes the turn-on spike.',
      validate: notNegative(
        'drainSourceCapacitance',
        'The drain-source capacitance cannot be negative.',
      ),
    },

    { name: 'gateHeading', label: 'Gate drive', kind: 'heading' },
    {
      name: 'initialGateSourceVoltage',
      label: 'Initial gate-source voltage',
      unit: 'V',
      default: 0,
      description:
        'Gate-source voltage at the start of the run. For an off PMOS use a ' +
        'value at or above the threshold; for a turn-off run use the on-state ' +
        'value.',
    },
    {
      name: 'finalGateSourceVoltage',
      label: 'Final gate-source voltage',
      unit: 'V',
      default: -10,
      description:
        'Gate-source voltage reached after the transition. A more negative ' +
        'value turns the PMOS on harder and faster.',
    },
    {
      name: 'gateResistance',
      label: 'Gate series resistance',
      unit: 'ohm',
      defaultDisplayUnit: 'ohm',
      default: 1000,
      description:
        'Resistance between the gate driver and the gate. Larger values slow ' +
        'the gate edge and reduce the inrush peak.',
      validate: aboveZero(
        'gateResistance',
        'The gate resistance must be greater than zero.',
      ),
    },
    {
      name: 'gateCapacitance',
      label: 'Gate capacitance',
      unit: 'F',
      defaultDisplayUnit: 'nF',
      default: 10e-9,
      description:
        'Capacitance from gate to source added at the gate node. Together ' +
        'with the gate resistance it sets the gate-edge time constant.',
      validate: notNegative(
        'gateCapacitance',
        'The gate capacitance cannot be negative.',
      ),
    },
    {
      name: 'gateDelay',
      label: 'Gate delay',
      unit: 'us',
      unitOptions: ['ns', 'us', 'ms', 's'],
      default: 0,
      description:
        'Time the gate holds its initial voltage before moving. Use a delay ' +
        'to let the load current establish before a turn-off run.',
      validate: notNegative('gateDelay', 'The gate delay cannot be negative.'),
    },
    {
      name: 'gateTransitionTime',
      label: 'Gate transition time',
      unit: 'us',
      unitOptions: ['ns', 'us', 'ms', 's'],
      default: 1,
      description:
        'Time the gate takes to travel linearly from the initial to the final ' +
        'voltage. Zero uses one simulation step.',
      validate: notNegative(
        'gateTransitionTime',
        'The gate transition time cannot be negative.',
      ),
    },

    { name: 'loadHeading', label: 'Load', kind: 'heading' },
    {
      name: 'loadInductance',
      label: 'Load series inductance',
      unit: 'H',
      defaultDisplayUnit: 'uH',
      default: 1e-6,
      description:
        'Inductance between the PMOS drain and the output capacitor, such as ' +
        'a cable or a motor winding.',
      validate: aboveZero(
        'loadInductance',
        'The load inductance must be greater than zero.',
      ),
    },
    {
      name: 'loadCapacitance',
      label: 'Load capacitance',
      unit: 'F',
      defaultDisplayUnit: 'uF',
      default: 100e-6,
      description:
        'Capacitance from the output node to ground. Its initial voltage sets ' +
        'the stored charge the supply must fill.',
      validate: aboveZero(
        'loadCapacitance',
        'The load capacitance must be greater than zero.',
      ),
    },
    {
      name: 'loadResistance',
      label: 'Static load resistance',
      unit: 'ohm',
      default: 10,
      description:
        'Resistance from the output node to ground, standing in for the ' +
        'steady load current after the inrush settles.',
      validate: aboveZero(
        'loadResistance',
        'The static load resistance must be greater than zero.',
      ),
    },
    {
      name: 'initialOutputVoltage',
      label: 'Initial output voltage',
      unit: 'V',
      default: 0,
      description:
        'Output capacitor voltage at the start of the run. Zero models a ' +
        'cold start; a positive value models a pre-charged load.',
    },

    { name: 'simulationHeading', label: 'Simulation', kind: 'heading' },
    {
      name: 'step',
      label: 'Time step',
      unit: 'ns',
      unitOptions: ['ns', 'us', 'ms', 's'],
      default: 50,
      description:
        'Spacing ngspice uses for the stored samples. Smaller steps resolve ' +
        'the gate edge and drain ringing more faithfully but run slower.',
      validate: checkTiming,
    },
    {
      name: 'length',
      label: 'Simulation length',
      unit: 'ms',
      unitOptions: ['ns', 'us', 'ms', 's'],
      default: 5,
      description: 'How much time the simulation covers.',
    },

    { name: 'resultsHeading', label: 'Results', kind: 'heading' },
    {
      name: 'peakFetCurrent',
      label: 'Peak FET current',
      unit: 'A',
      editable: false,
      description: 'Largest magnitude of the drain current.',
      computable: () => unchanged(),
    },
    {
      name: 'peakFetVoltage',
      label: 'Peak FET voltage',
      unit: 'V',
      editable: false,
      description: 'Largest magnitude of the source-drain voltage.',
      computable: () => unchanged(),
    },
    {
      name: 'peakOutputVoltage',
      label: 'Peak output voltage',
      unit: 'V',
      editable: false,
      description: 'Largest magnitude of the output capacitor voltage.',
      computable: () => unchanged(),
    },
    {
      name: 'energyFet',
      label: 'Energy in the FET',
      unit: 'J',
      editable: false,
      description:
        'Instantaneous drain current times source-drain voltage, integrated ' +
        'over the run.',
      computable: () => unchanged(),
    },
  ],
  async computeState(state, context) {
    const thresholdVoltage = finite(
      state,
      'thresholdVoltage',
      'The threshold voltage',
    );
    if (thresholdVoltage >= 0) {
      throw new Error('The PMOS threshold voltage must be negative.');
    }

    const circuit: PmosInrushCircuit = {
      sourceVoltage: positive(state, 'sourceVoltage', 'The supply voltage'),
      supplyResistance: positive(
        state,
        'supplyResistance',
        'The supply resistance',
      ),
      thresholdVoltage,
      transconductance: positive(
        state,
        'transconductance',
        'The transconductance',
      ),
      channelLengthModulation: nonNegative(
        state,
        'channelLengthModulation',
        'The channel-length modulation',
      ),
      gateDrainCapacitance: nonNegative(
        state,
        'gateDrainCapacitance',
        'The gate-drain capacitance',
      ),
      drainSourceCapacitance: nonNegative(
        state,
        'drainSourceCapacitance',
        'The drain-source capacitance',
      ),
      initialGateSourceVoltage: finite(
        state,
        'initialGateSourceVoltage',
        'The initial gate-source voltage',
      ),
      finalGateSourceVoltage: finite(
        state,
        'finalGateSourceVoltage',
        'The final gate-source voltage',
      ),
      gateResistance: positive(state, 'gateResistance', 'The gate resistance'),
      gateCapacitance: nonNegative(
        state,
        'gateCapacitance',
        'The gate capacitance',
      ),
      gateDelay: convertUnit(
        nonNegative(state, 'gateDelay', 'The gate delay'),
        'us',
        's',
      ),
      gateTransitionTime: convertUnit(
        nonNegative(state, 'gateTransitionTime', 'The gate transition time'),
        'us',
        's',
      ),
      loadInductance: positive(state, 'loadInductance', 'The load inductance'),
      loadCapacitance: positive(
        state,
        'loadCapacitance',
        'The load capacitance',
      ),
      loadResistance: positive(
        state,
        'loadResistance',
        'The static load resistance',
      ),
      initialOutputVoltage: finite(
        state,
        'initialOutputVoltage',
        'The initial output voltage',
      ),
    };
    const analysis = {
      step: convertUnit(positive(state, 'step', 'The time step'), 'ns', 's'),
      stop: convertUnit(
        positive(state, 'length', 'The simulation length'),
        'ms',
        's',
      ),
    };

    const netlist = buildPmosNetlist(circuit, analysis);
    const data = await simulate(netlist, context.signal);
    const metrics = computePmosMetrics(data);
    await drawGraph(context, data);

    return { ...state, ...metrics };
  },
};
