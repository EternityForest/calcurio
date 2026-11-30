// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { VariableField } from './variable-field.js';
import type {
  FieldModel,
  NumberFieldModel,
  TableSelectFieldModel,
} from './variable-field.js';

function fieldModel(
  overrides: Partial<NumberFieldModel> = {},
): NumberFieldModel {
  return {
    kind: 'number',
    name: 'voltage',
    label: 'Voltage',
    description: 'Potential difference.',
    value: '12',
    placeholder: 'Needs current',
    unit: 'mV',
    unitChoices: ['mV', 'V'],
    editable: true,
    computable: true,
    pinned: false,
    plottable: true,
    issues: [],
    ...overrides,
  };
}

async function mount(model: FieldModel): Promise<VariableField> {
  const field = new VariableField();
  field.model = model;
  document.body.append(field);
  await field.updateComplete;
  return field;
}

function selectModel(
  overrides: Partial<TableSelectFieldModel> = {},
): TableSelectFieldModel {
  return {
    kind: 'tableSelect',
    name: 'material',
    label: 'Material',
    description: 'Chosen material.',
    value: '',
    choices: [
      { key: 'copper', label: 'Copper' },
      { key: 'silver', label: 'Silver' },
    ],
    editable: true,
    computable: false,
    pinned: false,
    issues: [],
    ...overrides,
  };
}

function inputOf(field: VariableField): HTMLInputElement {
  const input = field.querySelector<HTMLInputElement>('input.calc-value-input');
  if (input === null) {
    throw new Error('Missing value input.');
  }
  return input;
}

function selectOf(field: VariableField): HTMLSelectElement {
  const select = field.querySelector<HTMLSelectElement>('select');
  if (select === null) {
    throw new Error('Missing unit selector.');
  }
  return select;
}

