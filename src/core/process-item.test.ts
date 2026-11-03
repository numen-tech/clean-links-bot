import { describe, expect, it } from 'vitest';
import { processItem } from './process-item';
import { REPORT_REASON } from './render-reply';
import { createStore, type Store } from './store';
import { createFakeRedis } from './testing/fake-redis';
import type {
  CleanResult,
  InstallSettings,
  NewItem,
  ProcessDeps,
  ResolveOutcome,
} from './types';

const NOW = Date.UTC(2026, 10, 3, 12, 0, 0);

const SETTINGS: InstallSettings = {
  mode: 'reply',
  customFooter: '',
  allowDomains: [],
  denyDomains: [],
  repliesPerHour: 30,
};

function changed(
  original: string,
  cleaned: string
): Extract<CleanResult, { ok: true }> {
  return {
    ok: true,
    original,
    cleaned,
    changed: true,
    removedParams: [{ name: 'utm_source', purpose: 'Tracking parameter' }],
    resolved: false,
  };
}

function item(overrides: Partial<NewItem> = {}): NewItem {
  return {
    id: 't1_p',
    authorName: 'someone',
    authorIsApp: false,
    flagged: false,
    body: 'see https://e.com/a?utm_source=x',
    linkUrl: null,
    subreddit: 'CleanLinks',
    ...overrides,
  };
}

/** Records every store, resolver, Reddit and log call into one `calls` list. */
function setup(
  opts: {
    outcomes?: ResolveOutcome[];
    settings?: Partial<InstallSettings>;
    paused?: boolean;
    reply?: () => Promise<string>;
  } = {}
) {
  const calls: string[] = [];
  const logs: string[] = [];
  const replies: string[] = [];
  const reports: [string, string][] = [];
  const resolveInputs: Parameters<ProcessDeps['resolve']>[0][] = [];
  const real = createStore(createFakeRedis(() => NOW));
  const store = Object.fromEntries(
    Object.entries(real).map(([name, fn]) => [
      name,
      (...args: unknown[]) => {
        calls.push(name);
        return (fn as (...a: unknown[]) => unknown)(...args);
      },
    ])
  ) as Store;
  const outcomes = opts.outcomes ?? [
    {
      kind: 'ok',
      results: [changed('https://e.com/a?utm_source=x', 'https://e.com/a')],
    },
  ];
  const deps: ProcessDeps = {
    paused: opts.paused ?? false,
    settings: { ...SETTINGS, ...opts.settings },
    appUsername: 'clean-links-bot',
    store,
    async resolve(input) {
      calls.push('resolve');
      resolveInputs.push(input);
      const next = outcomes.shift();
      if (next === undefined) throw new Error('unexpected resolve');
      return next;
    },
    async reply(_parentId, text) {
      calls.push('reply');
      replies.push(text);
      return opts.reply ? opts.reply() : 't1_r';
    },
    async report(itemId, reason) {
      calls.push('report');
      reports.push([itemId, reason]);
    },
    log: (message) => logs.push(message),
    now: () => NOW,
  };
  const count = (name: string) => calls.filter((c) => c === name).length;
  return { deps, calls, logs, replies, reports, resolveInputs, count, real };
}

