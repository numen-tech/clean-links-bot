import { describe, expect, it } from 'vitest';
import {
  MAX_REPLIES_PER_HOUR,
  MAX_URLS_PER_ITEM,
  RESOLVER_BATCH,
  RESOLVER_TIMEOUT_MS,
  SWEEP_BATCH,
} from './constants';

describe('constants', () => {
  it('keeps the sequential resolver calls inside the 30 s request budget', () => {
    expect(RESOLVER_BATCH).toBe(8);
    expect(
      Math.ceil(MAX_URLS_PER_ITEM / RESOLVER_BATCH) * RESOLVER_TIMEOUT_MS
    ).toBeLessThanOrEqual(20_000);
  });

  it('sweeps at least as many replies an hour as the highest cap can post', () => {
    expect(SWEEP_BATCH).toBeGreaterThanOrEqual(MAX_REPLIES_PER_HOUR);
  });
});
