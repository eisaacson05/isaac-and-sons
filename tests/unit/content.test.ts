import { describe, expect, it } from 'vitest';
import { imageAlt } from '../../src/lib/images';
import { renderMarkdown } from '../../src/lib/markdown';
import { slugify } from '../../src/lib/slug';

describe('slugify', () => {
  it('makes URL-safe slugs', () => {
    expect(slugify('Walnut Desk #2')).toBe('walnut-desk-2');
    expect(slugify('  Café   Table  ')).toBe('cafe-table');
    expect(slugify('!!!')).toBe('');
  });
});

describe('renderMarkdown', () => {
  it('renders Markdown', () => {
    expect(renderMarkdown('**bold** and [a link](https://example.com)')).toContain('<strong>bold</strong>');
  });

  it('removes scripts, event handlers and javascript: links', () => {
    const html = renderMarkdown(
      '<script>alert(1)</script>\n\n<img src="x" onerror="alert(1)">\n\n[click](javascript:alert(1))',
    );
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('href="javascript:');
  });
});

describe('imageAlt', () => {
  it('uses the alt text when there is one', () => {
    expect(imageAlt('A walnut desk', 'Desk', 3, 7)).toBe('A walnut desk');
  });

  it('falls back to the project title and position', () => {
    expect(imageAlt('', 'Desk', 3, 7)).toBe('Desk, image 3 of 7');
  });
});
