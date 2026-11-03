import { describe, expect, it } from 'vitest';
import { parseDomainList, parseInstallSettings } from './settings';

describe('parseInstallSettings', () => {
  it('defaults every setting', () => {
    expect(parseInstallSettings({})).toEqual({
      mode: 'reply',
      customFooter: '',
      allowDomains: [],
      denyDomains: [],
      repliesPerHour: 30,
    });
  });

  it('reads the mode from a select array or string and rejects unknown modes', () => {
    expect(parseInstallSettings({ mode: ['report'] }).mode).toBe('report');
    expect(parseInstallSettings({ mode: 'report' }).mode).toBe('report');
    expect(parseInstallSettings({ mode: ['bogus'] }).mode).toBe('reply');
  });

  it('clamps the hourly cap to 1..50 and defaults bad values to 30', () => {
    const cap = (repliesPerHour: unknown) =>
      parseInstallSettings({ repliesPerHour }).repliesPerHour;
    expect(cap(0)).toBe(30);
    expect(cap(-5)).toBe(30);
    expect(cap('x')).toBe(30);
    expect(cap(500)).toBe(50);
    expect(cap(12)).toBe(12);
  });

  it('keeps the custom footer to one line of at most 200 characters', () => {
    expect(parseInstallSettings({ customFooter: 'a\nb' }).customFooter).toBe(
      'a b'
    );
    const long = 'x'.repeat(250);
    expect(parseInstallSettings({ customFooter: long }).customFooter).toBe(
      long.slice(0, 200)
    );
  });
});

describe('parseDomainList', () => {
  it('reduces each entry to its registrable domain and drops dotless entries', () => {
    expect(
      parseDomainList('YouTube.com, *.Example.co.uk\nwww.foo.org  bar')
    ).toEqual(['youtube.com', 'example.co.uk', 'foo.org']);
  });
});
