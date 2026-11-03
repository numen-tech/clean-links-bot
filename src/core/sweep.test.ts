import { describe, expect, it } from 'vitest';
import { REPLY_MAP_MS, SWEEP_LOOKAHEAD_MS } from './constants';
import { createStore } from './store';
import { sweepExpiringReplies } from './sweep';
import { createFakeRedis } from './testing/fake-redis';

const T0 = Date.UTC(2026, 10, 3, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

function setup(deleteComment: (id: string) => Promise<void> = async () => {}) {
  const store = createStore(createFakeRedis(() => T0));
  const deleted: string[] = [];
  const deps = {
    store,
    deleteComment: (id: string) => {
      deleted.push(id);
      return deleteComment(id);
    },
    log: () => {},
  };
  return { store, deps, deleted };
}

describe('sweepExpiringReplies', () => {
  it('deletes only replies whose pair expires within the next day', async () => {
    const { store, deps, deleted } = setup();
    await store.saveReply('t3_a', 't1_ra', T0);
    await store.saveReply('t3_b', 't1_rb', T0 + 2 * DAY);
    const now = T0 + REPLY_MAP_MS - SWEEP_LOOKAHEAD_MS;
    expect(await sweepExpiringReplies(deps, now)).toBe(1);
    expect(deleted).toEqual(['t1_ra']);
    expect(await store.replyFor('t3_a')).toBeUndefined();
    expect(await store.replyFor('t3_b')).toBe('t1_rb');
  });

  it('deletes at most 50 a run', async () => {
    const { store, deps } = setup();
    for (let i = 0; i < 60; i++)
      await store.saveReply(`t3_${i}`, `t1_r${i}`, T0);
    const now = T0 + REPLY_MAP_MS;
    expect(await sweepExpiringReplies(deps, now)).toBe(50);
    expect(await sweepExpiringReplies(deps, now)).toBe(10);
  });

  it('forgets and counts a pair whose reply is already gone', async () => {
    const { store, deps } = setup(() => Promise.reject(new Error('gone')));
    await store.saveReply('t3_a', 't1_ra', T0);
    expect(await sweepExpiringReplies(deps, T0 + REPLY_MAP_MS)).toBe(1);
    expect(await store.replyFor('t3_a')).toBeUndefined();
  });
});
