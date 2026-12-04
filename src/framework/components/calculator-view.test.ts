// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { BookmarkStore } from '../bookmarks.js';
import type { KeyValueStorage } from '../bookmarks.js';
import { missing } from '../missing.js';
import { CalculatorRuntime } from '../runtime.js';
import { TableRegistry } from '../tables.js';
import type {
  CalculatorDefinition,
  CalculatorLinkAction,
  TableDefinition,
} from '../types.js';
import { unchanged } from '../unchanged.js';
import { CalculatorView } from './calculator-view.js';
import { BookmarksDialog } from './bookmarks-dialog.js';
import { GraphDialog } from './graph-dialog.js';

class MemoryStorage implements KeyValueStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

function doublingDefinition(): CalculatorDefinition {
  return {
    id: 'doubling',
    title: 'Doubling',
    description: 'Doubles a value.',
    variables: [
      {
        name: 'a',
        label: 'A',
        unit: 'V',
        computable: (state) =>
          state['b'] === null ? missing(['b']) : (state['b'] as number) * 2,
      },
      {
        name: 'b',
        label: 'B',
        unit: 'V',
        computable: (state) =>
          state['a'] === null ? missing(['a']) : (state['a'] as number) / 2,
      },
    ],
  };
}

function cycleDefinition(): CalculatorDefinition {
  return {
    id: 'cycle',
    title: 'Cycle',
    variables: [
      {
        name: 'a',
        label: 'A',
        unit: 'V',
        computable: (state) =>
          (state['b'] === null ? 0 : (state['b'] as number)) + 1,
      },
      {
        name: 'b',
        label: 'B',
        unit: 'V',
        computable: (state) =>
          (state['a'] === null ? 0 : (state['a'] as number)) + 1,
      },
    ],
  };
}

function wiredDefinition(): CalculatorDefinition {
  return {
    id: 'wired',
    title: 'Wired',
    variables: [
      { name: 'a', label: 'A', unit: 'V' },
      { name: 'b', label: 'B', unit: 'V', takeFrom: 'a' },
    ],
  };
}

async function mount(
  runtime: CalculatorRuntime,
  bookmarks: BookmarkStore | null,
  onNavigate?: (action: CalculatorLinkAction) => void,
): Promise<CalculatorView> {
  const view = new CalculatorView();
  view.runtime = runtime;
  view.globalId = 'basic.doubling';
  view.bookmarks = bookmarks;
  if (onNavigate !== undefined) {
    view.onNavigate = onNavigate;
  }
  document.body.append(view);
  await view.updateComplete;
  return view;
}

