import {
  context,
  reddit,
  redis,
  settings,
  type Comment,
  type Post,
} from '@devvit/web/server';
import { isT1, isT3 } from '@devvit/web/shared';
import { resolveUrls } from '../core/resolver-client';
import { parseInstallSettings } from '../core/settings';
import { createStore, type Store } from '../core/store';
import type { ProcessDeps } from '../core/types';

const RESOLVER_ENDPOINT = 'https://api.cleanlinks.app/v1/reddit-bot/clean';

const log = (message: string) => console.log(message);

async function getThing(id: string): Promise<Post | Comment> {
  if (isT1(id)) return reddit.getCommentById(id);
  if (isT3(id)) return reddit.getPostById(id);
  throw new TypeError('not a post or comment ID');
}

async function deleteComment(id: string): Promise<void> {
  if (!isT1(id)) throw new TypeError('not a comment ID');
  await (await reddit.getCommentById(id)).delete();
}

/** SDK wiring for `processItem`; call inside a request. */
export async function makeProcessDeps(): Promise<ProcessDeps> {
  const values = await settings.getAll<Record<string, unknown>>();
  const bearer = values['resolverBearerToken'];
  return {
    paused: values['paused'] === true,
    settings: parseInstallSettings(values),
    appUsername: context.appSlug,
    store: createStore(redis),
    resolve: (input) =>
      resolveUrls(input, {
        fetch,
        endpoint: RESOLVER_ENDPOINT,
        bearer: typeof bearer === 'string' ? bearer : '',
      }),
    async reply(parentId, text) {
      if (!isT1(parentId) && !isT3(parentId)) {
        throw new TypeError('not a post or comment ID');
      }
      const comment = await reddit.submitComment({
        id: parentId,
        text,
        runAs: 'APP',
      });
      return comment.id;
    },
    async report(itemId, reason) {
      await reddit.report(await getThing(itemId), { reason });
    },
    log,
    now: Date.now,
  };
}

/** SDK wiring for `handleItemGone` and the sweep; call inside a request. */
export function makeGoneDeps(): {
  store: Store;
  deleteComment: (id: string) => Promise<void>;
  log: (m: string) => void;
} {
  return { store: createStore(redis), deleteComment, log };
}
