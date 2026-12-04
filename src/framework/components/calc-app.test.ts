// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { CalculatorApp } from '../app.js';
import { SETTINGS_STORAGE_KEY } from '../settings.js';
import type {
  CalculatorDefinition,
  CategoryManifest,
  CategoryModule,
} from '../types.js';
import { CalcApp } from './calc-app.js';

function sampleDefinition(): CalculatorDefinition {
  return {
    id: 'sample',
    title: 'Sample',
    description: 'A sample calculator.',
    variables: [
      {
        name: 'a',
        label: 'A',
        unit: 'V',
        computable: () => 1,
      },
      {
        name: 'b',
        label: 'B',
        unit: 'V',
      },
    ],
  };
}

function moduleWith(...definitions: CalculatorDefinition[]): CategoryModule {
  return { calculators: definitions };
}

async function mount(manifest: CategoryManifest): Promise<CalcApp> {
  const app = new CalculatorApp(manifest);
  const element = new CalcApp();
  element.app = app;
  document.body.append(element);
  await element.updateComplete;
  return element;
}

function button(element: CalcApp, testId: string): HTMLButtonElement {
  const found = element.querySelector<HTMLButtonElement>(
    `[data-testid="${testId}"]`,
  );
  if (found === null) {
    throw new Error(`Missing button ${testId}.`);
  }
  return found;
}

/** A stand-in hub element, to check how the app renders a manifest hub. */
class TestHub extends HTMLElement {
  declare handle: unknown;
  declare openCalculator: ((calculatorId: string) => void) | undefined;
  declare onChanged: (() => void) | undefined;

  connectedCallback(): void {
    this.textContent = 'hub content';
  }
}

customElements.define('test-hub', TestHub);

