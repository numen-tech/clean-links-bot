import { Hono } from 'hono';
import type {
  OnAutomoderatorFilterCommentRequest,
  OnAutomoderatorFilterPostRequest,
  OnCommentCreateRequest,
  OnCommentDeleteRequest,
  OnPostCreateRequest,
  OnPostDeleteRequest,
  TriggerResponse,
} from '@devvit/web/shared';
import { handleItemGone } from '../core/item-gone';
import { processItem } from '../core/process-item';
import { toGoneInput, toNewItem } from '../server/adapters';
import { makeGoneDeps, makeProcessDeps } from '../server/deps';

export const triggers = new Hono();

const HOUR_SECONDS = 60 * 60;

/** Runs a handler, logging a failure's error class once an hour per route. */
async function guarded(route: string, handler: () => Promise<unknown>) {
  try {
    await handler();
  } catch (error) {
    const name = error instanceof Error ? error.name : 'unknown';
    const { store } = makeGoneDeps();
    if (
      await store.once(`error:${route}:${name}`, HOUR_SECONDS).catch(() => true)
    ) {
      console.log(`${route} failed: ${name}`);
    }
  }
}

function onCreate(route: string) {
  triggers.post(`/${route}`, async (c) => {
    await guarded(route, async () => {
      const item = toNewItem(
        await c.req.json<OnCommentCreateRequest | OnPostCreateRequest>()
      );
      if (item !== null) await processItem(item, await makeProcessDeps());
    });
    return c.json<TriggerResponse>({}, 200);
  });
}

function onGone(route: string) {
  triggers.post(`/${route}`, async (c) => {
    await guarded(route, async () => {
      const input = toGoneInput(
        await c.req.json<
          | OnCommentDeleteRequest
          | OnPostDeleteRequest
          | OnAutomoderatorFilterCommentRequest
          | OnAutomoderatorFilterPostRequest
        >()
      );
      if (input !== null) await handleItemGone(input, makeGoneDeps());
    });
    return c.json<TriggerResponse>({}, 200);
  });
}

onCreate('post-create');
onCreate('comment-create');
onGone('post-delete');
onGone('comment-delete');
onGone('automod-filter-post');
onGone('automod-filter-comment');
