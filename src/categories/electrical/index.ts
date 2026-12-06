import type {
  CalculatorDefinition,
  TableSource,
  GuidebookDefinition,
} from '../../framework/types.js';
import { airCoreInductorCircular } from './air-core-inductor-circular.js';
import { airCoreInductorRectangular } from './air-core-inductor-rectangular.js';
import { ampHoursTimeAmps } from './amp-hours-time-amps.js';
import { batteryStateOfCharge } from './battery-state-of-charge.js';
import { dielectricsTable } from './dielectrics.js';
import { parallelPlateCapacitor } from './parallel-plate-capacitor.js';
import { batteryTypesTable } from '../../models/battery-types.js';
import { boostConverterRipple } from './boost-converter-ripple.js';
import { buckConverterRipple } from './buck-converter-ripple.js';
import { capacitorStoredEnergy } from './capacitor-stored-energy.js';
import { commonBatteriesTable } from '../../models/common-batteries.js';
import { capacitorTypesTable } from '../../models/capacitor-types.js';
import { energyWattsTime } from './energy-watts-time.js';
import { inductorStoredEnergy } from './inductor-stored-energy.js';
import { inductorTypesTable } from '../../models/inductor-types.js';
import { capacitanceAtDcBias } from './capacitance-at-dc-bias.js';
import { capacitorImpedance } from './capacitor-impedance.js';
import { capacitorParallel } from './capacitor-parallel.js';
import { eSeriesCapacitors, eSeriesResistors } from './e-series.js';
import { friis } from './friis.js';
import { highPassRlc } from './high-pass-rlc.js';
import { inductanceAtBias } from './inductance-at-bias.js';
import { inductorImpedance } from './inductor-impedance.js';
import { inrushTransient } from '../spice/inrush.js';
import { pmosInrushTransient } from '../spice/pmos-inrush.js';
import { lowPassRlc } from './low-pass-rlc.js';
import { ohmsLaw } from './ohms-law.js';
import { pcbTraceResistance } from './pcb-trace-resistance.js';
import { resistorParallel } from './resistor-parallel.js';
import { voltageDivider } from './voltage-divider.js';
import { voltageDividerBom } from './voltage-divider-bom.js';
import { voltageDividerDesigner } from './voltage-divider-designer.js';
import { wireGaugeTable } from './wire-gauge.js';
import { wireMetalsTable } from './wire-metals.js';
import { wireResistance } from './wire-resistance.js';

export const tables: readonly TableSource[] = [
  inductorTypesTable,
  capacitorTypesTable,
  eSeriesResistors,
  eSeriesCapacitors,
  wireGaugeTable,
  wireMetalsTable,
  dielectricsTable,
  batteryTypesTable,
  commonBatteriesTable,
];

/** Tags definitions with the section heading they appear under. */
function inSection(
  section: string,
  definitions: readonly CalculatorDefinition[],
): readonly CalculatorDefinition[] {
  return definitions.map((definition) => ({ ...definition, section }));
}

export const calculators: readonly CalculatorDefinition[] = [
  ...inSection('Fundamentals', [
    ohmsLaw,
    voltageDivider,
    voltageDividerDesigner,
    voltageDividerBom,
    resistorParallel,
    capacitorParallel,
    parallelPlateCapacitor,
  ]),
  ...inSection('Filters & impedance', [
    lowPassRlc,
    highPassRlc,
    inductorImpedance,
    capacitorImpedance,
  ]),
  ...inSection('Components', [
    inductanceAtBias,
    capacitanceAtDcBias,
    capacitorStoredEnergy,
    inductorStoredEnergy,
    airCoreInductorCircular,
    airCoreInductorRectangular,
  ]),
  ...inSection('Power converters', [buckConverterRipple, boostConverterRipple]),
  ...inSection('Wiring & PCB', [pcbTraceResistance, wireResistance]),
  ...inSection('Batteries & energy', [
    ampHoursTimeAmps,
    energyWattsTime,
    batteryStateOfCharge,
  ]),
  ...inSection('RF', [friis]),
  ...inSection('SPICE', [inrushTransient, pmosInrushTransient]),
];

export const guidebooks: readonly GuidebookDefinition[] = [
  {
    id: 'schematic-symbols',
    title: 'Schematic Symbols',
    description: 'Circuit Symbols',
    section: 'Reference',
    source: 'guidebooks/electronics/symbols/index.md',
  },
];
