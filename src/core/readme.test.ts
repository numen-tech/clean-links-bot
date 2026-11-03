import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readme = readFileSync('README.md', 'utf8');
const config = JSON.parse(readFileSync('devvit.json', 'utf8')) as {
  permissions: { http: { domains: string[] } };
  settings: { subreddit: Record<string, { label: string }> };
};

/** The body of one `## ` section, up to the next `## ` heading. */
function section(heading: string): string {
  const start = readme.indexOf(`\n## ${heading}\n`);
  if (start === -1) return '';
  const end = readme.indexOf('\n## ', start + 1);
  return readme.slice(start, end === -1 ? undefined : end);
}

describe('README', () => {
  it('lists every fetch domain the app requests', () => {
    const fetchDomains = section('Fetch Domains');
    for (const domain of config.permissions.http.domains) {
      expect(fetchDomains).toContain(`\`${domain}\``);
    }
  });

  it('documents every mod setting', () => {
    for (const { label } of Object.values(config.settings.subreddit)) {
      expect(readme).toContain(label);
    }
  });

  it('keeps brand guardrails', () => {
    for (const banned of [
      /apps\.apple\.com/,
      /\bblock(s|ed|ing)?\b/i,
      /anonymous/i,
      /on-device/i,
    ]) {
      expect(readme).not.toMatch(banned);
    }
  });
});
