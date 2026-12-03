import { describe, expect, it } from 'vitest';
import { CalculatorRuntime } from '../../framework/runtime.js';
import { TableRegistry } from '../../framework/tables.js';
import { assertCalculatorTests } from '../../framework/testing.js';
import { batteryTypesTable } from '../../models/battery-types.js';
import { commonBatteriesTable } from '../../models/common-batteries.js';
import { batteryStateOfCharge } from './battery-state-of-charge.js';

const tables = new TableRegistry([batteryTypesTable, commonBatteriesTable]);

function runtime(): CalculatorRuntime {
  return new CalculatorRuntime(batteryStateOfCharge, tables);
}

describe('battery state of charge', () => {
  it('passes its test cases', () => {
    assertCalculatorTests(batteryStateOfCharge, { tables });
  });

  it('reports what it still needs before a voltage is entered', () => {
    const rt = runtime();
    rt.setSelection('commonBattery', '18650');
    expect(rt.isMissing('soc')).toBe(true);
    expect(rt.missingLabel('soc')).toContain('Pack voltage');
  });

  it('fills chemistry, cells, and current from a common battery', () => {
    const rt = runtime();
    rt.setSelection('commonBattery', 'lifepo4-12v-100ah');
    expect(rt.state['chemistry']).toBe('lifepo4');
    expect(rt.state['cells']).toBe(4);
    expect(rt.errors).toEqual([]);
  });

  it('computes a pack voltage from the charge', () => {
    const rt = runtime();
    rt.setSelection('commonBattery', '18650');
    rt.setDisplayText('soc', '25');
    expect(rt.state['packVoltage']).toBeCloseTo(3.55, 6);
  });

  it('divides a pack voltage by the cell count', () => {
    const rt = runtime();
    rt.setSelection('commonBattery', 'lifepo4-12v-100ah');
    rt.setDisplayText('packVoltage', '11.696');
    expect(rt.state['soc']).toBeCloseTo(75, 6);
  });

  it('keeps the cell count when a custom chemistry clears the common battery', () => {
    const rt = runtime();
    rt.setSelection('commonBattery', 'nine-volt');
    rt.setSelection('chemistry', 'nimh');
    expect(rt.state['chemistry']).toBe('nimh');
    expect(rt.state['commonBattery']).toBeNull();
    // The cell count from the cleared common battery stays custom.
    expect(rt.state['cells']).toBe(6);
  });

  it('does not select a common battery from the cell count alone', () => {
    const rt = runtime();
    rt.setDisplayText('cells', '4');
    expect(rt.state['commonBattery']).toBeNull();
    expect(rt.state['chemistry']).toBeNull();
  });

  it('keeps the cell count when a custom chemistry is chosen', () => {
    const rt = runtime();
    rt.setDisplayText('cells', '4');
    rt.setSelection('chemistry', 'nimh');
    expect(rt.state['chemistry']).toBe('nimh');
    expect(rt.state['commonBattery']).toBeNull();
    expect(rt.state['cells']).toBe(4);
  });

  it('keeps a chosen chemistry when a cell count is entered', () => {
    const rt = runtime();
    rt.setSelection('chemistry', 'lifepo4');
    rt.setDisplayText('cells', '');
    expect(rt.state['cells']).toBeNull();
    rt.setDisplayText('cells', '1');
    expect(rt.state['chemistry']).toBe('lifepo4');
    expect(rt.state['cells']).toBe(1);
  });

  it('selects a common battery when the chemistry and cell count match a row', () => {
    const rt = runtime();
    rt.setSelection('chemistry', 'lifepo4');
    rt.setDisplayText('cells', '4');
    expect(rt.state['commonBattery']).toBe('lifepo4-12v-100ah');
  });

  it('does not select a common battery when several rows match', () => {
    const rt = runtime();
    rt.setSelection('chemistry', 'alkaline');
    expect(rt.state['cells']).toBe(1);
    expect(rt.state['commonBattery']).toBeNull();
  });

  it('keeps linked values when the common battery is cleared', () => {
    const rt = runtime();
    rt.setSelection('commonBattery', 'lifepo4-12v-100ah');
    rt.setSelection('commonBattery', '');
    expect(rt.state['commonBattery']).toBeNull();
    expect(rt.state['chemistry']).toBe('lifepo4');
    expect(rt.state['cells']).toBe(4);
  });

  it('offers every chemistry to the chemistry select', () => {
    const rt = runtime();
    expect(rt.tableChoices('chemistry').map((choice) => choice.key)).toEqual(
      batteryTypesTable.rows.map((row) => row['id']),
    );
  });

  it('restores a saved state', () => {
    const rt = runtime();
    rt.loadState({
      commonBattery: '18650',
      chemistry: 'li-ion-nmc',
      cells: 1,
      temperature: 25,
      soc: 50,
      packVoltage: 3.7,
    });
    expect(rt.state['chemistry']).toBe('li-ion-nmc');
  });
});