describe('CalcApp', () => {
  afterEach(() => {
    window.location.hash = '#';
    document.body.replaceChildren();
    vi.unstubAllGlobals();
  });

  it('renders nothing without an app', async () => {
    const element = new CalcApp();
    document.body.append(element);
    await element.updateComplete;
    expect(element.textContent).toBe('');
  });

  it('renders the category list', async () => {
    const element = await mount({
      basic: {
        title: 'Basic',
        description: 'Basic calculators.',
        load: async () => moduleWith(),
      },
    });
    expect(element.textContent).toContain('Calculators');
    expect(element.textContent).toContain('Basic');
    expect(element.textContent).toContain('Basic calculators.');
  });

  it('lazily loads a category and shows its calculators', async () => {
    const load = vi.fn(async () => moduleWith(sampleDefinition()));
    const element = await mount({
      basic: {
        title: 'Basic',
        description: 'Basic calculators.',
        load,
      },
    });

    button(element, 'category-basic').click();
    await element.updateComplete;
    expect(element.textContent).toContain('Loading…');

    await vi.waitFor(() => {
      expect(
        element.querySelector('[data-testid="calculator-sample"]'),
      ).not.toBeNull();
    });
    expect(load).toHaveBeenCalledTimes(1);
    expect(element.textContent).toContain('A sample calculator.');
  });

  it('loads a category only once', async () => {
    const load = vi.fn(async () => moduleWith(sampleDefinition()));
    const element = await mount({
      basic: {
        title: 'Basic',
        description: 'Basic calculators.',
        load,
      },
    });

    button(element, 'category-basic').click();
    await vi.waitFor(() => {
      expect(
        element.querySelector('[data-testid="calculator-sample"]'),
      ).not.toBeNull();
    });
    button(element, 'back').click();
    await element.updateComplete;
    button(element, 'category-basic').click();
    await element.updateComplete;

    expect(load).toHaveBeenCalledTimes(1);
    expect(
      element.querySelector('[data-testid="calculator-sample"]'),
    ).not.toBeNull();
  });

  it('opens a calculator and returns through the category', async () => {
    const element = await mount({
      basic: {
        title: 'Basic',
        description: 'Basic calculators.',
        load: async () => moduleWith(sampleDefinition()),
      },
    });

    button(element, 'category-basic').click();
    await vi.waitFor(() => {
      expect(
        element.querySelector('[data-testid="calculator-sample"]'),
      ).not.toBeNull();
    });
    button(element, 'calculator-sample').click();
    await element.updateComplete;
    expect(element.querySelector('calc-calculator')).not.toBeNull();
    expect(element.textContent).toContain('Sample');

    button(element, 'back').click();
    await element.updateComplete;
    expect(
      element.querySelector('[data-testid="calculator-sample"]'),
    ).not.toBeNull();

    button(element, 'back').click();
    await element.updateComplete;
    expect(element.textContent).toContain('Calculators');
  });

  it('shows a load error and retries', async () => {
    const load = vi
      .fn<() => Promise<CategoryModule>>()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(moduleWith(sampleDefinition()));
    const element = await mount({
      basic: {
        title: 'Basic',
        description: 'Basic calculators.',
        load,
      },
    });

    button(element, 'category-basic').click();
    await vi.waitFor(() => {
      expect(element.textContent).toContain('Could not load Basic');
    });

    const retry = element.querySelector<HTMLButtonElement>('.alert button');
    if (retry === null) {
      throw new Error('Missing retry button.');
    }
    retry.click();
    await vi.waitFor(() => {
      expect(
        element.querySelector('[data-testid="calculator-sample"]'),
      ).not.toBeNull();
    });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('reports an empty category', async () => {
    const element = await mount({
      basic: {
        title: 'Basic',
        description: 'Basic calculators.',
        load: async () => moduleWith(),
      },
    });

    button(element, 'category-basic').click();
    await vi.waitFor(() => {
      expect(element.textContent).toContain('Nothing in this category yet.');
    });
  });

  it('renders a category hub in place of its tiles', async () => {
    const element = await mount({
      custom: {
        title: 'Custom',
        description: 'Build your own.',
        load: async () => moduleWith(),
        hub: 'test-hub',
      },
    });

    button(element, 'category-custom').click();
    await vi.waitFor(() => {
      expect(element.querySelector('test-hub')).not.toBeNull();
    });

    const hub = element.querySelector<TestHub>('test-hub');
    if (hub === null) {
      throw new Error('Missing hub element.');
    }
    expect(element.textContent).toContain('hub content');
    expect(element.textContent).not.toContain('Nothing in this category yet.');
    expect(hub.handle).toBeDefined();
    expect(typeof hub.openCalculator).toBe('function');
    expect(typeof hub.onChanged).toBe('function');
  });

  it('mixes guidebooks into a category and opens one', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 404 })),
    );
    const element = await mount({
      knots: {
        title: 'Knots',
        description: 'Reference guides for useful knots.',
        load: async () => ({
          calculators: [],
          guidebooks: [
            {
              id: 'bowline-on-a-bight',
              title: 'Bowline on a Bight',
              description: 'Two fixed loops tied in the middle of a rope.',
              source: 'guidebooks/knots/bowline_on_a_bight/index.md',
            },
          ],
        }),
      },
    });

    button(element, 'category-knots').click();
    await vi.waitFor(() => {
      expect(
        element.querySelector('[data-testid="guidebook-bowline-on-a-bight"]'),
      ).not.toBeNull();
    });
    expect(element.textContent).toContain(
      'Two fixed loops tied in the middle of a rope.',
    );

    button(element, 'guidebook-bowline-on-a-bight').click();
    await element.updateComplete;
    expect(window.location.hash).toBe('#/guidebook/knots/bowline-on-a-bight');
    expect(element.querySelector('calc-guidebook')).not.toBeNull();
  });

  it('groups calculators under section headings', async () => {
    const element = await mount({
      electrical: {
        title: 'Electrical',
        description: 'Electrical calculators.',
        load: async () => ({
          calculators: [
            sampleDefinition(),
            {
              ...sampleDefinition(),
              id: 'spice-sample',
              title: 'SPICE Sample',
              section: 'SPICE',
            },
          ],
        }),
      },
    });

    button(element, 'category-electrical').click();
    await vi.waitFor(() => {
      expect(
        element.querySelector('[data-testid="calculator-spice-sample"]'),
      ).not.toBeNull();
    });

    expect(
      element.querySelector('[data-testid="calculator-sample"]'),
    ).not.toBeNull();
    const headings = [...element.querySelectorAll('h3.calc-section-title')].map(
      (heading) => heading.textContent,
    );
    expect(headings).toEqual(['SPICE']);
  });
});

