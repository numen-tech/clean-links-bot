/** The bot's public docs page; the reply footer always links here. */
export const HUB_URL = 'https://cleanlinks.app/en/reddit-bot';
/** How long a claimed item ID stays in Redis to dedupe repeated deliveries. */
export const CLAIM_TTL_SECONDS = 7 * 24 * 60 * 60;
/** How long a parent-ID to reply-ID pair is kept before the sweep deletes the reply. */
export const REPLY_MAP_MS = 365 * 24 * 60 * 60 * 1000;
/** The sweep deletes replies whose pair expires within this window. */
export const SWEEP_LOOKAHEAD_MS = 24 * 60 * 60 * 1000;
/** Replies deleted per hourly sweep run. */
export const SWEEP_BATCH = 50;
/** URLs per resolver call: the route's cap. */
export const RESOLVER_BATCH = 8;
/** URLs considered per post or comment; the rest are skipped. */
export const MAX_URLS_PER_ITEM = 16;
/** The route's per-URL length cap. */
export const MAX_URL_LENGTH = 4096;
/**
 * Client-side deadline for one resolver call. The route resolves 4 URLs at
 * once, each under an 8 s deadline (`apps/api-server/src/routes/reddit-bot.ts`
 * in numen-sites), so a full call of 8 can take about 16 s. Batches run
 * concurrently, so this also bounds a whole item inside Devvit's 30 s limit.
 */
export const RESOLVER_TIMEOUT_MS = 20_000;
/** How long the install stops calling the resolver after a 401 or 503. */
export const HALT_SECONDS = 15 * 60;
export const DEFAULT_REPLIES_PER_HOUR = 30;
export const MAX_REPLIES_PER_HOUR = 50;
/** Reddit's comment length limit. */
export const REPLY_CHAR_LIMIT = 10000;
