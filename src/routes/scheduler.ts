import { Hono } from 'hono';
import type { TaskResponse } from '@devvit/web/server';
import { sweepExpiringReplies } from '../core/sweep';
import { makeGoneDeps } from '../server/deps';

export const scheduler = new Hono();

scheduler.post('/sweep-replies', async (c) => {
  try {
    const deleted = await sweepExpiringReplies(makeGoneDeps(), Date.now());
    if (deleted > 0) console.log(`sweep deleted ${deleted} replies`);
  } catch (error) {
    console.log(
      `sweep-replies failed: ${error instanceof Error ? error.name : 'unknown'}`
    );
  }
  return c.json<TaskResponse>({}, 200);
});
