import { RESOLVER_BATCH, RESOLVER_TIMEOUT_MS } from './constants';
import type { CleanResult, Mode, RemovedParam, ResolveOutcome } from './types';

const PARAM_NAME = /^[A-Za-z0-9_.-]{1,64}$/;
const FAILURE_REASONS = ['invalid_url', 'processing_failed'] as const;

type Failure = Exclude<ResolveOutcome, { kind: 'ok' }>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Re-checks the route's parameter-name charset, so nothing else is echoed. */
function parseRemovedParams(value: unknown): RemovedParam[] | null {
  if (!Array.isArray(value)) return null;
  return value.flatMap((p: unknown) =>
    isRecord(p) &&
    typeof p['name'] === 'string' &&
    PARAM_NAME.test(p['name']) &&
    typeof p['purpose'] === 'string'
      ? [{ name: p['name'], purpose: p['purpose'] }]
      : []
  );
}

function parseResult(value: unknown): CleanResult | null {
  if (!isRecord(value)) return null;
  if (value['ok'] === false) {
    const reason = FAILURE_REASONS.find((r) => r === value['reason']);
    return reason === undefined ? null : { ok: false, reason };
  }
  const { original, cleaned, changed, resolved } = value;
  const removedParams = parseRemovedParams(value['removedParams']);
  if (
    value['ok'] !== true ||
    typeof original !== 'string' ||
    typeof cleaned !== 'string' ||
    typeof changed !== 'boolean' ||
    typeof resolved !== 'boolean' ||
    removedParams === null
  ) {
    return null;
  }
  return { ok: true, original, cleaned, changed, removedParams, resolved };
}

function statusFailure(status: number): Failure {
  if (status === 401 || status === 503) return { kind: 'halt', status };
  if (status === 429) return { kind: 'drop', reason: 'rate-limited' };
  if (status === 400) return { kind: 'drop', reason: 'bad-request' };
  return { kind: 'drop', reason: 'bad-response' };
}

async function resolveBatch(
  body: { urls: string[]; subreddit: string; mode: Mode },
  deps: { fetch: typeof fetch; endpoint: string; bearer: string }
): Promise<CleanResult[] | Failure> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RESOLVER_TIMEOUT_MS);
  try {
    const response = await deps.fetch(deps.endpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${deps.bearer}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) return statusFailure(response.status);
    const json: unknown = await response.json();
    const raw = isRecord(json) ? json['results'] : undefined;
    if (!Array.isArray(raw) || raw.length !== body.urls.length) {
      return { kind: 'drop', reason: 'bad-response' };
    }
    const results = raw.map(parseResult);
    return results.every((r) => r !== null)
      ? results
      : { kind: 'drop', reason: 'bad-response' };
  } catch {
    return {
      kind: 'drop',
      reason: controller.signal.aborted ? 'timeout' : 'network',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Cleans URLs through the Numen resolver route in batches of
 * `RESOLVER_BATCH`, sent concurrently. Any failing batch decides the outcome
 * for the whole item (the first in batch order when several fail), so a
 * partial result is never acted on. Never retries.
 */
export async function resolveUrls(
  input: { urls: string[]; subreddit: string; mode: Mode },
  deps: { fetch: typeof fetch; endpoint: string; bearer: string }
): Promise<ResolveOutcome> {
  if (deps.bearer === '') return { kind: 'halt', status: 'no-bearer' };
  const batches: string[][] = [];
  for (let i = 0; i < input.urls.length; i += RESOLVER_BATCH) {
    batches.push(input.urls.slice(i, i + RESOLVER_BATCH));
  }
  const answers = await Promise.all(
    batches.map((urls) =>
      resolveBatch({ urls, subreddit: input.subreddit, mode: input.mode }, deps)
    )
  );
  const results: CleanResult[] = [];
  for (const answer of answers) {
    if (!Array.isArray(answer)) return answer;
    results.push(...answer);
  }
  return { kind: 'ok', results };
}
