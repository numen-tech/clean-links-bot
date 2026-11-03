import { describe, expect, it } from 'vitest';
import { REPORT_REASON, renderReply } from './render-reply';
import type { ChangedLink } from './types';

const FOOTER =
  '^(Clean Links bot · what this is and what it stores: cleanlinks.app/en/reddit-bot)';
const docs = { customFooter: '', variant: 'docs' } as const;
const link = (cleaned: string): ChangedLink => ({ cleaned, removedParams: [] });

describe('renderReply', () => {
  it('renders the spec sample', () => {
    expect(
      renderReply(
        [
          {
            cleaned: 'https://www.reddit.com/r/a/comments/b/c/',
            removedParams: [
              { name: 'share_id', purpose: 'Reddit share tracking' },
              { name: 'utm_source', purpose: '' },
              { name: 'utm_medium', purpose: '' },
            ],
          },
        ],
        docs
      )
    ).toBe(
      'Cleaned link: https://www.reddit.com/r/a/comments/b/c/\n\n' +
        'Removed: share\\_id (Reddit share tracking), utm\\_source, utm\\_medium\n\n' +
        FOOTER
    );
  });

  it('escapes markdown in purposes', () => {
    const text = renderReply(
      [
        {
          cleaned: 'https://e.com/',
          removedParams: [{ name: 'fbclid', purpose: 'Meta *click* ID' }],
        },
      ],
      docs
    );
    expect(text).toContain('Removed: fbclid (Meta \\*click\\* ID)');
  });

  it('omits the Removed line for a redirect-only change', () => {
    expect(renderReply([link('https://e.com/a')], docs)).not.toContain(
      'Removed:'
    );
  });

  it('gives each link its own bare line', () => {
    const text = renderReply(
      [link('https://e.com/1'), link('https://e.com/2')],
      docs
    );
    expect(text.split('\n\n').slice(0, 2)).toEqual([
      'Cleaned link: https://e.com/1',
      'Cleaned link: https://e.com/2',
    ]);
    expect(text).not.toContain('](');
  });

  it('percent-encodes markdown-significant characters in the cleaned URL', () => {
    expect(renderReply([link('https://e.com/a)b[c]^d*e')], docs)).toContain(
      'Cleaned link: https://e.com/a%29b%5Bc%5D%5Ed%2Ae\n\n'
    );
  });

  it('keeps the docs footer under a custom line', () => {
    const text = renderReply([link('https://e.com/a')], {
      customFooter: 'Questions? Modmail us.',
      variant: 'docs',
    });
    expect(text.endsWith(`\n\nQuestions? Modmail us.\n\n${FOOTER}`)).toBe(true);
  });

  it('ends with plain text in the no-footer variant', () => {
    const text = renderReply([link('https://e.com/a')], {
      customFooter: '',
      variant: 'plain',
    });
    expect(text.endsWith('\n\nClean Links bot')).toBe(true);
    expect(text).not.toContain('cleanlinks.app');
  });

  it('caps at 10,000 characters by dropping trailing links', () => {
    const links = Array.from({ length: 300 }, (_, i) =>
      link(`https://e.com/${String(i).padStart(46, '0')}`)
    );
    expect(links[0]?.cleaned).toHaveLength(60);
    const text = renderReply(links, docs);
    expect(text.length).toBeLessThanOrEqual(10000);
    const paragraphs = text.split('\n\n');
    expect(paragraphs.at(-1)).toBe(FOOTER);
    const more = paragraphs.at(-2) ?? '';
    expect(more).toMatch(/^and \d+ more$/);
    const shown = paragraphs.filter((p) => p.startsWith('Cleaned link:'));
    expect(Number(more.split(' ')[1])).toBe(300 - shown.length);
  });

  it("keeps the report reason within Reddit's report length", () => {
    expect(REPORT_REASON.length).toBeLessThanOrEqual(100);
    expect(REPORT_REASON).not.toMatch(/block|anonymous/i);
  });
});
