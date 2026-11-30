// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import { renderGuidebookMarkdown, resolveGuidebookUrl } from './guidebook.js';

const source = new URL(
  'https://example.test/guidebooks/knots/bowline_on_a_bight/index.md',
);

describe('resolveGuidebookUrl', () => {
  it('resolves a relative path against the markdown source', () => {
    expect(resolveGuidebookUrl('photo.jpg', source)).toBe(
      'https://example.test/guidebooks/knots/bowline_on_a_bight/photo.jpg',
    );
    expect(resolveGuidebookUrl('../shared/photo.jpg', source)).toBe(
      'https://example.test/guidebooks/knots/shared/photo.jpg',
    );
  });

  it('leaves absolute, protocol-relative, and fragment URLs alone', () => {
    expect(resolveGuidebookUrl('https://example.com/a', source)).toBe(
      'https://example.com/a',
    );
    expect(resolveGuidebookUrl('//example.com/a', source)).toBe(
      '//example.com/a',
    );
    expect(resolveGuidebookUrl('#section', source)).toBe('#section');
    expect(resolveGuidebookUrl('mailto:someone@example.com', source)).toBe(
      'mailto:someone@example.com',
    );
  });
});

describe('renderGuidebookMarkdown', () => {
  it('renders GitHub-flavoured tables', async () => {
    const html = await renderGuidebookMarkdown(
      '| A | B |\n| - | - |\n| 1 | 2 |',
      source,
    );
    expect(html).toContain('<table>');
    expect(html).toContain('<th>A</th>');
    expect(html).toContain('<td>1</td>');
  });

  it('resolves relative links and images against the source', async () => {
    const html = await renderGuidebookMarkdown(
      '[other](../other/index.md) ![picture](photo.jpg)',
      source,
    );
    expect(html).toContain(
      'href="https://example.test/guidebooks/knots/other/index.md"',
    );
    expect(html).toContain(
      'src="https://example.test/guidebooks/knots/bowline_on_a_bight/photo.jpg"',
    );
  });

  it('sanitizes scripts and event handlers', async () => {
    const html = await renderGuidebookMarkdown(
      '<script>alert(1)</script>\n\n<img src="photo.jpg" onerror="alert(1)">',
      source,
    );
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('alert(1)');
  });

  it('keeps ordinary markup and headings', async () => {
    const html = await renderGuidebookMarkdown(
      '## Tying it\n\n**Pull** the rope.',
      source,
    );
    expect(html).toContain('<h2>Tying it</h2>');
    expect(html).toContain('<strong>Pull</strong>');
  });
});
