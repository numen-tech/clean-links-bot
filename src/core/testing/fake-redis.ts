import type { RedisLike } from '../store';

/**
 * In-memory `RedisLike` whose string keys expire on the given clock.
 * Hashes and sorted sets never expire; the store gives them no TTL.
 */
export function createFakeRedis(now: () => number): RedisLike {
  const strings = new Map<string, { value: string; expiresAt?: number }>();
  const hashes = new Map<string, Map<string, string>>();
  const zsets = new Map<string, Map<string, number>>();

  const live = (key: string) => {
    const entry = strings.get(key);
    if (entry?.expiresAt !== undefined && entry.expiresAt <= now()) {
      strings.delete(key);
      return undefined;
    }
    return entry;
  };
  const hash = (key: string) => hashes.get(key) ?? new Map<string, string>();
  const zset = (key: string) => zsets.get(key) ?? new Map<string, number>();

  return {
    async incrBy(key, n) {
      const entry = live(key);
      const value = Number(entry?.value ?? 0) + n;
      strings.set(key, { ...entry, value: String(value) });
      return value;
    },
    async expire(key, seconds) {
      const entry = live(key);
      if (entry) entry.expiresAt = now() + seconds * 1000;
    },
    async get(key) {
      return live(key)?.value;
    },
    async set(key, value, options) {
      const expiresAt = options?.expiration?.getTime();
      strings.set(
        key,
        expiresAt === undefined ? { value } : { value, expiresAt }
      );
      return 'OK';
    },
    async hSet(key, fieldValues) {
      const h = hash(key);
      for (const [field, value] of Object.entries(fieldValues))
        h.set(field, value);
      hashes.set(key, h);
      return Object.keys(fieldValues).length;
    },
    async hGet(key, field) {
      return hashes.get(key)?.get(field);
    },
    async hDel(key, fields) {
      const h = hash(key);
      return fields.filter((f) => h.delete(f)).length;
    },
    async zAdd(key, member) {
      const z = zset(key);
      z.set(member.member, member.score);
      zsets.set(key, z);
      return 1;
    },
    async zRange(key, start, stop, options) {
      const entries = [...zset(key)]
        .map(([member, score]) => ({ member, score }))
        .filter(({ score }) => score >= Number(start) && score <= Number(stop))
        .sort((a, b) => a.score - b.score);
      const { offset, count } = options.limit ?? { offset: 0, count: Infinity };
      return entries.slice(offset, offset + count);
    },
    async zRem(key, members) {
      const z = zset(key);
      return members.filter((m) => z.delete(m)).length;
    },
  };
}
