import { HUB_URL, REPLY_CHAR_LIMIT } from './constants';
import type { ChangedLink } from './types';

export const REPORT_REASON =
  'Clean Links bot: a link here carries tracking or a redirect it can remove';

const DOCS_FOOTER = `^(Clean Links bot · what this is and what it stores: ${HUB_URL.replace(/^https:\/\//, '')})`;
const PLAIN_FOOTER = 'Clean Links bot';
const URL_UNSAFE = /[()[\]<>^*`\\{}|\s]/g;
const MARKDOWN_SPECIAL = /[\\`*_~^[\]()>#|]/g;

/** Percent-encodes characters that would break a bare autolink. */
function encodeUrl(url: string): string {
  return url.replace(
    URL_UNSAFE,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`
  );
}

function escapeMarkdown(text: string): string {
  return text.replace(MARKDOWN_SPECIAL, '\\$&');
}

function renderLink({ cleaned, removedParams }: ChangedLink): string {
  const line = `Cleaned link: ${encodeUrl(cleaned)}`;
  if (removedParams.length === 0) return line;
  const removed = removedParams
    .map(({ name, purpose }) =>
      purpose === ''
        ? escapeMarkdown(name)
        : `${escapeMarkdown(name)} (${escapeMarkdown(purpose)})`
    )
    .join(', ');
  return `${line}\n\nRemoved: ${removed}`;
}

/**
 * Renders the reply: each changed link as a bare `Cleaned link:` paragraph
 * with an optional `Removed:` paragraph, then the moderator's custom line and
 * the footer. Trailing links are replaced by `and N more` to stay within
 * Reddit's comment length limit.
 */
export function renderReply(
  links: ChangedLink[],
  opts: { customFooter: string; variant: 'docs' | 'plain' }
): string {
  const blocks = links.map(renderLink);
  const tail = [
    ...(opts.customFooter === '' ? [] : [opts.customFooter]),
    opts.variant === 'docs' ? DOCS_FOOTER : PLAIN_FOOTER,
  ];
  const compose = (kept: number) => {
    const more = blocks.length - kept;
    return [
      ...blocks.slice(0, kept),
      ...(more > 0 ? [`and ${more} more`] : []),
      ...tail,
    ].join('\n\n');
  };
  let kept = blocks.length;
  while (kept > 0 && compose(kept).length > REPLY_CHAR_LIMIT) kept -= 1;
  return compose(kept);
}
