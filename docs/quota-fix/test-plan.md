# Test plan for the staged counter migration

Before state is recorded in `before-after.md`. The point of the plan is that the after state is
a comparison, not a claim.

## Before (recorded 2026-12-12 17:50 Cairo, after the counter had cleared by itself)
- 1206a: ok:true, lim 20, remaining 19 (one spent by the probe), plan FREE, profiles.plan = free.
- 1206b: identical.
- The same two accounts read ok:false, remaining 0 at 00:05, 15:47 and 18:10 UTC on Dec 11.

## What must be proven after the migration runs
1. **A past-window account gets slots back.** With the new function, force a day row into the
   past (`update yovia_message_day set day = current_date - 1 where user_id = <1206a>`), then call
   `check_message_limit(<1206a>)`. Expect `ok:true` and `remaining = lim - 1`: the stale day must
   not block.
2. **Recent usage still counts.** Insert a day row for today with `used = 5`, call once, expect
   `remaining = lim - 6`. With the import step (1c) filled in, the same check runs against a real
   user who has already spent messages today.
3. **The cap stays at 20.** Call until refusal: the 20th allowed call returns `remaining = 0` and
   the 21st returns `ok:false` with `lim = 20`, and the counter must not go above 20.
4. **The contract is unchanged.** Every response still carries `ok, plan, lim, remaining`, and
   `error` only when refused, because `api/agent.js`, `api/generate-file.js` and
   `yovia_quota_peek` all parse it.
5. **A real message works.** After the fix, send one message in the live chat as 1206a and confirm
   a normal reply (not the cap line), then check that the counter moved by exactly one.
6. **Rollback works.** Run the rollback block, call the function once, and confirm the old
   behaviour returns (the old function answers again), then re-apply if the rollback was only a test.

## Guard against the copy
Whichever limit wins (20 as enforced today, or 50 as `plans.daily_messages` says), the pricing card,
the plan table and the cap message must be changed together. `docs/quota-fix/diagnosis.md` lists the
three places.