describe('CalculatorView', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('renders the title, description, and one field per variable', async () => {
    const view = await mount(new CalculatorRuntime(doublingDefinition()), null);
    expect(view.textContent).toContain('Doubling');
    expect(view.textContent).toContain('Doubles a value.');
    expect(view.querySelectorAll('calc-variable-field')).toHaveLength(2);
  });

  it('marks a wired field without showing where it comes from', async () => {
    const view = await mount(new CalculatorRuntime(wiredDefinition()), null);
    const field = view.querySelector('[data-variable="b"]');
    expect(field?.classList.contains('highlight')).toBe(true);
    expect(view.textContent).not.toContain('Taken from');
  });

  it('renders compute errors', async () => {
    const view = await mount(new CalculatorRuntime(cycleDefinition()), null);
    expect(view.textContent).toContain('did not settle');
  });

  it('disables bookmarks without a store', async () => {
    const view = await mount(new CalculatorRuntime(doublingDefinition()), null);
    const button = view.querySelector<HTMLButtonElement>(
      '[data-testid="open-bookmarks"]',
    );
    expect(button?.disabled).toBe(true);
  });

  it('opens the bookmarks dialog', async () => {
    const view = await mount(
      new CalculatorRuntime(doublingDefinition()),
      new BookmarkStore(new MemoryStorage()),
    );
    const button = view.querySelector<HTMLButtonElement>(
      '[data-testid="open-bookmarks"]',
    );
    const dialog = view.querySelector<BookmarksDialog>('calc-bookmarks-dialog');
    if (button === null || dialog === null) {
      throw new Error('Missing bookmarks controls.');
    }
    button.click();
    await dialog.updateComplete;
    expect(dialog.querySelector('dialog')?.open).toBe(true);
  });

  it('opens the graph dialog from a plot button', async () => {
    const view = await mount(new CalculatorRuntime(doublingDefinition()), null);
    const button = view.querySelector<HTMLButtonElement>(
      '[data-testid="plot-a"]',
    );
    const dialog = view.querySelector<GraphDialog>('calc-graph-dialog');
    if (button === null || dialog === null) {
      throw new Error('Missing graph controls.');
    }
    button.click();
    await dialog.updateComplete;
    expect(dialog.querySelector('dialog')?.open).toBe(true);
  });

  it('reports a loaded bookmark', async () => {
    const view = await mount(
      new CalculatorRuntime(doublingDefinition()),
      new BookmarkStore(new MemoryStorage()),
    );
    const dialog = view.querySelector<BookmarksDialog>('calc-bookmarks-dialog');
    if (dialog === null) {
      throw new Error('Missing bookmarks dialog.');
    }
    dialog.dispatchEvent(
      new CustomEvent<string>('bookmark-loaded', {
        detail: 'Saved state',
        bubbles: true,
        composed: true,
      }),
    );
    await view.updateComplete;
    expect(view.textContent).toContain('Loaded "Saved state".');
  });

  it('requires a second click to reset', async () => {
    const runtime = new CalculatorRuntime(doublingDefinition());
    runtime.setDisplayText('a', '2');
    const view = await mount(runtime, null);
    const reset = vi.spyOn(runtime, 'reset');
    const button = view.querySelector<HTMLButtonElement>(
      '[data-testid="reset"]',
    );
    if (button === null) {
      throw new Error('Missing reset button.');
    }

    button.click();
    await view.updateComplete;
    expect(reset).not.toHaveBeenCalled();
    expect(view.textContent).toContain('Press Reset again');

    button.click();
    await view.updateComplete;
    expect(reset).toHaveBeenCalledTimes(1);
    expect(view.textContent).toContain('Calculator reset.');
  });

  it('updates when the runtime changes', async () => {
    const runtime = new CalculatorRuntime(doublingDefinition());
    const view = await mount(runtime, null);
    runtime.setDisplayText('a', '2');
    await view.updateComplete;
    const input = view.querySelector<HTMLInputElement>(
      '[data-testid="value-b"]',
    );
    expect(input?.value).toBe('1');
  });

  it('hides Calculate button for non-editable computable variables', async () => {
    const definition: CalculatorDefinition = {
      id: 'readonly-computable',
      title: 'Read only computable',
      variables: [
        { name: 'input', label: 'Input', unit: 'V' },
        {
          name: 'output',
          label: 'Output',
          unit: 'V',
          editable: false,
          computable: (state) =>
            state['input'] === null
              ? missing(['input'])
              : (state['input'] as number) * 2,
        },
      ],
    };
    const runtime = new CalculatorRuntime(definition);
    const view = await mount(runtime, null);
    expect(view.querySelector('[data-testid="calculate-output"]')).toBeNull();
  });

  it('hides pinned badge for non-editable variables', async () => {
    // Chain: 'a' -> 'b' -> 'output' where 'output' is editable:false.
    // After setting 'a', both 'b' and 'output' get computed.
    // Calculating 'b' will pin 'output' (non-null value, not being calculated).
    const definition: CalculatorDefinition = {
      id: 'readonly-pinned',
      title: 'Read only pinned',
      variables: [
        { name: 'a', label: 'A', unit: 'V' },
        {
          name: 'b',
          label: 'B',
          unit: 'V',
          computable: (state) =>
            state['a'] === null ? missing(['a']) : (state['a'] as number) * 2,
        },
        {
          name: 'output',
          label: 'Output',
          unit: 'V',
          editable: false,
          computable: (state) =>
            state['b'] === null ? missing(['b']) : (state['b'] as number) + 1,
        },
      ],
    };
    const runtime = new CalculatorRuntime(definition);
    // Set 'a', which triggers auto-compute of 'b' then 'output'.
    runtime.setDisplayText('a', '5');
    // Now calculate 'b' to pin 'output' (non-null, not being calculated).
    runtime.calculate('b');
    expect(runtime.isPinned('output')).toBe(true);
    const view = await mount(runtime, null);
    // The pinned badge should NOT show for non-editable variables
    expect(view.textContent).not.toContain('Held fixed by the user');
  });
});

