import type { Store } from './store';

/**
 * Handles a post or comment that was deleted, removed or filtered. When it
 * was the parent of one of our replies, the reply is deleted and the pair
 * forgotten, even if the reply is already gone. When it was our own reply,
 * the pair is forgotten and nothing is reposted.
 */
export async function handleItemGone(
  input: { itemId: string; parentId?: string },
  deps: {
    store: Store;
    deleteComment: (id: string) => Promise<void>;
    log: (m: string) => void;
  }
): Promise<'deleted-reply' | 'forgot-own-reply' | 'none'> {
  const { store } = deps;
  if (
    input.parentId !== undefined &&
    (await store.replyFor(input.parentId)) === input.itemId
  ) {
    await store.forgetReply(input.parentId);
    deps.log('our reply was removed; not reposting');
    return 'forgot-own-reply';
  }
  const replyId = await store.replyFor(input.itemId);
  if (replyId === undefined) return 'none';
  try {
    await deps.deleteComment(replyId);
  } catch (error) {
    deps.log(
      `could not delete our reply: ${error instanceof Error ? error.name : 'unknown'}`
    );
  }
  await store.forgetReply(input.itemId);
  return 'deleted-reply';
}
