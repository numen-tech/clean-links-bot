import type {
  OnAutomoderatorFilterCommentRequest,
  OnAutomoderatorFilterPostRequest,
  OnCommentCreateRequest,
  OnCommentDeleteRequest,
  OnPostCreateRequest,
  OnPostDeleteRequest,
  UserV2,
} from '@devvit/web/shared';
import type { NewItem } from '../core/types';

const ACCOUNT_TYPE_APP = 3;

/** JSON payloads may carry the enum as its number or its name. */
function isAppAccount(author: UserV2): boolean {
  const type: unknown = author.accountType;
  return type === ACCOUNT_TYPE_APP || type === 'ACCOUNT_TYPE_APP';
}

function isComment(id: string): id is `t1_${string}` {
  return id.startsWith('t1_');
}

function isPost(id: string): id is `t3_${string}` {
  return id.startsWith('t3_');
}

/** Maps a create trigger to a plain item, or null when a part is missing. */
export function toNewItem(
  event: OnCommentCreateRequest | OnPostCreateRequest
): NewItem | null {
  const { author } = event;
  const subreddit = event.subreddit?.name;
  if (author === undefined || subreddit === undefined) return null;
  let item: Pick<NewItem, 'id' | 'body' | 'linkUrl'> & { removed: boolean };
  if ('comment' in event && event.comment !== undefined) {
    const { id, body, spam, deleted } = event.comment;
    if (!isComment(id)) return null;
    item = { id, body, linkUrl: null, removed: spam || deleted };
  } else if (event.post !== undefined) {
    const { id, selftext, url, isSelf, spam, deleted } = event.post;
    if (!isPost(id)) return null;
    item = {
      id,
      body: selftext,
      linkUrl: isSelf || url === '' ? null : url,
      removed: spam || deleted,
    };
  } else {
    return null;
  }
  return {
    id: item.id,
    authorName: author.name,
    authorIsApp: isAppAccount(author),
    flagged:
      item.removed ||
      author.name === '[redacted]' ||
      item.body.trim() === '[Removed by Reddit]',
    body: item.body,
    linkUrl: item.linkUrl,
    subreddit,
  };
}

/** Maps a delete or AutoModerator filter trigger to the item that went away. */
export function toGoneInput(
  event:
    | OnCommentDeleteRequest
    | OnPostDeleteRequest
    | OnAutomoderatorFilterCommentRequest
    | OnAutomoderatorFilterPostRequest
): { itemId: string; parentId?: string } | null {
  if ('commentId' in event && event.commentId) {
    return { itemId: event.commentId, parentId: event.parentId };
  }
  if ('postId' in event && event.postId) return { itemId: event.postId };
  if ('comment' in event && event.comment?.id) {
    return { itemId: event.comment.id };
  }
  if ('post' in event && event.post?.id) return { itemId: event.post.id };
  return null;
}
