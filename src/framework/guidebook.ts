/** A URL that already carries a scheme, is protocol-relative, or is a fragment. */
const ABSOLUTE_URL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;

/**
 * Resolves a link or image target from a guidebook against the guidebook's own
 * URL, so relative assets live beside the markdown file instead of beside the
 * app shell.
 */
export function resolveGuidebookUrl(value: string, base: URL): string {
  if (value === '' || ABSOLUTE_URL.test(value)) {
    return value;
  }
  try {
    return new URL(value, base).href;
  } catch {
    return value;
  }
}

/**
 * Renders a guidebook's GitHub-flavoured markdown to sanitized HTML. Marked
 * resolves relative links and images against the markdown source, and
 * DOMPurify removes anything a guidebook is not allowed to embed.
 *
 * The renderer is imported lazily so its bundle is only fetched when the first
 * guidebook opens.
 */
export async function renderGuidebookMarkdown(
  markdown: string,
  sourceUrl: URL,
): Promise<string> {
  const [{ Marked }, { default: DOMPurify }] = await Promise.all([
    import('marked'),
    import('dompurify'),
  ]);
  const marked = new Marked({ gfm: true });
  marked.use({
    walkTokens(token) {
      if (token.type === 'link' || token.type === 'image') {
        token.href = resolveGuidebookUrl(token.href, sourceUrl);
      }
    },
  });

  const rendered = marked.parse(markdown, { async: false });
  return DOMPurify.sanitize(rendered, {
    USE_PROFILES: { html: true },
  });
}
