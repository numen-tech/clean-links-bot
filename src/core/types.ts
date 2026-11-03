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
