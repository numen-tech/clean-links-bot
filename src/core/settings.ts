import { getDomain } from 'tldts';
import { DEFAULT_REPLIES_PER_HOUR, MAX_REPLIES_PER_HOUR } from './constants';
import type { InstallSettings, Mode } from './types';

const MODES: readonly Mode[] = ['reply', 'report', 'dry-run'];
const MAX_FOOTER_LENGTH = 200;

/** A select setting arrives as `string[]` or `string`; take its one value. */
function selectValue(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}

function parseMode(value: unknown): Mode {
  const mode = selectValue(value);
  return MODES.find((m) => m === mode) ?? 'reply';
}

function parseRepliesPerHour(value: unknown): number {
  const n = typeof value === 'number' ? value : Number.NaN;
  if (!Number.isFinite(n) || n < 1) return DEFAULT_REPLIES_PER_HOUR;
  return Math.min(Math.floor(n), MAX_REPLIES_PER_HOUR);
}

function parseFooter(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, MAX_FOOTER_LENGTH);
}

/**
 * Parses a moderator's comma- or whitespace-separated domain list into
 * lowercase registrable domains. Entries without a dot are dropped.
 */
export function parseDomainList(text: unknown): string[] {
  if (typeof text !== 'string') return [];
  const domains = text
    .toLowerCase()
    .split(/[\s,]+/)
    .map((entry) => entry.replace(/^\*\./, ''))
    .filter((entry) => entry.includes('.'))
    .map((entry) => getDomain(entry))
    .filter((domain) => domain !== null);
  return [...new Set(domains)];
}

/** Turns raw `settings.subreddit` values into install settings, with defaults. */
export function parseInstallSettings(
  raw: Record<string, unknown>
): InstallSettings {
  return {
    mode: parseMode(raw['mode']),
    customFooter: parseFooter(raw['customFooter']),
    allowDomains: parseDomainList(raw['allowDomains']),
    denyDomains: parseDomainList(raw['denyDomains']),
    repliesPerHour: parseRepliesPerHour(raw['repliesPerHour']),
  };
}
