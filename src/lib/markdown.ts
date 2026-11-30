import { marked } from 'marked';
import { filterXSS } from 'xss';

/** Render Markdown to HTML, then strip anything outside xss's default allowlist. */
export function renderMarkdown(markdown: string): string {
  return filterXSS(marked.parse(markdown, { async: false }));
}
