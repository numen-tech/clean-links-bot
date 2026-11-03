import { HALT_SECONDS } from './constants';
import { linkPassesDomainLists } from './domain-filter';
import { itemUrls } from './extract-urls';
import { FOOTER_VARIANT } from './footer-variant';
import { REPORT_REASON, renderReply } from './render-reply';
import type { NewItem, ProcessDeps, ProcessOutcome } from './types';

const HOUR_SECONDS = 60 * 60;

function isSkippedAuthor(item: NewItem, appUsername: string): boolean {
  const name = item.authorName.toLowerCase();
  return (
    item.authorIsApp ||
    name === 'automoderator' ||
    name === appUsername.toLowerCase()
  );
}

/**
 * Handles one new post or comment. The item is claimed before the resolver is
 * called, so a repeated delivery never reaches the route or posts twice, and a
 * failed post is a miss, never retried. The hourly cap is checked before the
 * resolver; capped items are counted, not queued.
 */
export async function processItem(
  item: NewItem,
  deps: ProcessDeps
): Promise<ProcessOutcome> {
  const { store, settings } = deps;
  const sub = item.subreddit;
  if (deps.paused) return 'paused';
  if (isSkippedAuthor(item, deps.appUsername)) return 'skipped-author';
  if (item.flagged) return 'skipped-flagged';
  const urls = itemUrls(item);
  if (urls.length === 0) return 'no-urls';
  if (!(await store.claim(item.id))) return 'duplicate';
  if (await store.isHalted()) return 'halted';
  const now = deps.now();
  if ((await store.actionsThisHour(now)) >= settings.repliesPerHour) {
    if (await store.recordDrop(now)) deps.log(`hourly cap reached in r/${sub}`);
    return 'capped';
  }

  const outcome = await deps.resolve({
    urls,
    subreddit: sub,
    mode: settings.mode,
  });
  if (outcome.kind === 'halt') {
    await store.halt(HALT_SECONDS, now);
    if (await store.once('resolver-halt', HALT_SECONDS)) {
      deps.log(`resolver ${outcome.status}; pausing 15 minutes`);
    }
    return 'halted';
  }
  if (outcome.kind === 'drop') {
    if (await store.once(`resolver-drop:${outcome.reason}`, HOUR_SECONDS)) {
      deps.log(`resolver ${outcome.reason}`);
    }
    return 'dropped';
  }

  const links = outcome.results.flatMap((r) =>
    r.ok && r.changed && linkPassesDomainLists(r.original, r.cleaned, settings)
      ? [{ cleaned: r.cleaned, removedParams: r.removedParams }]
      : []
  );
  if (links.length === 0) return 'unchanged';
  const text = renderReply(links, {
    customFooter: settings.customFooter,
    variant: FOOTER_VARIANT,
  });

  let result: ProcessOutcome;
  try {
    if (settings.mode === 'reply') {
      await store.saveReply(item.id, await deps.reply(item.id, text), now);
      result = 'replied';
    } else if (settings.mode === 'report') {
      await deps.report(item.id, REPORT_REASON);
      result = 'reported';
    } else {
      const names = [
        ...new Set(links.flatMap((l) => l.removedParams.map((p) => p.name))),
      ];
      deps.log(
        `[dry-run] r/${sub}: would reply with ${links.length} links, removed ${names.join(', ') || 'none'}, ${text.length} chars`
      );
      result = 'dry-run';
    }
  } catch (error) {
    if (await store.once(`${settings.mode}-failed`, HOUR_SECONDS)) {
      deps.log(
        `${settings.mode} failed in r/${sub}: ${error instanceof Error ? error.name : 'unknown'}`
      );
    }
    return 'post-failed';
  }
  await store.recordAction(now);
  return result;
}