function computeStateDefinition(
  computeState: NonNullable<CalculatorDefinition['computeState']>,
): CalculatorDefinition {
  return {
    id: 'compute-state',
    title: 'Compute state',
    variables: [
      { name: 'a', label: 'A', unit: 'V' },
      { name: 'b', label: 'B', unit: 'V' },
      { name: 'sum', label: 'Sum', unit: 'V', computable: () => unchanged() },
    ],
    computeState,
  };
}

function sampleTable(): TableDefinition {
  return {
    id: 'materials',
    title: 'Materials',
    keyColumn: 'id',
    labelColumn: 'name',
    columns: [
      { key: 'id', label: 'Id', kind: 'text' },
      { key: 'name', label: 'Name', kind: 'text' },
    ],
    rows: [
      { id: 'air', name: 'Air' },
      { id: 'iron', name: 'Iron' },
    ],
  };
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function requireButton(
  view: CalculatorView,
  testId: string,
): HTMLButtonElement {
  const button = view.querySelector<HTMLButtonElement>(
    `[data-testid="${testId}"]`,
  );
  if (button === null) {
    throw new Error(`Missing ${testId} button.`);
  }
  return button;
}

function readyRuntime(
  computeState: NonNullable<CalculatorDefinition['computeState']>,
): CalculatorRuntime {
  const runtime = new CalculatorRuntime(computeStateDefinition(computeState));
  runtime.setDisplayText('a', '1');
  runtime.setDisplayText('b', '2');
  return runtime;
}

describe('CalculatorView computeState', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('hides calculate and plot controls in computeState mode', async () => {
    const view = await mount(
      readyRuntime((state) => ({ ...state })),
      null,
    );
    expect(view.querySelectorAll('calc-variable-field')).toHaveLength(3);
    expect(view.querySelector('[data-testid="plot-a"]')).toBeNull();
    expect(view.querySelector('[data-testid="calculate-a"]')).toBeNull();
    expect(view.querySelector('[data-testid="run"]')).not.toBeNull();
    expect(requireButton(view, 'cancel').disabled).toBe(true);
  });

  it('keeps a table select editable in computeState mode', async () => {
    const runtime = new CalculatorRuntime(
      {
        id: 'compute-state-select',
        title: 'Compute state select',
        variables: [
          { name: 'a', label: 'A', unit: 'V' },
          { name: 'material', label: 'Material', table: 'materials' },
          {
            name: 'sum',
            label: 'Sum',
            unit: 'V',
            computable: () => unchanged(),
          },
        ],
        computeState: (state) => ({ ...state }),
      },
      new TableRegistry([sampleTable()]),
    );

    const view = await mount(runtime, null);
    const select = view.querySelector<HTMLSelectElement>(
      '[data-testid="value-material"]',
    );
    if (select === null) {
      throw new Error('The material select was not rendered.');
    }
    expect(select.disabled).toBe(false);
    // Placeholder plus the two rows.
    expect(select.options).toHaveLength(3);

    select.value = 'iron';
    select.dispatchEvent(new Event('change'));
    expect(runtime.selectedKey('material')).toBe('iron');
  });

  it('runs computeState from the Run button and merges the result', async () => {
    const view = await mount(
      readyRuntime((state) => ({ ...state, sum: 3 })),
      null,
    );
    requireButton(view, 'run').click();
    await vi.waitFor(() => {
      const input = view.querySelector<HTMLInputElement>(
        '[data-testid="value-sum"]',
      );
      expect(input?.value).toBe('3');
    });
  });

  it('shows output items and replaces them on the next run', async () => {
    let message = 'Run one';
    const runtime = readyRuntime((state, context) => {
      context.display(message);
      return { ...state };
    });
    const view = await mount(runtime, null);

    requireButton(view, 'run').click();
    await vi.waitFor(() => {
      expect(view.textContent).toContain('Run one');
    });
    expect(view.querySelectorAll('.calc-output > *')).toHaveLength(1);

    await vi.waitFor(() => {
      expect(requireButton(view, 'run').disabled).toBe(false);
    });
    message = 'Run two';
    requireButton(view, 'run').click();
    await vi.waitFor(() => {
      expect(view.textContent).toContain('Run two');
    });
    expect(view.textContent).not.toContain('Run one');
    expect(view.querySelectorAll('.calc-output > *')).toHaveLength(1);
  });

  it('cancels a running computeState from the Cancel button', async () => {
    const gate = deferred<void>();
    const runtime = readyRuntime(async (state, context) => {
      context.display('Started');
      await gate.promise;
      return { ...state, sum: 99 };
    });
    const view = await mount(runtime, null);

    requireButton(view, 'run').click();
    await vi.waitFor(() => {
      expect(runtime.isRunning).toBe(true);
    });
    await view.updateComplete;
    expect(requireButton(view, 'run').disabled).toBe(true);
    expect(requireButton(view, 'cancel').disabled).toBe(false);

    requireButton(view, 'cancel').click();
    gate.resolve();
    await vi.waitFor(() => {
      expect(runtime.isRunning).toBe(false);
    });
    await view.updateComplete;
    expect(requireButton(view, 'cancel').disabled).toBe(true);
    expect(runtime.state['sum']).toBeNull();
  });
});

