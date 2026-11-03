import { describe, expect, it } from 'vitest';
import { linkPassesDomainLists } from './domain-filter';

const lists = (allowDomains: string[], denyDomains: string[]) => ({
  allowDomains,
  denyDomains,
});

describe('linkPassesDomainLists', () => {
  it('passes everything when both lists are empty', () => {
    expect(
      linkPassesDomainLists('https://e.com/a', 'https://e.com/b', lists([], []))
    ).toBe(true);
  });

  it('fails a link whose original or cleaned domain is denied', () => {
    expect(
      linkPassesDomainLists(
        'https://bit.ly/x',
        'https://e.com/y',
        lists([], ['bit.ly'])
      )
    ).toBe(false);
    expect(
      linkPassesDomainLists(
        'https://bit.ly/x',
        'https://evil.com/y',
        lists([], ['evil.com'])
      )
    ).toBe(false);
  });

  it('passes a link when either its original or cleaned domain is allowed', () => {
    expect(
      linkPassesDomainLists(
        'https://youtu.be/x',
        'https://www.youtube.com/watch?v=x',
        lists(['youtube.com'], [])
      )
    ).toBe(true);
    expect(
      linkPassesDomainLists(
        'https://e.com/a',
        'https://e.com/b',
        lists(['youtube.com'], [])
      )
    ).toBe(false);
  });

  it('lets deny win over allow', () => {
    expect(
      linkPassesDomainLists(
        'https://youtube.com/a',
        'https://youtube.com/a',
        lists(['youtube.com'], ['youtube.com'])
      )
    ).toBe(false);
  });

  it('matches subdomains by registrable domain, never by suffix text', () => {
    const allow = lists(['youtube.com'], []);
    expect(
      linkPassesDomainLists(
        'https://m.youtube.com/x',
        'https://m.youtube.com/x',
        allow
      )
    ).toBe(true);
    expect(
      linkPassesDomainLists(
        'https://youtube.com.evil.net/',
        'https://youtube.com.evil.net/',
        allow
      )
    ).toBe(false);
  });
});
