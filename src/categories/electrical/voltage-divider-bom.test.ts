// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { CalculatorRuntime } from '../../framework/runtime.js';
import { assertCalculatorTests } from '../../framework/testing.js';
import {
  isHeadingVariable,
  isTableSelectVariable,
} from '../../framework/types.js';
import { isUnchanged } from '../../framework/unchanged.js';
import { voltageDividerBom } from './voltage-divider-bom.js';

/** Text of a display item, whether it is a node or a plain string. */
function textOf(content: Node | string): string {
  return typeof content === 'string' ? content : (content.textContent ?? '');
}

/** The single table rendered by a successful run. */
function findTable(runtime: CalculatorRuntime): HTMLTableElement {
  for (const item of runtime.outputDisplay) {
    if (typeof item.content === 'string') {
      continue;
    }
    if (item.content instanceof HTMLTableElement) {
      return item.content;
    }
    const table = (item.content as HTMLElement).querySelector('table');
    if (table instanceof HTMLTableElement) {
      return table;
    }
  }
  throw new Error('No results table was displayed.');
}

describe('voltage divider BOM optimizer', () => {
  it('has a stable identity and a state-level solver', () => {
    expect(voltageDividerBom.id).toBe('voltage-divider-bom');
    expect(voltageDividerBom.title).toBe('Voltage divider BOM optimizer');
    expect(voltageDividerBom.computeState).toBeTypeOf('function');
  });

  it('starts with two dividers at their default targets', () => {
    const runtime = new CalculatorRuntime(voltageDividerBom);
    expect(runtime.state['impedance_1']).toBe(1000_000);
    expect(runtime.state['vin_1']).toBe(5);
    expect(runtime.state['vout_1']).toBe(2.5);
    expect(runtime.state['impedanceTolerance_1']).toBe(0.5);
    expect(runtime.state['ratioTolerance_1']).toBe(0.01);
    expect(runtime.state['impedance_2']).toBe(1000_000);
    expect(runtime.state['impedance_3']).toBeUndefined();
  });

  it('rebuilds its inputs when the divider count changes', () => {
    const runtime = new CalculatorRuntime(voltageDividerBom);
    runtime.setConfig({ nDividers: 3 });

    expect(runtime.state['impedance_3']).toBe(1000_000);
    expect(runtime.variables.some((v) => v.name === 'ratio_3')).toBe(true);

    runtime.setConfig({ nDividers: 1 });
    expect(runtime.variables.some((v) => v.name === 'impedance_2')).toBe(false);
  });

  it('can run without headings holding a value', () => {
    const runtime = new CalculatorRuntime(voltageDividerBom);
    expect(runtime.canRunComputeState()).toBe(true);
  });

  it('leaves every computable variable unchanged by design', () => {
    const computable = voltageDividerBom.variables.flatMap((variable) =>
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

  it('passes its definition test suite', () => {
    expect(() => assertCalculatorTests(voltageDividerBom)).not.toThrow();
  });

  it('rejects an output at or above the input', () => {
    const runtime = new CalculatorRuntime(voltageDividerBom);
    runtime.setDisplayText('vout_1', '5');

    expect(runtime.validationIssues.map((issue) => issue.message)).toContain(
      'The output voltage must be below the input voltage.',
    );
  });

  it('rejects a tolerance above 100%', () => {
    const runtime = new CalculatorRuntime(voltageDividerBom);
    runtime.setDisplayText('ratioTolerance_1', '150');

    expect(runtime.validationIssues.map((issue) => issue.message)).toContain(
      'Tolerances must be above 0 and at most 100%.',
    );
  });

  it('fills each ratio from the best solution', async () => {
    const runtime = new CalculatorRuntime(voltageDividerBom);
    await runtime.computeState();

    expect(runtime.errors).toEqual([]);
    const ratio = runtime.state['ratio_1'];
    expect(typeof ratio).toBe('number');
    expect(Math.abs((ratio as number) - 0.5)).toBeLessThan(0.01);
  });

  it('renders a ranked table with one row per solution', async () => {
    const runtime = new CalculatorRuntime(voltageDividerBom);
    await runtime.computeState();

    const table = findTable(runtime);
    const header = [...table.querySelectorAll('thead th')].map(textOf);
    expect(header[0]).toBe('#');
    expect(header).toEqual(
      expect.arrayContaining(['E3', 'E6', 'E12', 'E24', 'Unique']),
    );

    const rows = table.querySelectorAll('tbody tr');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(100);

    const firstCells = [...(rows[0]?.querySelectorAll('td') ?? [])];
    expect(firstCells[0]?.textContent).toBe('1');
  });

  it('explains a target no E24 pair can meet', async () => {
    const runtime = new CalculatorRuntime(voltageDividerBom);
    runtime.setDisplayText('impedance_1', '1000000000');
    runtime.setDisplayText('ratioTolerance_1', '0.001');
    await runtime.computeState();

    const text = runtime.outputDisplay
      .map((item) => textOf(item.content))
      .join(' ');
    expect(text).toContain('No dividers found');
    expect(text).toContain('divider 1');
  });

  it('reports invalid input in the output area', async () => {
    const runtime = new CalculatorRuntime(voltageDividerBom);
    runtime.setDisplayText('vout_1', '6');
    await runtime.computeState();

    const text = runtime.outputDisplay
      .map((item) => textOf(item.content))
      .join(' ');
    expect(text).toContain('below its input voltage');
  });
});