/** A table with two numeric columns, used to exercise the closest row. */
function rectanglesTable(): TableDefinition {
  return {
    id: 'rectangles',
    title: 'Rectangles',
    keyColumn: 'id',
    labelColumn: 'label',
    columns: [
      { key: 'id', label: 'ID', kind: 'text' },
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'width', label: 'Width', unit: 'mm' },
      { key: 'height', label: 'Height', unit: 'mm' },
    ],
    rows: [
      { id: 'a', label: 'A', width: 10, height: 100 },
      { id: 'b', label: 'B', width: 20, height: 20 },
    ],
  };
}

/** A definition whose select is matched from a width and a height field. */
function closestDefinition(): CalculatorDefinition {
  return {
    id: 'closest',
    title: 'Closest',
    variables: [
      { name: 'shape', label: 'Shape', table: 'rectangles' },
      {
        name: 'width',
        label: 'Width',
        unit: 'mm',
        tableSelect: 'shape',
        tableField: 'width',
      },
      {
        name: 'height',
        label: 'Height',
        unit: 'mm',
        tableSelect: 'shape',
        tableField: 'height',
      },
    ],
  };
}

describe('CalculatorView find closest', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('offers the button only before a row is selected, then selects a row', async () => {
    const runtime = new CalculatorRuntime(
      closestDefinition(),
      new TableRegistry([rectanglesTable()]),
    );
    const view = await mount(runtime, null);

    expect(view.querySelector('[data-testid="find-closest-shape"]')).toBeNull();

    runtime.setDisplayText('width', '12');
    await view.updateComplete;
    expect(
      view.querySelector('[data-testid="find-closest-shape"]'),
    ).not.toBeNull();

    requireButton(view, 'find-closest-shape').click();
    await view.updateComplete;
    expect(runtime.selectedKey('shape')).toBe('a');
    expect(view.querySelector('[data-testid="find-closest-shape"]')).toBeNull();
  });
});

