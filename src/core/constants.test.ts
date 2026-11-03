import { describe, expect, it } from 'vitest';
import {
  MAX_REPLIES_PER_HOUR,
  RESOLVER_BATCH,
  RESOLVER_TIMEOUT_MS,
  SWEEP_BATCH,
} from './constants';

describe('constants', () => {
  it("waits for the route's worst case and stays inside the 30 s request budget", () => {
    // The route resolves 4 URLs at once, each under an 8 s deadline.
    const routeWorstCaseMs = Math.ceil(RESOLVER_BATCH / 4) * 8000;
    expect(RESOLVER_BATCH).toBe(8);
    expect(RESOLVER_TIMEOUT_MS).toBeGreaterThan(routeWorstCaseMs);
    // Batches run concurrently, so one call's timeout bounds the item.
    expect(RESOLVER_TIMEOUT_MS).toBeLessThanOrEqual(20_000);
  });

  it('sweeps at least as many replies an hour as the highest cap can post', () => {
    expect(SWEEP_BATCH).toBeGreaterThanOrEqual(MAX_REPLIES_PER_HOUR);
  });
});
