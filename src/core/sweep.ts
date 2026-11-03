import { SWEEP_BATCH } from './constants';
import { handleItemGone } from './item-gone';
import type { Store } from './store';

/**
 * Deletes up to `SWEEP_BATCH` replies whose parent-to-reply pair expires
 * within the lookahead, so no reply outlives its lookup. Returns the count.
 */
export async function sweepExpiringReplies(
  deps: {
    store: Store;
    deleteComment: (id: string) => Promise<void>;
    log: (m: string) => void;
  },
  now: number
): Promise<number> {
  let deleted = 0;
  for (const parentId of await deps.store.dueReplies(now, SWEEP_BATCH)) {
    if (
      (await handleItemGone({ itemId: parentId }, deps)) === 'deleted-reply'
    ) {
      deleted += 1;
    }
  }
  return deleted;
}
