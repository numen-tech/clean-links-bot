import { describe, expect, it } from 'vitest';
import { REPLY_MAP_MS, SWEEP_LOOKAHEAD_MS } from './constants';
import { createStore } from './store';
import { createFakeRedis } from './testing/fake-redis';

const T0 = Date.UTC(2026, 10, 3, 12, 0, 0);
const HOUR = 60 * 60 * 1000;

function setup() {
  const clock = { now: T0 };
  const store = createStore(createFakeRedis(() => clock.now));
  return { clock, store };
}

describe('createStore', () => {
  it('lets only the first caller claim an item until the claim expires', async () => {
    const { clock, store } = setup();
    expect(await store.claim('t1_a')).toBe(true);
    expect(await store.claim('t1_a')).toBe(false);
    clock.now += 7 * 24 * HOUR + 1000;
    expect(await store.claim('t1_a')).toBe(true);
  });

  it('counts actions per UTC hour', async () => {
    const { store } = setup();
    await store.recordAction(T0);
    await store.recordAction(T0 + 59 * 60 * 1000);
    expect(await store.actionsThisHour(T0 + 30 * 60 * 1000)).toBe(2);
    expect(await store.actionsThisHour(T0 + HOUR)).toBe(0);
  });

  it('reports the first drop of each hour', async () => {
    const { store } = setup();
    expect(await store.recordDrop(T0)).toBe(true);
    expect(await store.recordDrop(T0 + 1000)).toBe(false);
    expect(await store.recordDrop(T0 + HOUR)).toBe(true);
  });

  it('halts for the given number of seconds', async () => {
    const { clock, store } = setup();
    await store.halt(900, clock.now);
    expect(await store.isHalted()).toBe(true);
    clock.now += 901 * 1000;
    expect(await store.isHalted()).toBe(false);
  });

  it('keeps a reply pair until it is due for the sweep, then forgets it', async () => {
    const { store } = setup();
    await store.saveReply('t3_p', 't1_r', T0);
    expect(await store.replyFor('t3_p')).toBe('t1_r');
    expect(await store.dueReplies(T0, 50)).toEqual([]);
    const due = T0 + REPLY_MAP_MS - SWEEP_LOOKAHEAD_MS;
    expect(await store.dueReplies(due, 50)).toEqual(['t3_p']);
    await store.forgetReply('t3_p');
    expect(await store.replyFor('t3_p')).toBeUndefined();
    expect(await store.dueReplies(due, 50)).toEqual([]);
  });

  it('returns at most limit due replies, oldest first', async () => {
    const { store } = setup();
    for (let i = 59; i >= 0; i--)
      await store.saveReply(`t1_${i}`, `t1_r${i}`, T0 + i);
    const due = await store.dueReplies(T0 + 60 + REPLY_MAP_MS, 50);
    expect(due).toEqual(Array.from({ length: 50 }, (_, i) => `t1_${i}`));
  });
});