describe('CalcApp calculator links', () => {
  afterEach(() => {
    window.location.hash = '#';
    document.body.replaceChildren();
  });

  function sourceDefinition(): CalculatorDefinition {
    return {
      id: 'source',
      title: 'Source',
      variables: [
        {
          name: 'value',
          label: 'Value',
          unit: 'V',
          default: 42,
        },
      ],
      links: [
        {
          label: 'Open target',
          createAction: (context) => ({
            kind: 'openCalculator',
            categoryId: 'basic',
            calculatorId: 'target',
            bookmark: {
              state: { value: context.state['value'] ?? null },
              units: { value: 'V' },
            },
          }),
        },
      ],
    };
  }

  function targetDefinition(): CalculatorDefinition {
    return {
      id: 'target',
      title: 'Target',
      variables: [
        {
          name: 'value',
          label: 'Value',
          unit: 'V',
        },
      ],
    };
  }

  it('opens a new seeded calculator view and returns with Back', async () => {
    const element = await mount({
      basic: {
        title: 'Basic',
        description: 'Basic calculators.',
        load: async () => moduleWith(sourceDefinition(), targetDefinition()),
      },
    });

    button(element, 'category-basic').click();
    await vi.waitFor(() => {
      expect(
        element.querySelector('[data-testid="calculator-source"]'),
      ).not.toBeNull();
    });
    button(element, 'calculator-source').click();
    await element.updateComplete;
    button(element, 'link-0').click();

    await vi.waitFor(() => {
      expect(element.textContent).toContain('Target');
      const input = element.querySelector<HTMLInputElement>(
        'calc-variable-field input.calc-value-input',
      );
      expect(input?.value).toBe('42');
    });

    button(element, 'back').click();
    await element.updateComplete;
    expect(element.textContent).toContain('Source');
  });

  it('opens settings and persists the scale comparison preference', async () => {
    window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
    const mass: CalculatorDefinition = {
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

    try {
      const element = await mount({
        basic: {
          title: 'Basic',
          description: 'Basic calculators.',
          load: async () => moduleWith(mass),
        },
      });

      button(element, 'settings').click();
      await element.updateComplete;
      expect(element.textContent).toContain('Scale comparisons');
      expect(window.location.hash).toBe('#/settings');

      const checkbox = element.querySelector<HTMLInputElement>(
        '[data-testid="setting-scale-comparisons"]',
      );
      if (checkbox === null) {
        throw new Error('Missing scale comparison setting.');
      }
      expect(checkbox.checked).toBe(true);

      checkbox.checked = false;
      checkbox.dispatchEvent(new Event('change'));
      await element.updateComplete;
      expect(
        JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) ?? 'null'),
      ).toEqual({ scaleComparisons: false });

      button(element, 'back').click();
      await element.updateComplete;
      button(element, 'category-basic').click();
      await vi.waitFor(() => {
        expect(
          element.querySelector('[data-testid="calculator-mass"]'),
        ).not.toBeNull();
      });
      button(element, 'calculator-mass').click();
      await element.updateComplete;

      const calculator = element.querySelector('calc-calculator');
      expect(
        (calculator as { scaleComparisons?: boolean } | null)
          ?.scaleComparisons,
      ).toBe(false);
      expect(element.querySelector('.calc-field-comparison')).toBeNull();

      document.body.replaceChildren();
      window.location.hash = '#';
      const reloaded = await mount({
        basic: {
          title: 'Basic',
          description: 'Basic calculators.',
          load: async () => moduleWith(mass),
        },
      });
      button(reloaded, 'settings').click();
      await reloaded.updateComplete;
      expect(
        reloaded.querySelector<HTMLInputElement>(
          '[data-testid="setting-scale-comparisons"]',
        )?.checked,
      ).toBe(false);
    } finally {
      window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
    }
  });
});
