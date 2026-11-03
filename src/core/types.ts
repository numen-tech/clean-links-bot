import type { Store } from './store';

export type Mode = 'reply' | 'report' | 'dry-run';

export type InstallSettings = {
  mode: Mode;
  customFooter: string;
  allowDomains: string[];
  denyDomains: string[];
  repliesPerHour: number;
};

/** One parameter the route removed; `purpose` is English, no trailing period. */
export type RemovedParam = { name: string; purpose: string };

export type CleanResult =
  | {
      ok: true;
      original: string;
      cleaned: string;
      changed: boolean;
      removedParams: RemovedParam[];
      resolved: boolean;
    }
  | { ok: false; reason: 'invalid_url' | 'processing_failed' };

export type ResolveOutcome =
  | { kind: 'ok'; results: CleanResult[] }
  | { kind: 'halt'; status: 401 | 503 | 'no-bearer' }
  | {
      kind: 'drop';
      reason:
        'bad-request' | 'rate-limited' | 'timeout' | 'network' | 'bad-response';
    };

/** A link whose cleaned form differs from what was posted. */
export type ChangedLink = { cleaned: string; removedParams: RemovedParam[] };

export type NewItem = {
  id: `t1_${string}` | `t3_${string}`;
  authorName: string;
  authorIsApp: boolean;
  /** Spam, deleted, a redacted author, or a "[Removed by Reddit]" body. */
  flagged: boolean;
  body: string;
  linkUrl: string | null;
  subreddit: string;
};

export type ProcessDeps = {
  paused: boolean;
  settings: InstallSettings;
  appUsername: string;
  store: Store;
  resolve: (input: {
    urls: string[];
    subreddit: string;
    mode: Mode;
  }) => Promise<ResolveOutcome>;
  /** Posts a reply as the app and returns its ID. */
  reply: (parentId: string, text: string) => Promise<string>;
  report: (itemId: string, reason: string) => Promise<void>;
  log: (message: string) => void;
  now: () => number;
};

export type ProcessOutcome =
  | 'paused'
  | 'skipped-author'
  | 'skipped-flagged'
  | 'no-urls'
  | 'duplicate'
  | 'halted'
  | 'capped'
  | 'dropped'
  | 'unchanged'
  | 'replied'
  | 'reported'
  | 'dry-run'
  | 'post-failed';
