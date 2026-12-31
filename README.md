# Sarvam Calls

Run locally with Node 24.12+ or 26 and npm. Run `npm ci`, copy .env.example to .env.local if absent, then run `npm run dev`. Open http://127.0.0.1:3000. Use `npm test`, `npm run build` and `npm start` for tests and production.

Demo Mode creates an isolated browser session with sample gym calls and synthetic speech. Confirming a number only simulates a request. No Sarvam credentials are needed. Use fictional numbers. SQLite stores numbers, outcomes and transcripts in data/calls.sqlite on this machine. Keep that directory and .env.local private. Use one persistent local Node server, bound to loopback. Do not expose it publicly.

## Test on your own phone

1. In [Voice Agents settings](https://indus.sarvam.ai/samvaad/settings/api-key), create a workspace key for SARVAM_API_KEY. A TTS/STT key won't work. Copy organization and workspace IDs from Settings or the dashboard URL.
2. Use the agent menu to copy the agent ID. Select the existing committed version and copy its integer version, connection ID and assigned caller number from [Instant outbound](https://indus.sarvam.ai/samvaad/deploy/with-code/recipes/instant). Use international format including + for both numbers. The server sends no greeting or instruction overrides.
3. Set ALLOWED_TEST_NUMBER to your personal mobile or comma-separated test numbers, distinct from SARVAM_CALLER_NUMBER. Set a unique random OWNER_PASSWORD of at least 16 characters. Set CALL_MODE=live and restart. Sign in, check the agent and destination, then confirm one call. This can incur charges. Only configured destinations are permitted. Revert to demo and restart to disable dialing.
4. If the response is uncertain check Monitor before considering another call. An attempt ID only acknowledges submission. The server checks Analytics with increasing delays for about five minutes while running. Refresh manually for delayed results or after a restart. Audio streams on demand. A missing recording may also mean recording was disabled.

The committed Gym Negotiation v1 supplies call_summary. The dashboard also recognizes narrowly worded recipient statements such as “Final quote is ₹12,000” and “Offer confirmed”. Check the transcript for other wording. For agents with structured extraction the summary reads agent_variables.final_quoted_price, includes_fees, offer_confirmed and installments (objects with amount and due_date), or installment_1_amount, installment_1_due_date and their installment_2 equivalents. Use currency labels in values. Adapt lib/provider.ts if your existing agent uses different keys. Missing evidence stays unconfirmed. Transcript prices alone never establish agreement.

[Outbound API](https://docs.sarvam.ai/api-reference/instant-outbound/create) · [Analytics](https://docs.sarvam.ai/api-reference/analytics/overview)

## Vercel production

Connect a **private** Blob store to Production, set the server variables from .env.example as sensitive production settings, and deploy with Node 24 or newer. Keep preview builds disconnected from production credentials. Vercel uses a separate SQLite snapshot in the private store with conditional writes. Each operation downloads the snapshot, so this configuration is intended for occasional calls by one owner. No local history is uploaded. Server polling stops after roughly four minutes on Hobby. Use Refresh to check longer calls.

## Incoming calls

The dashboard checks the previous seven days of Sarvam attempts on sign-in, when the page becomes visible and once per minute while visible. **Sync incoming** checks immediately. A daily Vercel cron also runs while the dashboard is closed. Set CRON_SECRET to a long random secret in Vercel Production for that job. The endpoint requires Vercel's bearer token or an authenticated owner POST.

Only non-debug inbound conversations on the configured agent and rented number are imported. Each interaction has a separate entry, even if a previous dial went unanswered. The allowlist still controls outbound dialing only. Recordings stream on demand. Refresh a call for late transcripts and recordings. The history displays the latest 50 calls.
