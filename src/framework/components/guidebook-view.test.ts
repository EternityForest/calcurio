// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GuidebookDefinition } from '../types.js';
import { CalcGuidebook } from './guidebook-view.js';

function definition(): GuidebookDefinition {
  return {
    id: 'bowline-on-a-bight',
    title: 'Bowline on a Bight',
    description: 'Two fixed loops tied in the middle of a rope.',
    source: 'guidebooks/knots/bowline_on_a_bight/index.md',
  };
}

async function mount(element: CalcGuidebook): Promise<void> {
  element.definition = definition();
  document.body.append(element);
  await element.updateComplete;
}

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe('CalcGuidebook', () => {
  it('fetches the markdown and renders sanitized HTML', async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL) =>
        new Response('## Tying it\n\n**Pull** the rope.', { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const element = new CalcGuidebook();
    await mount(element);

    await vi.waitFor(() => {
      expect(
        element.querySelector('.calc-guidebook-content h2'),
      ).not.toBeNull();
    });
    expect(
      element.querySelector('.calc-guidebook-content h2')?.textContent,
    ).toBe('Tying it');
    expect(
      element.querySelector('.calc-guidebook-content strong')?.textContent,
    ).toBe('Pull');

    const [url] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain(
      'guidebooks/knots/bowline_on_a_bight/index.md',
    );
  });

  it('shows a failure when the source cannot be loaded', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 404 })),
    );

    const element = new CalcGuidebook();
    await mount(element);

    await vi.waitFor(() => {
      expect(element.textContent).toContain('HTTP 404');
    });
  });
});
