# Clean Links bot

`u/clean-links-bot` is a Devvit app for Reddit moderators. Once a subreddit installs it, the bot reads each new post and comment for links, has them cleaned, and replies with the clean version whenever cleaning changed something. It strips tracking and affiliate parameters, follows short links and redirect wrappers, and expands Reddit's `/s/` share links to the post they point at.

The bot replies once per post or comment, in English. It skips AutoModerator, accounts that carry Reddit's App label, and its own replies. Links formatted as code are left alone.

Here is a typical reply to a Reddit link shared from the iPhone app:

```text
Cleaned link: https://www.reddit.com/r/CleanLinks/comments/1abc2de/example_post/

Removed: share_id (Reddit share tracking ID), utm_content (Marketing campaign content variant), utm_medium (Marketing campaign medium label), utm_name (Marketing campaign tracking tag), utm_source (Marketing campaign source label), utm_term (Marketing campaign keyword)

Clean Links bot · what this is and what it stores: cleanlinks.app/en/reddit-bot
```

On Reddit, the last line renders in superscript. Every reply ends with it, and it points to the bot's documentation page.

The bot is for subreddits where people share links from apps and websites that add tracking to them: news, tech, hobby and discussion communities. It is a poor fit for deal and review subreddits, because it removes affiliate parameters too, and there is no setting to keep them.

## Install and Settings

Moderators install the bot from Reddit's App Directory. It acts only in subreddits that installed it and follows the settings their moderators choose:

- **Mode.** `reply` (the default, "Reply with the cleaned link") posts the reply. `report` ("Report to moderators") reports the post or comment to the subreddit's moderators instead. `dry-run` ("Dry run (log only)") posts and reports nothing and writes one log line of counts per item. In `report` and `dry-run` the bot still sends links to the server, because it needs the cleaned result to act on.
- **Custom footer line.** Your own text, shown above the docs link. The docs link always stays.
- **Domain allow list** and **Domain deny list.** Comma-separated domains, such as `youtube.com`. Both lists match the registrable domain of the original link and of the cleaned one, so `youtube.com` also covers `m.youtube.com` and a `youtu.be` link that expands to `youtube.com`. An empty allow list means all domains, and deny wins over allow. The bot checks the lists after the server responds, so links on an excluded domain still reach the server.
- **Replies per hour.** A cap on the bot's actions per hour in your subreddit, from 1 to 50, default 30. Replies, reports and dry-run log lines all count toward it. The bot checks the cap before it calls the server. Items over the cap are counted and dropped, never queued.

## What It Stores

On the Numen server:

- Server table `reddit_bot_events`, one row per URL whose cleaned form differs from the original, written in `reply` mode only: post-resolution cleaned host, removed parameter names, whether a redirect was resolved, subreddit name, timestamp.
- Kept indefinitely and readable by the operator's Grafana role.
- `report` and `dry-run` write no rows, and failed calls write nothing.

In Devvit Redis:

- Devvit Redis: processed Reddit item IDs (7 days) and parent-ID to our-reply-ID pairs (12 months).
- A scheduled job deletes each reply before its parent-to-reply pair expires, so no reply outlives its lookup.
- When the parent post or comment is deleted or removed, the bot deletes its reply.
- Hourly counters for the per-hour cap, and a 15-minute pause flag set when the server refuses the token or is switched off. They hold no IDs and expire within two hours.

Never full URLs or Reddit user IDs anywhere; Reddit item IDs live only in Devvit Redis.

The bot's own logs carry status codes, error names, counts, parameter names and the subreddit name only.

## What It Never Does

- It never posts an App Store link.
- It never sends direct messages.
- It never votes.
- It never edits anyone else's posts or comments.

## What Leaves Reddit

For each post or comment, the bot sends the links it found to one endpoint, in calls of up to 8 links, sent at the same time, and at most 16 links per item. Besides the links, it sends only the subreddit name and the mode: no post or comment text, no IDs and no usernames.

```text
POST https://api.cleanlinks.app/v1/reddit-bot/clean
Authorization: Bearer <install token>
Content-Type: application/json

{
  "urls": string[],        // 1..8 items, each 1..4096 characters
  "subreddit": string,     // the subreddit name, no "r/" prefix
  "mode": "reply" | "report" | "dry-run"
}
```

The server answers with one result per URL, in the same order:

```text
200 { "results": Result[] }
Result =
  | {
      "ok": true,
      "original": string,
      "cleaned": string,
      "changed": boolean,      // a parameter was removed or a redirect unwrapped
      "removedParams": [ { "name": string, "purpose": string } ],
      "resolved": boolean      // a redirect hop or wrapper was unwrapped
    }
  | { "ok": false, "reason": "invalid_url" | "processing_failed" }
```

The bot replies only for results that are `ok` and `changed` and pass the domain lists. It re-checks each parameter name against `^[A-Za-z0-9_.-]{1,64}$` and leaves out any name that fails. It never retries a call:

- `400` or `429`: the item is dropped.
- `401` or `503`: the bot stops calling the server for 15 minutes and logs once.
- A timeout (20 seconds per call, above the server's worst case for 8 links), a network error or any other response: the item is dropped.

The bot has no offline cleaner. When the server cannot answer, it does nothing.

## Fetch Domains

- `api.cleanlinks.app` - Numen's link-cleaning API: resolves shorteners and Reddit share links and strips tracking parameters; the bot has no offline cleaner by design

## Operator

The bot is operated by Numen.

- Documentation: https://cleanlinks.app/en/reddit-bot
- Privacy policy: https://cleanlinks.app/en/privacy-policy
- Terms of use: https://cleanlinks.app/en/terms

## Development

```sh
npm ci
npm test
npm run dev
```

`npm run dev` starts a Devvit playtest. Two app-level settings are set only by the developer, with `npx devvit settings set <key>`: `resolverBearerToken`, the secret bearer for the endpoint above, and `paused`, which stops replies, reports and dry-run logs on every install while deletions keep running.

## Licence

MIT. See [LICENSE](LICENSE).