describe('CalculatorView autoComputeState', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  function autoComputeDefinition(
    computeState: NonNullable<CalculatorDefinition['computeState']>,
  ): CalculatorDefinition {
    return {
      id: 'auto-compute-state',
      title: 'Auto compute state',
      variables: [
        { name: 'a', label: 'A', unit: 'V' },
        { name: 'b', label: 'B', unit: 'V' },
        { name: 'sum', label: 'Sum', unit: 'V', computable: () => unchanged() },
      ],
      autoComputeState: true,
      computeState,
    };
  }

  it('hides Run and Cancel buttons when autoComputeState is true', async () => {
    const runtime = new CalculatorRuntime(
      autoComputeDefinition((state) => ({ ...state, sum: 3 })),
    );
    runtime.setDisplayText('a', '1');
    runtime.setDisplayText('b', '2');
    const view = await mount(runtime, null);

    expect(view.querySelector('[data-testid="run"]')).toBeNull();
    expect(view.querySelector('[data-testid="cancel"]')).toBeNull();
  });

  it('auto-updates result when inputs change', async () => {
    const runtime = new CalculatorRuntime(
      autoComputeDefinition((state) => ({
        ...state,
        sum: (state['a'] as number) + (state['b'] as number),
      })),
    );
    runtime.setDisplayText('a', '1');
    runtime.setDisplayText('b', '2');
    const view = await mount(runtime, null);

    await vi.waitFor(() => {
      const input = view.querySelector<HTMLInputElement>(
        '[data-testid="value-sum"]',
      );
      expect(input?.value).toBe('3');
    });
  });
});

describe('CalculatorView links', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  function linkedDefinition(): CalculatorDefinition {
    return {
      id: 'linked',
      title: 'Linked',
      variables: [
        {
          name: 'value',
          label: 'Value',
          unit: 'V',
          default: 7,
        },
      ],
      links: [
        {
          label: 'Open target',
          createAction: (context) => ({
            kind: 'openCalculator',
            categoryId: 'basic',
            calculatorId: 'target',
            config: { nResistors: 3 },
            bookmark: {
              state: { value: context.state['value'] ?? null },
              units: { value: 'V' },
            },
          }),
        },
        {
          label: 'Second action',
          createAction: () => ({
            kind: 'openCalculator',
            categoryId: 'basic',
            calculatorId: 'other',
            bookmark: { state: {}, units: {} },
          }),
        },
      ],
    };
  }

  it('renders ordered links and emits wrapped bookmark actions', async () => {
    const onNavigate = vi.fn();
    const view = await mount(
      new CalculatorRuntime(linkedDefinition()),
      null,
      onNavigate,
    );
    const first = view.querySelector<HTMLButtonElement>(
      '[data-testid="link-0"]',
    );
    const second = view.querySelector<HTMLButtonElement>(
      '[data-testid="link-1"]',
    );
    if (first === null || second === null) {
      throw new Error('Missing link buttons.');
    }
    expect(first.textContent).toContain('Open target');
    expect(second.textContent).toContain('Second action');

    first.click();
    expect(onNavigate).toHaveBeenCalledTimes(1);
    const action = onNavigate.mock.calls[0]?.[0] as
      CalculatorLinkAction | undefined;
    if (action === undefined) {
      throw new Error('Missing link action.');
    }
    expect(action.kind).toBe('openCalculator');
    expect(action.categoryId).toBe('basic');
    expect(action.calculatorId).toBe('target');
    expect(action.config?.['nResistors']).toBe(3);
    expect(action.bookmark.state['value']).toBe(7);
    expect(action.bookmark.units['value']).toBe('V');
  });

  it('shows a familiar comparison under a numeric field', async () => {
    const definition: CalculatorDefinition = {
      id: 'mass',
      title: 'Mass',
      description: 'A mass.',
      variables: [
        {
          name: 'mass',
          label: 'Mass',
          unit: 'kg',
          defaultDisplayUnit: 'lb',
          default: 3.628739,
        },
      ],
    };
    const view = await mount(new CalculatorRuntime(definition), null);
    const comparison = view.querySelector('.calc-field-comparison');
    expect(comparison).not.toBeNull();
    expect(comparison?.textContent).toContain('Mass of one gallon');
    expect(comparison?.textContent).toContain('lb');

    view.scaleComparisons = false;
    view.requestUpdate();
    await view.updateComplete;
    expect(view.querySelector('.calc-field-comparison')).toBeNull();
  });
});
