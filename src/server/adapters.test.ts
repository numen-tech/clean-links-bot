import { describe, expect, it } from 'vitest';
import type {
  OnCommentCreateRequest,
  OnCommentDeleteRequest,
  OnPostCreateRequest,
} from '@devvit/web/shared';
import { toGoneInput, toNewItem } from './adapters';

type CommentEvent = {
  comment?: Record<string, unknown>;
  author?: Record<string, unknown>;
  subreddit?: Record<string, unknown>;
};

const commentEvent = (overrides: CommentEvent = {}) =>
  ({
    comment: { id: 't1_a', body: 'x', spam: false, deleted: false },
    author: { name: 'u', accountType: 1 },
    subreddit: { name: 'CleanLinks' },
    ...overrides,
  }) as unknown as OnCommentCreateRequest;

const postEvent = (post: Record<string, unknown>) =>
  ({
    post: { id: 't3_p', spam: false, deleted: false, ...post },
    author: { name: 'u', accountType: 1 },
    subreddit: { name: 'CleanLinks' },
  }) as unknown as OnPostCreateRequest;

describe('toNewItem', () => {
  it('maps a comment', () => {
    expect(toNewItem(commentEvent())).toEqual({
      id: 't1_a',
      authorName: 'u',
      authorIsApp: false,
      flagged: false,
      body: 'x',
      linkUrl: null,
      subreddit: 'CleanLinks',
    });
  });

  it('recognises App accounts by number or enum name', () => {
    for (const accountType of [3, 'ACCOUNT_TYPE_APP']) {
      const item = toNewItem(
        commentEvent({ author: { name: 'u', accountType } })
      );
      expect(item?.authorIsApp).toBe(true);
    }
  });

  it('takes the link of a link post and none of a self post', () => {
    const url = 'https://e.com/?utm_source=x';
    expect(
      toNewItem(postEvent({ selftext: '', url, isSelf: false }))?.linkUrl
    ).toBe(url);
    expect(
      toNewItem(
        postEvent({
          selftext: 'hi',
          url: 'https://reddit.com/r/x',
          isSelf: true,
        })
      )?.linkUrl
    ).toBeNull();
  });

  it('flags spam, deleted, redacted and removed items', () => {
    const base = { id: 't1_a', body: 'x', spam: false, deleted: false };
    for (const event of [
      commentEvent({ comment: { ...base, spam: true } }),
      commentEvent({ comment: { ...base, deleted: true } }),
      commentEvent({ author: { name: '[redacted]', accountType: 1 } }),
      commentEvent({ comment: { ...base, body: '[Removed by Reddit]' } }),
    ]) {
      expect(toNewItem(event)?.flagged).toBe(true);
    }
  });

  it('returns null without an author', () => {
    const event = commentEvent();
    delete event.author;
    expect(toNewItem(event)).toBeNull();
  });
});

describe('toGoneInput', () => {
  it('maps comment and post deletes', () => {
    expect(
      toGoneInput({
        commentId: 't1_c',
        parentId: 't3_p',
        postId: 't3_p',
      } as OnCommentDeleteRequest)
    ).toEqual({ itemId: 't1_c', parentId: 't3_p' });
    expect(
      toGoneInput({
        type: 'PostDelete',
        postId: 't3_p',
      } as unknown as OnCommentDeleteRequest)
    ).toEqual({ itemId: 't3_p' });
  });

  it('maps an AutoModerator comment filter to the gone handler', () => {
    expect(
      toGoneInput({
        type: 'AutomoderatorFilterComment',
        comment: { id: 't1_a' },
      } as unknown as OnCommentDeleteRequest)
    ).toEqual({ itemId: 't1_a' });
  });
});
