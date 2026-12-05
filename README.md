# Clean Links bot

`u/clean-links-app` cleans tracking out of the links people share in your subreddit. When a post or comment carries a link with tracking or affiliate parameters, the bot replies with the clean version and names what it removed. It also follows short links and redirect wrappers, and expands Reddit's `/s/` share links to the post they point at.

Here is a typical reply to a Reddit link shared from the iPhone app:

```text
Cleaned link: https://www.reddit.com/r/CleanLinks/comments/1abc2de/example_post/

Removed: share_id (Share tracking ID), utm_content (Marketing campaign content variant), utm_medium (Marketing campaign medium label), utm_name (Marketing campaign tracking tag), utm_source (Marketing campaign source label), utm_term (Marketing campaign keyword)

Clean Links bot · what this is and what it stores: cleanlinks.app/en/reddit-bot
```

## Made for Link-Sharing Communities

The bot suits news, tech, hobby and discussion subreddits, anywhere people share links from apps and websites that tag them. It is a poor fit for deal and review subreddits, because it removes affiliate parameters too.

## Quiet by Design

- One reply per post or comment, and only when cleaning changed something.
- It skips AutoModerator, other apps and its own replies, and leaves links formatted as code alone.
- When the original post or comment is deleted or removed, its reply goes too.

## Settings

Install the bot from Reddit's App Directory. Moderators choose:

- **Mode.** Reply with the cleaned link, report the post or comment to moderators instead, or a dry run that only logs.
- **Custom footer line.** Your own text above the docs link.
- **Domain allow list** and **Domain deny list.** Limit the bot to the sites you care about, such as `youtube.com`.
- **Replies per hour.** From 1 to 50, default 30.

## Fetch Domains

- `api.cleanlinks.app` - the Clean Links service that cleans each link and follows short links and Reddit share links

## Links

- Documentation: https://cleanlinks.app/en/reddit-bot
- Privacy policy: https://cleanlinks.app/en/reddit-bot
- Terms of use: https://cleanlinks.app/en/terms

## Licence

MIT. See [LICENSE](LICENSE).
