import {
  CLAIM_TTL_SECONDS,
  REPLY_MAP_MS,
  SWEEP_LOOKAHEAD_MS,
} from './constants';

/** The subset of `@devvit/redis` the store uses. */
export type RedisLike = {
  incrBy(key: string, n: number): Promise<number>;
  expire(key: string, seconds: number): Promise<void>;
  get(key: string): Promise<string | undefined>;
  set(
    key: string,
    value: string,
    options?: { expiration?: Date }
  ): Promise<string>;
  hSet(key: string, fieldValues: { [field: string]: string }): Promise<number>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hDel(key: string, fields: string[]): Promise<number>;
  zAdd(key: string, member: { member: string; score: number }): Promise<number>;
  zRange(
    key: string,
    start: number,
    stop: number,
    options: { by: 'score'; limit?: { offset: number; count: number } }
  ): Promise<{ member: string; score: number }[]>;
  zRem(key: string, members: string[]): Promise<number>;
};

export type Store = {
  /** True only for the first caller within the claim window. */
  claim(itemId: string): Promise<boolean>;
  /** True only for the first caller within `ttlSeconds`; a log-once gate. */
  once(key: string, ttlSeconds: number): Promise<boolean>;
  isHalted(): Promise<boolean>;
  halt(seconds: number, now: number): Promise<void>;
  actionsThisHour(now: number): Promise<number>;
  recordAction(now: number): Promise<void>;
  /** True for the first drop this UTC hour. */
  recordDrop(now: number): Promise<boolean>;
  saveReply(parentId: string, replyId: string, now: number): Promise<void>;
  replyFor(parentId: string): Promise<string | undefined>;
  forgetReply(parentId: string): Promise<void>;
  /** Parent IDs whose pair expires within the sweep lookahead, oldest first. */
  dueReplies(now: number, limit: number): Promise<string[]>;
};

const HOUR_BUCKET_TTL_SECONDS = 2 * 60 * 60;
const REPLIES = 'replies';
const REPLIES_EXPIRY = 'replies:expiry';

/** `YYYYMMDDHH` in UTC. */
function hourKey(now: number): string {
  return new Date(now).toISOString().slice(0, 13).replace(/[-T]/g, '');
}

/**
 * Redis-backed state for one installation. Claims use `incrBy` + `expire`, so
 * concurrent deliveries of one event cannot both win. The reply map is a hash
 * plus a sorted set by expiry, neither with a Redis TTL, so a pair never
 * vanishes before the sweep has deleted its reply.
 */
export function createStore(redis: RedisLike): Store {
  const first = async (key: string, ttlSeconds: number) => {
    const n = await redis.incrBy(key, 1);
    if (n === 1) await redis.expire(key, ttlSeconds);
    return n === 1;
  };
  return {
    claim: (itemId) => first(`claim:${itemId}`, CLAIM_TTL_SECONDS),
    once: (key, ttlSeconds) => first(`once:${key}`, ttlSeconds),
    async isHalted() {
      return (await redis.get('halt')) !== undefined;
    },
    async halt(seconds, now) {
      await redis.set('halt', '1', {
        expiration: new Date(now + seconds * 1000),
      });
    },
    async actionsThisHour(now) {
      return Number((await redis.get(`actions:${hourKey(now)}`)) ?? 0);
    },
    async recordAction(now) {
      const key = `actions:${hourKey(now)}`;
      await redis.incrBy(key, 1);
      await redis.expire(key, HOUR_BUCKET_TTL_SECONDS);
    },
    recordDrop: (now) =>
      first(`drops:${hourKey(now)}`, HOUR_BUCKET_TTL_SECONDS),
    async saveReply(parentId, replyId, now) {
      await redis.hSet(REPLIES, { [parentId]: replyId });
      await redis.zAdd(REPLIES_EXPIRY, {
        member: parentId,
        score: now + REPLY_MAP_MS,
      });
    },
    replyFor: (parentId) => redis.hGet(REPLIES, parentId),
    async forgetReply(parentId) {
      await redis.hDel(REPLIES, [parentId]);
      await redis.zRem(REPLIES_EXPIRY, [parentId]);
    },
    async dueReplies(now, limit) {
      const due = await redis.zRange(
        REPLIES_EXPIRY,
        0,
        now + SWEEP_LOOKAHEAD_MS,
        {
          by: 'score',
          limit: { offset: 0, count: limit },
        }
      );
      return due.map(({ member }) => member);
    },
  };
}
