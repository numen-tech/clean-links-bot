import { getDomain } from 'tldts';
import type { InstallSettings } from './types';

function registrableDomain(url: string): string | null {
  if (!URL.canParse(url)) return null;
  return getDomain(new URL(url).hostname, { mixedInputs: false });
}

/**
 * Whether a cleaned link may be acted on. Both the original and the cleaned
 * URL are matched by registrable domain: a denied domain on either fails the
 * link, and a non-empty allow list needs either one listed. Deny wins.
 */
export function linkPassesDomainLists(
  original: string,
  cleaned: string,
  lists: Pick<InstallSettings, 'allowDomains' | 'denyDomains'>
): boolean {
  const domains = [registrableDomain(original), registrableDomain(cleaned)];
  const listed = (list: string[]) =>
    domains.some((domain) => domain !== null && list.includes(domain));
  if (listed(lists.denyDomains)) return false;
  return lists.allowDomains.length === 0 || listed(lists.allowDomains);
}
