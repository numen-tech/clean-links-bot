import { describe, expect, it } from 'vitest';
import { extractUrls, itemUrls } from './extract-urls';

describe('extractUrls', () => {
  it('finds a bare URL', () => {
    expect(extractUrls('a https://e.com/x?utm_source=y b')).toEqual([
      'https://e.com/x?utm_source=y',
    ]);
  });

  it('matches the scheme case-insensitively and returns the URL serialization', () => {
    expect(extractUrls('HTTPS://E.com/x')).toEqual(['https://e.com/x']);
  });

  it('takes the target of a markdown link, with or without a title or angle brackets', () => {
    expect(extractUrls('[t](https://e.com/a "title")')).toEqual([
      'https://e.com/a',
    ]);
    expect(extractUrls('[t](<https://e.com/a>)')).toEqual(['https://e.com/a']);
  });

  it('takes the target, not the anchor text, when the anchor is itself a URL', () => {
    expect(extractUrls('[https://a.com/x](https://b.com/y)')).toEqual([
      'https://b.com/y',
    ]);
  });

  it('reads an angle-bracket autolink', () => {
    expect(extractUrls('<https://e.com/a?b=1>')).toEqual([
      'https://e.com/a?b=1',
    ]);
  });

  it('strips trailing punctuation and emphasis', () => {
    for (const text of [
      'see https://e.com/a.',
      'https://e.com/a,',
      '"https://e.com/a"',
      '**https://e.com/a**',
    ]) {
      expect(extractUrls(text)).toEqual(['https://e.com/a']);
    }
  });

  it('keeps balanced parentheses inside the URL', () => {
    expect(extractUrls('(https://en.wikipedia.org/wiki/Foo_(bar))')).toEqual([
      'https://en.wikipedia.org/wiki/Foo_(bar)',
    ]);
  });

  it('skips URLs inside code spans and code blocks', () => {
    expect(extractUrls('`https://e.com/a`')).toEqual([]);
    expect(extractUrls('```\nhttps://e.com/a\n```')).toEqual([]);
    expect(extractUrls('~~~\nhttps://e.com/a\n~~~')).toEqual([]);
    expect(extractUrls('text\n\n    https://e.com/a\n')).toEqual([]);
  });

  it('ignores non-http(s) schemes and scheme-less hosts', () => {
    expect(
      extractUrls('ftp://e.com mailto:a@e.com www.e.com javascript:alert(1)')
    ).toEqual([]);
  });

  it('unescapes markdown backslash escapes inside a URL', () => {
    expect(extractUrls('see https://example.com/a\\_b?utm_source=x')).toEqual([
      'https://example.com/a_b?utm_source=x',
    ]);
  });

  it('drops a URL longer than the route accepts', () => {
    expect(extractUrls(`https://e.com/${'a'.repeat(4096)}`)).toEqual([]);
  });
});

describe('itemUrls', () => {
  it('puts the link-post URL first and deduplicates in first-seen order', () => {
    expect(
      itemUrls({
        body: 'https://e.com/b https://e.com/a',
        linkUrl: 'https://e.com/a',
      })
    ).toEqual(['https://e.com/a', 'https://e.com/b']);
  });

  it('keeps at most 16 URLs per item', () => {
    const body = Array.from({ length: 20 }, (_, i) => `https://e.com/${i + 1}`);
    const urls = itemUrls({ body: body.join(' '), linkUrl: null });
    expect(urls).toHaveLength(16);
    expect(urls.at(-1)).toBe('https://e.com/16');
  });
});
