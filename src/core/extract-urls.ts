import { MAX_URL_LENGTH, MAX_URLS_PER_ITEM } from './constants';

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const INDENTED = /^( {4}|\t)/;
const CODE_SPAN = /(`+)[\s\S]*?\1/g;
// `[anchor](` of a markdown link: dropped so only the target is scanned.
const LINK_ANCHOR = /\[[^\]\n]*\]\(/g;
const BARE_URL = /https?:\/\/[^\s<>"]+/gi;
const ESCAPED_PUNCTUATION = /\\([!-/:-@[-`{-~])/g;
const TRAILING_PUNCTUATION = '.,;:!?\'"*~';

/** Removes fenced code blocks and four-space or tab indented lines. */
function stripCodeBlocks(markdown: string): string {
  const kept: string[] = [];
  let fence: string | null = null;
  for (const line of markdown.split('\n')) {
    const marker = FENCE.exec(line)?.[1];
    if (fence !== null) {
      if (
        marker !== undefined &&
        marker[0] === fence[0] &&
        marker.length >= fence.length
      ) {
        fence = null;
      }
      continue;
    }
    if (marker !== undefined) {
      fence = marker;
      continue;
    }
    if (!INDENTED.test(line)) kept.push(line);
  }
  return kept.join('\n');
}

function count(text: string, char: string): number {
  return text.split(char).length - 1;
}

function trimTrailing(url: string): string {
  let out = url;
  for (;;) {
    const last = out.at(-1);
    if (last === undefined) return out;
    if (
      TRAILING_PUNCTUATION.includes(last) ||
      (last === ')' && count(out, '(') < count(out, ')')) ||
      (last === ']' && count(out, '[') < count(out, ']'))
    ) {
      out = out.slice(0, -1);
    } else {
      return out;
    }
  }
}

/** Returns the URL serialization of an http(s) URL the route accepts, or null. */
function normalize(raw: string): string | null {
  if (!URL.canParse(raw)) return null;
  const url = new URL(raw);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  return url.href.length <= MAX_URL_LENGTH ? url.href : null;
}

/**
 * Extracts http(s) URLs from Reddit markdown in source order, skipping code
 * spans and code blocks. Markdown links yield their target, never their
 * anchor text; backslash escapes inside a URL are undone.
 */
export function extractUrls(markdown: string): string[] {
  const text = stripCodeBlocks(markdown)
    .replace(CODE_SPAN, ' ')
    .replace(LINK_ANCHOR, '(');
  const urls: string[] = [];
  for (const [match] of text.matchAll(BARE_URL)) {
    const url = normalize(
      trimTrailing(match.replace(ESCAPED_PUNCTUATION, '$1'))
    );
    if (url !== null) urls.push(url);
  }
  return urls;
}

/**
 * The URLs of a post or comment: the link-post URL first, then the body's,
 * deduplicated in first-seen order and capped at `MAX_URLS_PER_ITEM`.
 */
export function itemUrls(input: {
  body: string;
  linkUrl: string | null;
}): string[] {
  const link = input.linkUrl === null ? null : normalize(input.linkUrl);
  const all = [...(link === null ? [] : [link]), ...extractUrls(input.body)];
  return [...new Set(all)].slice(0, MAX_URLS_PER_ITEM);
}
