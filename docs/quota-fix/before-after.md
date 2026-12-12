# Counter state record

## Before (recorded 2026-12-12T17:50+02:00, before any migration)
```json
{
  "1206a": {"id": "baf95b72-0187-425b-8ed1-f2b3380c19be",
            "check_message_limit": {"ok": true, "plan": "FREE", "lim": 20, "remaining": 19},
            "profiles": {"plan": "free", "created_at": "2026-12-10T17:30:50Z"}},
  "1206b": {"id": "6aea1fb4-c70c-4921-a65c-494d99cf5d85",
            "check_message_limit": {"ok": true, "plan": "FREE", "lim": 20, "remaining": 19},
            "profiles": {"plan": "free", "created_at": "2026-12-10T17:30:51Z"}}
}
```
Note: calling `check_message_limit` spends a message when it allows the call, so `remaining 19`
means the counter was at a clean 20 and the probe consumed one.

## Blocked readings on the previous day (UTC)
- 2026-12-11 00:05, 15:47, 18:10: `ok:false, remaining 0` on both accounts.

## After
To be filled in when the migration is approved and run. Compare the same two accounts, same call,
and add the forced-past-day row result from the test plan.
