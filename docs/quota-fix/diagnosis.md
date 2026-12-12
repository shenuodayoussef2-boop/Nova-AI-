# Why the FREE message limit blocks for over a day

Status: diagnosis only. Nothing was applied. No database access was used.

## The counting path, as far as it can be read from the app and the API
1. The chat UI posts to `POST /api/agent` with `{messages:[...]}`.
2. `api/agent.js` -> `planLimitCheck(userId)` calls `POST /rest/v1/rpc/check_message_limit`
   with `{p_user_id}` and the service key. The function **consumes one message when it allows
   the call** (that is documented in `yovia-quota-peek.sql`, which wraps it in a rolled-back
   subtransaction to read the counter without spending it).
3. `api/generate-file.js` uses the same function. `api/chat.js` (the streaming path) calls a
   **different** function, `yovia_consume_message`. So there are two counters in the codebase,
   and only `check_message_limit` governs the path the live UI uses.
4. The response contract every caller depends on: `{ok, plan, lim, remaining, error}`.

## What the database exposes to a signed-in user
Probed with the publishable key and a real user token (`select=*&limit=1`):
- `plans` READABLE, `profiles` READABLE.
- `yovia_usage` and `yovia_daily_usage` exist but are not granted to `authenticated` (403).
- `daily_usage`, `message_usage`, `yovia_message_log`, `yovia_plans`, `yovia_limits` do not exist.
- The function body cannot be read from outside: PostgREST only calls RPCs, and the OpenAPI
  root requires a secret key we do not hold.

## What the counter actually does (measured, not guessed)
All readings are `check_message_limit` against the two QA accounts:

| when (UTC) | account | result |
|---|---|---|
| 2026-12-10 ~22:24 | 1206a | ok:false, remaining 0 |
| 2026-12-11 00:05 | 1206a | ok:false, remaining 0 |
| 2026-12-11 15:47 | 1206a, 1206b | ok:false, remaining 0 on both |
| 2026-12-11 18:10 | 1206a, 1206b | ok:false, remaining 0 on both |
| 2026-12-12 15:50 | 1206a, 1206b | **ok:true, remaining 19** (the call itself spent one) |

So it does clear, but:
- it did **not** clear at UTC midnight on Dec 11,
- it did **not** clear at Cairo midnight (22:00 UTC) on Dec 11,
- it did **not** behave like a rolling 24h window: at 18:10 UTC on Dec 11 the oldest messages
  were already 26 hours old and nothing had come back.
- it had cleared by 15:50 UTC on Dec 12, so the reset happened somewhere in a ~22 hour window
  that contains no boundary we could observe.

Effect on a user: the app promises "20 رسالة في اليوم", and a user who reaches 20 can be blocked
for well over 24 hours. The block itself is real from the user's side (verified in the UI).

## A second, separate bug found on the way
`plans.daily_messages` for the `free` plan is **50**. The app enforces **20** and the pricing card
says **20**. So one promise has three numbers and the table is not the one being enforced.
`profiles.plan` = `free` for both QA accounts, so the plan lookup itself resolves.

## What a correct reset has to do
1. Key usage per user per day in one stated timezone (Cairo is what the copy implies).
2. On every call, if the stored day is not today, treat used as 0 and start a fresh day row.
3. Take the limit from one source of truth, and make the copy, the plans table and the enforced
   number agree (20 or 50, not both).
4. Keep the exact response contract above, because three call sites parse it.
5. Consume exactly one message per allowed call, and consume nothing when it refuses.

## The one thing needed from the database (30 seconds, read-only)
In the Supabase SQL editor:
```sql
select pg_get_functiondef('public.check_message_limit(uuid)'::regprocedure);
select column_name, data_type from information_schema.columns
 where table_schema='public' and table_name in ('yovia_usage','yovia_daily_usage')
 order by table_name, ordinal_position;
select * from public.plans order by code;
```
With that output, either the existing function gets a two-line reset fix, or the staged
replacement in `migration-staged.sql` gets its import step filled in.

## Update: the app now runs its own counter (2026-12-12 night)
The live chat path no longer calls `check_message_limit`. `api/_quota.js` keeps a per-user daily
counter in the app's own storage (`user_memory` keys `sys_quota_day` / `sys_quota_used`, hidden
from the memory panel and the prompt), rolls it over on the Cairo day, and returns an explicit
`reset_at` (next Cairo midnight). The locked chat shows the limit, the renewal time, "اشترك الآن"
and "محادثة جديدة", and re-checks the server on load and at the reset time, so it unlocks by itself.

What this does NOT fix: the limit value. `limit_source` in the quota payload reports where the
number came from, and in production it reads `fallback` — the read of `plans.daily_messages` with
the server key does not succeed, so the enforced number is the constant 20 in `_quota.js`, not the
table's 50. Until that read is fixed, editing the plans table changes nothing.

`api/chat.js` still calls `yovia_consume_message`, but `streamChat` in index.html is dead code and
nothing calls it, so the old counter has no live path. The staged SQL migration in this folder is
now optional: it would replace the old function, which the app no longer uses.
