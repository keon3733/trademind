import { describe, expect, it } from 'vitest';
import { parseInline, parseMarkdown } from './markdown';
import { findPlaceholders } from './legal';
import terms from '../../docs/TERMS_OF_USE.md?raw';
import privacy from '../../docs/PRIVACY_POLICY.md?raw';

describe('markdown parser', () => {
  it('parses headings, lists, tables and quotes', () => {
    const b = parseMarkdown('# T\n\nHello **bold** text\n\n- a\n- b\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n> note');
    expect(b.map((x) => x.t)).toEqual(['h', 'p', 'ul', 'table', 'quote']);
    const t = b[3] as Extract<(typeof b)[number], { t: 'table' }>;
    expect(t.rows[0]).toHaveLength(2);
  });
  it('never turns unsafe link schemes into links', () => {
    const r = parseInline('[x](javascript:alert(1)) [ok](https://example.com) [m](mailto:a@b.co)');
    expect(r.filter((i) => i.t === 'link').map((i) => (i as { href: string }).href)).toEqual(['https://example.com', 'mailto:a@b.co']);
  });
  it('keeps raw HTML as plain text (rendered by React as text, not markup)', () => {
    const r = parseInline('<img src=x onerror=alert(1)>');
    expect(r).toEqual([{ t: 'text', v: '<img src=x onerror=alert(1)>' }]);
  });
  it('parses the real legal documents into sections', () => {
    for (const doc of [terms, privacy]) expect(parseMarkdown(doc).filter((b) => b.t === 'h').length).toBeGreaterThan(8);
  });
});

describe('placeholder detection', () => {
  it('flags unfilled template fields but not normal brackets', () => {
    expect(findPlaceholders('Contact [SUPPORT EMAIL] or [COMPANY / LEGAL NAME] and [SUPPORT EMAIL]')).toEqual(['[SUPPORT EMAIL]', '[COMPANY / LEGAL NAME]']);
    expect(findPlaceholders('Plain [link](https://x.co) and [30] days')).toEqual([]);
  });
  it('the shipped templates still contain placeholders the operator must fill', () => {
    expect(findPlaceholders(terms).length).toBeGreaterThan(3);
  });
});
