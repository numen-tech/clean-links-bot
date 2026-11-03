import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveUrls } from './resolver-client';
import type { CleanResult } from './types';

const ENDPOINT = 'https://api.cleanlinks.app/v1/reddit-bot/clean';

type Answer = Response | Error | 'hang' | { after: number; answer: Response };

function fakeFetch(answers: Answer[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const flight = { now: 0, max: 0 };
  const fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const answer = answers.shift();
    if (answer === undefined) throw new Error('unexpected fetch');
    if (answer !== 'hang' && 'after' in answer) {
      flight.max = Math.max(flight.max, ++flight.now);
      await new Promise((resolve) => setTimeout(resolve, answer.after));
      flight.now -= 1;
      return answer.answer;
    }
    if (answer === 'hang') {
      return new Promise<Response>((_, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError'))
        );
      });
    }
    if (answer instanceof Error) throw answer;
    return answer;
  }) as typeof globalThis.fetch;
  return { fetch, calls, flight };
}

function okResult(url: string): CleanResult {
  return {
    ok: true,
    original: url,
    cleaned: url,
    changed: false,
    removedParams: [],
    resolved: false,
  };
}

function okResponse(urls: string[], results = urls.map(okResult)) {
  return Response.json({ results });
}

const urlsOf = (n: number) =>
  Array.from({ length: n }, (_, i) => `https://e.com/${i}`);

function run(urls: string[], answers: Answer[], bearer = 'tok') {
  const fake = fakeFetch(answers);
  const outcome = resolveUrls(
    { urls, subreddit: 'CleanLinks', mode: 'reply' },
    { fetch: fake.fetch, endpoint: ENDPOINT, bearer }
  );
  return { outcome, calls: fake.calls, flight: fake.flight };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('resolveUrls', () => {
  it('sends the bearer, subreddit and mode in batches of 8', async () => {
    const urls = urlsOf(12);
    const { outcome, calls } = run(urls, [
      okResponse(urls.slice(0, 8)),
      okResponse(urls.slice(8)),
    ]);
    expect(await outcome).toEqual({
      kind: 'ok',
      results: urls.map(okResult),
    });
    expect(calls).toHaveLength(2);
    expect(calls.map((c) => JSON.parse(String(c.init.body)))).toEqual([
      { urls: urls.slice(0, 8), subreddit: 'CleanLinks', mode: 'reply' },
      { urls: urls.slice(8), subreddit: 'CleanLinks', mode: 'reply' },
    ]);
    for (const call of calls) {
      expect(call.url).toBe(ENDPOINT);
      expect(call.init.method).toBe('POST');
      expect(new Headers(call.init.headers).get('authorization')).toBe(
        'Bearer tok'
      );
      expect(new Headers(call.init.headers).get('content-type')).toBe(
        'application/json'
      );
    }
  });

  it('halts on 401, 503 and a missing bearer', async () => {
    expect(
      await run(urlsOf(1), [
        Response.json({ error: 'Unauthorized' }, { status: 401 }),
      ]).outcome
    ).toEqual({ kind: 'halt', status: 401 });
    expect(
      await run(urlsOf(1), [
        Response.json(
          { error: 'Reddit bot route not configured' },
          { status: 503 }
        ),
      ]).outcome
    ).toEqual({ kind: 'halt', status: 503 });
    const noBearer = run(urlsOf(1), [], '');
    expect(await noBearer.outcome).toEqual({
      kind: 'halt',
      status: 'no-bearer',
    });
    expect(noBearer.calls).toHaveLength(0);
  });

  it('drops the item on any other failure', async () => {
    const drop = async (answer: Answer) =>
      await run(urlsOf(1), [answer]).outcome;
    expect(await drop(Response.json({}, { status: 429 }))).toEqual({
      kind: 'drop',
      reason: 'rate-limited',
    });
    expect(await drop(Response.json({}, { status: 400 }))).toEqual({
      kind: 'drop',
      reason: 'bad-request',
    });
    expect(await drop(Response.json({}, { status: 500 }))).toEqual({
      kind: 'drop',
      reason: 'bad-response',
    });
    expect(await drop(Response.json({ results: [] }))).toEqual({
      kind: 'drop',
      reason: 'bad-response',
    });
    expect(await drop(new TypeError('fetch failed'))).toEqual({
      kind: 'drop',
      reason: 'network',
    });
  });

  it('times out a call that never settles', async () => {
    vi.useFakeTimers();
    const { outcome } = run(urlsOf(1), ['hang']);
    let settled = false;
    void outcome.then(() => (settled = true));
    // The route's worst case for 8 URLs: two waves of 4 at 8 s each.
    await vi.advanceTimersByTimeAsync(16_000);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(4000);
    expect(await outcome).toEqual({ kind: 'drop', reason: 'timeout' });
  });

  it('drops the whole item when a later batch is rate limited', async () => {
    const urls = urlsOf(12);
    const { outcome } = run(urls, [
      okResponse(urls.slice(0, 8)),
      Response.json({ retryAfterSeconds: 30 }, { status: 429 }),
    ]);
    expect(await outcome).toEqual({ kind: 'drop', reason: 'rate-limited' });
  });

  it('sends the batches of one item concurrently', async () => {
    vi.useFakeTimers();
    const urls = urlsOf(12);
    const { outcome, flight } = run(urls, [
      { after: 1000, answer: okResponse(urls.slice(0, 8)) },
      { after: 1000, answer: okResponse(urls.slice(8)) },
    ]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await outcome).toEqual({ kind: 'ok', results: urls.map(okResult) });
    expect(flight.max).toBe(2);
  });

  it('takes the first failure in batch order', async () => {
    vi.useFakeTimers();
    const urls = urlsOf(12);
    const { outcome } = run(urls, [
      { after: 2000, answer: Response.json({}, { status: 429 }) },
      Response.json({ error: 'Unauthorized' }, { status: 401 }),
    ]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await outcome).toEqual({ kind: 'drop', reason: 'rate-limited' });
  });

  it('never retries', async () => {
    const { outcome, calls } = run(urlsOf(1), [
      Response.json({}, { status: 500 }),
    ]);
    await outcome;
    expect(calls).toHaveLength(1);
  });

  it('keeps a per-URL failure in the results', async () => {
    const failed: CleanResult = { ok: false, reason: 'invalid_url' };
    const { outcome } = run(urlsOf(1), [okResponse(urlsOf(1), [failed])]);
    expect(await outcome).toEqual({ kind: 'ok', results: [failed] });
  });

  it('withholds a removed parameter name outside the route charset', async () => {
    const [url = ''] = urlsOf(1);
    const result = {
      ...okResult(url),
      changed: true,
      removedParams: [
        { name: 'utm_source', purpose: 'Tracking parameter' },
        { name: 'a b<script>', purpose: 'Tracking parameter' },
      ],
    };
    const { outcome } = run([url], [okResponse([url], [result])]);
    expect(await outcome).toEqual({
      kind: 'ok',
      results: [
        {
          ...result,
          removedParams: [
            { name: 'utm_source', purpose: 'Tracking parameter' },
          ],
        },
      ],
    });
  });
});