describe('processItem', () => {
  it('skips AutoModerator, App accounts and itself', async () => {
    const { deps, count } = setup();
    for (const it of [
      item({ authorName: 'automoderator' }),
      item({ authorIsApp: true }),
      item({ authorName: 'clean-links-bot' }),
    ]) {
      expect(await processItem(it, deps)).toBe('skipped-author');
    }
    expect(count('resolve')).toBe(0);
  });

  it('does nothing while paused and skips flagged items', async () => {
    const paused = setup({ paused: true });
    expect(await processItem(item(), paused.deps)).toBe('paused');
    expect(paused.calls).toEqual([]);
    const flagged = setup();
    expect(await processItem(item({ flagged: true }), flagged.deps)).toBe(
      'skipped-flagged'
    );
  });

  it('skips an item with no links', async () => {
    const { deps, count } = setup();
    expect(await processItem(item({ body: 'no links' }), deps)).toBe('no-urls');
    expect(count('claim')).toBe(0);
  });

  it('claims before resolving and before posting', async () => {
    const { deps, calls } = setup();
    expect(await processItem(item(), deps)).toBe('replied');
    expect(
      calls.filter((c) => ['claim', 'resolve', 'reply'].includes(c))
    ).toEqual(['claim', 'resolve', 'reply']);
  });

  it('posts once when the same item is processed twice concurrently', async () => {
    const { deps, count } = setup();
    const outcomes = await Promise.all([
      processItem(item(), deps),
      processItem(item(), deps),
    ]);
    expect(outcomes.sort()).toEqual(['duplicate', 'replied']);
    expect(count('reply')).toBe(1);
  });

  it('checks the cap before the resolver and does not queue', async () => {
    const { deps, count, logs, real } = setup({
      settings: { repliesPerHour: 30 },
    });
    for (let i = 0; i < 30; i++) await real.recordAction(NOW);
    expect(await processItem(item({ id: 't1_a' }), deps)).toBe('capped');
    expect(await processItem(item({ id: 't1_b' }), deps)).toBe('capped');
    expect(count('resolve')).toBe(0);
    expect(count('recordDrop')).toBe(2);
    expect(logs).toEqual(['hourly cap reached in r/CleanLinks']);
  });

  it('posts nothing when no link changed', async () => {
    const { deps, count } = setup({
      outcomes: [
        {
          kind: 'ok',
          results: [
            {
              ...changed('https://e.com/a', 'https://e.com/a'),
              changed: false,
            },
          ],
        },
      ],
    });
    expect(await processItem(item(), deps)).toBe('unchanged');
    expect(count('reply')).toBe(0);
    expect(count('recordAction')).toBe(0);
  });

  it('drops links the deny list excludes after resolving', async () => {
    const { deps, replies } = setup({
      settings: { denyDomains: ['evil.com'] },
      outcomes: [
        {
          kind: 'ok',
          results: [
            changed('https://bit.ly/1', 'https://evil.com/x'),
            changed('https://bit.ly/2', 'https://ok.com/y'),
          ],
        },
      ],
    });
    await processItem(
      item({ body: 'https://bit.ly/1 https://bit.ly/2' }),
      deps
    );
    expect(replies[0]).toContain('ok.com');
    expect(replies[0]).not.toContain('evil.com');
  });

  it('fails closed on halt and drop', async () => {
    const halted = setup({ outcomes: [{ kind: 'halt', status: 401 }] });
    expect(await processItem(item({ id: 't1_a' }), halted.deps)).toBe('halted');
    expect(await halted.real.isHalted()).toBe(true);
    expect(halted.calls).toContain('halt');
    expect(await processItem(item({ id: 't1_b' }), halted.deps)).toBe('halted');
    expect(halted.count('resolve')).toBe(1);
    expect(halted.count('reply')).toBe(0);
    expect(halted.logs).toEqual(['resolver 401; pausing 15 minutes']);

    const dropped = setup({
      outcomes: [
        { kind: 'drop', reason: 'rate-limited' },
        { kind: 'drop', reason: 'rate-limited' },
      ],
    });
    expect(await processItem(item({ id: 't1_a' }), dropped.deps)).toBe(
      'dropped'
    );
    expect(await processItem(item({ id: 't1_b' }), dropped.deps)).toBe(
      'dropped'
    );
    expect(dropped.count('reply')).toBe(0);
    expect(dropped.logs).toEqual(['resolver rate-limited']);
  });

  it('halts for 15 minutes', async () => {
    const { deps, real } = setup({ outcomes: [{ kind: 'halt', status: 503 }] });
    let halt: unknown[] = [];
    deps.store.halt = (...args) => {
      halt = args;
      return real.halt(...args);
    };
    await processItem(item(), deps);
    expect(halt).toEqual([900, NOW]);
  });

  it('records the reply pair for deletion', async () => {
    const { deps, real } = setup();
    await processItem(item({ id: 't1_p' }), deps);
    expect(await real.replyFor('t1_p')).toBe('t1_r');
  });

  it('never retries a failed post', async () => {
    const { deps, count } = setup({
      reply: () => Promise.reject(new Error('RATELIMIT')),
    });
    expect(await processItem(item(), deps)).toBe('post-failed');
    expect(await processItem(item(), deps)).toBe('duplicate');
    expect(count('reply')).toBe(1);
  });

  it('reports instead of replying in report mode', async () => {
    const { deps, count, reports, resolveInputs } = setup({
      settings: { mode: 'report' },
    });
    expect(await processItem(item(), deps)).toBe('reported');
    expect(reports).toEqual([['t1_p', REPORT_REASON]]);
    expect(count('reply')).toBe(0);
    expect(resolveInputs[0]?.mode).toBe('report');
  });

  it('logs counts only in dry-run mode', async () => {
    const { deps, count, logs, resolveInputs } = setup({
      settings: { mode: 'dry-run' },
    });
    expect(await processItem(item(), deps)).toBe('dry-run');
    expect(count('reply') + count('report')).toBe(0);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatch(
      /^\[dry-run\] r\/CleanLinks: would reply with 1 links/
    );
    expect(logs[0]).not.toContain('https://');
    expect(resolveInputs[0]?.mode).toBe('dry-run');
  });
});
