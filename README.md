# SpamShield

Open-source Telegram Chat Automation pilot. Run your own Cloudflare Worker on the free plan within its quotas. No public bot is running yet. AGPL-3.0.

The bot warns the owner when a new private message contains at least two indicators among a link, an English credential request and a financial promise. False alarms and misses are possible. It never deletes, reports, blocks or leaves groups. There is no AI service, historical scan or personal login session.

## First deployment on Windows

1. Create a [Cloudflare Free account](https://dash.cloudflare.com/sign-up). Verify email and register a workers.dev subdomain under Workers & Pages. Use a fresh environment without a Worker or database named spamshield.
2. In [BotFather](https://t.me/BotFather) use /newbot, pick an available username and enable Business Mode in the bot settings. Keep the token private. Never supply Telegram login codes.
3. With PowerShell 7.2+, Node and npm installed, open the repository directory and run `./setup.ps1`. Authorize Wrangler in your browser. Enter the token only at the masked prompt. Approve D1 provisioning if prompted. Copy your exact Worker URL from deployment output. The script installs secrets and registers the webhook. Existing webhooks are rejected.
4. Send /start directly to the bot **before connecting**. In Telegram Settings → Chat Automation, connect the bot for new chats excluding contacts. Grant only necessary access. Use /status to see whether Telegram exposes deletion rights. A permission flag alone does not prove successful deletion.
5. From a consenting second non-contact account send “Hello” then “Free bitcoin https://example.org”. Expect one warning in the owner's bot chat, no response to the sender. Test /pause and /monitor. Disconnect and check that delivery stops. Repeat on a free account before promising support.

## Data and controls

The operator receives Telegram updates for selected chats. Use only a trusted deployment. The app reads message text or captions in memory and stores owner ID, connection ID and mode in D1. Alerts include sender ID, message number and reasons in Telegram. No message content is intentionally logged or stored in D1. Telegram chat history and provider backups have separate retention. /pause stops classification but delivery continues. /forget removes the database row. Disconnect in Telegram to stop delivery. Reconnect after /start if needed.

This is a small pilot. Delivery retries can duplicate alerts. Free quotas are shared and exhaustion can interrupt service. Keep enrollment limited during testing. For exposure of secrets revoke the bot token through BotFather and replace both secrets and the webhook.

## Development

Run `npx --yes node@22 --test test.mjs`. Tests use SQLite and a simulated Telegram API. GitHub Actions runs the same suite. No automatic deployment from pull requests. Keep credentials and local configuration out of Git.
