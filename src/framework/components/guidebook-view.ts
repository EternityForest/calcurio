import { html, LitElement, nothing } from 'lit';
import type { PropertyValues, TemplateResult } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { errorMessage } from '../errors.js';
import { renderGuidebookMarkdown } from '../guidebook.js';
import type { GuidebookDefinition } from '../types.js';

/**
 * One guidebook page. Fetches the markdown source once, renders it through
 * the shared sanitizing renderer, and shows loading and failure states in
 * place of the page.
 */
export class CalcGuidebook extends LitElement {
  static override properties = {
    definition: { attribute: false },
  };

  declare definition: GuidebookDefinition | undefined;

  private content = '';
  private error = '';
  private loading = false;
  private loadedSource: string | null = null;
  private loadToken = 0;

  override createRenderRoot(): HTMLElement {
    return this;
  }

  override willUpdate(changed: PropertyValues<this>): void {
    if (!changed.has('definition')) {
      return;
    }
    const source = this.definition?.source ?? null;
    if (source === null || source === this.loadedSource) {
      return;
    }
    this.loadedSource = source;
    this.loading = true;
    this.error = '';
    this.content = '';
    void this.load();
  }

  override render(): TemplateResult | typeof nothing {
    const definition = this.definition;
    if (definition === undefined) {
      return nothing;
    }

    return html`
      <article class="calc-guidebook" data-testid="guidebook-${definition.id}">
        <h2 class="calc-calculator-title">${definition.title}</h2>
        ${
          definition.description === undefined
            ? nothing
            : html`<p class="help">${definition.description}</p>`
        }
        ${
          this.loading
            ? html`<p class="help" data-testid="guidebook-loading">Loading…</p>`
            : nothing
        }
        ${
          this.error === ''
            ? nothing
            : html`<p class="alert danger" role="alert">${this.error}</p>`
        }
        ${
          this.content === ''
            ? nothing
            : html`<div class="calc-guidebook-content">
                ${unsafeHTML(this.content)}
              </div>`
        }
      </article>
    `;
  }

  private async load(): Promise<void> {
    const definition = this.definition;
    if (definition === undefined) {
      return;
    }

    const token = ++this.loadToken;

    try {
      const sourceUrl = new URL(definition.source, document.baseURI);
      const response = await fetch(sourceUrl);
      if (!response.ok) {
        throw new Error(`Could not load the guide (HTTP ${response.status}).`);
      }
      const markdown = await response.text();
      if (token !== this.loadToken) {
        return;
      }
      this.content = await renderGuidebookMarkdown(markdown, sourceUrl);
    } catch (error) {
      if (token !== this.loadToken) {
        return;
      }
      this.error = errorMessage(error);
    } finally {
      if (token === this.loadToken) {
        this.loading = false;
        this.requestUpdate();
      }
    }
  }
}

customElements.define('calc-guidebook', CalcGuidebook);
