import { describe, expect, it } from 'vitest';
import { handleItemGone } from './item-gone';
import { createStore } from './store';
import { createFakeRedis } from './testing/fake-redis';

const NOW = Date.UTC(2026, 10, 3, 12, 0, 0);

function setup(deleteComment: (id: string) => Promise<void> = async () => {}) {
  const store = createStore(createFakeRedis(() => NOW));
  const deleted: string[] = [];
  const logs: string[] = [];
  const deps = {
    store,
    deleteComment: (id: string) => {
      deleted.push(id);
      return deleteComment(id);
    },
    log: (m: string) => logs.push(m),
  };
  return { store, deps, deleted, logs };
}

describe('handleItemGone', () => {
  it('deletes our reply when its parent goes, once', async () => {
    const { store, deps, deleted } = setup();
    await store.saveReply('t3_p', 't1_r', NOW);
    expect(await handleItemGone({ itemId: 't3_p' }, deps)).toBe(
      'deleted-reply'
    );
    expect(deleted).toEqual(['t1_r']);
    expect(await store.replyFor('t3_p')).toBeUndefined();
    expect(await handleItemGone({ itemId: 't3_p' }, deps)).toBe('none');
    expect(deleted).toEqual(['t1_r']);
  });

  it('deletes the map entry even when our reply is already gone', async () => {
    const { store, deps } = setup(() => Promise.reject(new Error('gone')));
    await store.saveReply('t3_p', 't1_r', NOW);
    expect(await handleItemGone({ itemId: 't3_p' }, deps)).toBe(
      'deleted-reply'
    );
    expect(await store.replyFor('t3_p')).toBeUndefined();
  });

  it('never reposts when Reddit removes our reply', async () => {
    const { store, deps, deleted, logs } = setup();
    await store.saveReply('t1_p', 't1_r', NOW);
    expect(
      await handleItemGone({ itemId: 't1_r', parentId: 't1_p' }, deps)
    ).toBe('forgot-own-reply');
    expect(await store.replyFor('t1_p')).toBeUndefined();
    expect(deleted).toEqual([]);
    expect(logs).toEqual(['our reply was removed; not reposting']);
  });
});