describe('VariableField', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
  });

  it('renders the label, value, units, and Calculate button', async () => {
    const field = await mount(fieldModel());
    expect(field.textContent).toContain('Voltage');
    expect(field.textContent).toContain('Potential difference.');
    expect(inputOf(field).value).toBe('12');
    expect(inputOf(field).readOnly).toBe(false);
    expect(selectOf(field).value).toBe('mV');
    expect(selectOf(field).options).toHaveLength(2);
    expect(field.querySelector('button.calc-calculate')).not.toBeNull();
  });

  it('hides Calculate for non-computable variables', async () => {
    const field = await mount(fieldModel({ computable: false }));
    expect(field.querySelector('button.calc-calculate')).toBeNull();
  });

  it('marks read-only fields', async () => {
    const field = await mount(fieldModel({ editable: false }));
    expect(inputOf(field).readOnly).toBe(true);
  });

  it('shows the placeholder and pinned badge', async () => {
    const field = await mount(fieldModel({ value: '', pinned: true }));
    expect(inputOf(field).placeholder).toBe('Needs current');
    expect(field.textContent).toContain('input');
  });

  it('commits on change', async () => {
    const field = await mount(fieldModel());
    const onCommit = vi.fn(() => ({ ok: true }));
    field.onCommit = onCommit;
    const input = inputOf(field);
    input.value = '24';
    input.dispatchEvent(new Event('change'));
    expect(onCommit).toHaveBeenCalledWith('24');
  });

  it('debounces commits while typing', async () => {
    vi.useFakeTimers();
    const field = await mount(fieldModel());
    const onCommit = vi.fn(() => ({ ok: true }));
    field.onCommit = onCommit;
    const input = inputOf(field);
    input.value = '24';
    input.dispatchEvent(new Event('input'));
    expect(onCommit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(250);
    expect(onCommit).toHaveBeenCalledWith('24');
  });

  it('shows a local error when a commit is rejected', async () => {
    const field = await mount(fieldModel());
    field.onCommit = () => ({ ok: false, message: 'Bad value.' });
    const input = inputOf(field);
    input.value = 'nope';
    input.dispatchEvent(new Event('change'));
    await field.updateComplete;
    expect(field.textContent).toContain('Bad value.');
  });

  it('reports unit changes', async () => {
    const field = await mount(fieldModel());
    const onUnitChange = vi.fn();
    field.onUnitChange = onUnitChange;
    const select = selectOf(field);
    select.value = 'V';
    select.dispatchEvent(new Event('change'));
    expect(onUnitChange).toHaveBeenCalledWith('V');
  });

  it('keeps the unit selector and value in sync when the model changes unit', async () => {
    const field = await mount(fieldModel());
    field.model = fieldModel({ unit: 'V', value: '0.012' });
    await field.updateComplete;
    expect(selectOf(field).value).toBe('V');
    expect(inputOf(field).value).toBe('0.012');
  });

  it('refreshes a focused value when the display unit changes', async () => {
    const field = await mount(fieldModel());
    const input = inputOf(field);
    input.focus();
    expect(document.activeElement).toBe(input);

    field.model = fieldModel({ unit: 'V', value: '0.012' });
    await field.updateComplete;

    expect(selectOf(field).value).toBe('V');
    expect(input.value).toBe('0.012');
  });

  it('leaves a focused value alone when only its amount changes', async () => {
    const field = await mount(fieldModel());
    const input = inputOf(field);
    input.focus();
    input.value = '13';

    field.model = fieldModel({ value: '99' });
    await field.updateComplete;

    expect(input.value).toBe('13');
  });

  it('calculates after committing the current text', async () => {
    const field = await mount(fieldModel());
    const onCommit = vi.fn(() => ({ ok: true }));
    const onCalculate = vi.fn();
    field.onCommit = onCommit;
    field.onCalculate = onCalculate;
    const button = field.querySelector<HTMLButtonElement>(
      'button.calc-calculate',
    );
    if (button === null) {
      throw new Error('Missing Calculate button.');
    }
    button.click();
    expect(onCommit).toHaveBeenCalled();
    expect(onCalculate).toHaveBeenCalled();
  });

  it('does not calculate when the commit fails', async () => {
    const field = await mount(fieldModel());
    const onCalculate = vi.fn();
    field.onCommit = () => ({ ok: false, message: 'Bad value.' });
    field.onCalculate = onCalculate;
    const button = field.querySelector<HTMLButtonElement>(
      'button.calc-calculate',
    );
    if (button === null) {
      throw new Error('Missing Calculate button.');
    }
    button.click();
    expect(onCalculate).not.toHaveBeenCalled();
  });

  it('renders the Plot button for plottable fields', async () => {
    const field = await mount(fieldModel());
    expect(field.querySelector('button.calc-plot')).not.toBeNull();
  });

  it('hides the Plot button for non-plottable fields', async () => {
    const field = await mount(fieldModel({ plottable: false }));
    expect(field.querySelector('button.calc-plot')).toBeNull();
  });

  it('commits before plotting', async () => {
    const field = await mount(fieldModel());
    const onCommit = vi.fn(() => ({ ok: true }));
    const onPlot = vi.fn();
    field.onCommit = onCommit;
    field.onPlot = onPlot;
    const button = field.querySelector<HTMLButtonElement>('button.calc-plot');
    if (button === null) {
      throw new Error('Missing Plot button.');
    }
    button.click();
    expect(onCommit).toHaveBeenCalledWith('12');
    expect(onPlot).toHaveBeenCalled();
  });

  it('does not plot when the commit fails', async () => {
    const field = await mount(fieldModel());
    const onPlot = vi.fn();
    field.onCommit = () => ({ ok: false, message: 'Bad value.' });
    field.onPlot = onPlot;
    const button = field.querySelector<HTMLButtonElement>('button.calc-plot');
    if (button === null) {
      throw new Error('Missing Plot button.');
    }
    button.click();
    expect(onPlot).not.toHaveBeenCalled();
  });

  it('renders the Find closest button when the model offers one', async () => {
    const field = await mount(selectModel({ findClosest: true }));
    const button = field.querySelector<HTMLButtonElement>(
      'button.calc-find-closest',
    );
    expect(button).not.toBeNull();
    expect(button?.textContent?.trim()).toBe('Find closest');
  });

  it('hides the Find closest button when the model does not offer one', async () => {
    const field = await mount(selectModel());
    expect(field.querySelector('button.calc-find-closest')).toBeNull();
  });

  it('calls onFindClosest when the Find closest button is clicked', async () => {
    const field = await mount(selectModel({ findClosest: true }));
    const onFindClosest = vi.fn();
    field.onFindClosest = onFindClosest;
    const button = field.querySelector<HTMLButtonElement>(
      'button.calc-find-closest',
    );
    if (button === null) {
      throw new Error('Missing Find closest button.');
    }
    button.click();
    expect(onFindClosest).toHaveBeenCalledTimes(1);
  });
});
