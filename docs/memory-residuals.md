# Known limits of the memory feature (read before trusting it with client data)

## 1. A paraphrased client sentence can still enter the profile
The source check on `remember_work` (`cameFromUser` in api/agent.js) accepts a value when any
word of it appears in the user's own message, and the whole message is refused when it looks
quoted («», > quote, "قال لي", "بعتلي", "رسالة من", "forwarded"). A model that rewrites a
client's sentence in its own words, inside the user's own message, passes both checks.

Consequence: a client's own description of their business could be stored as the user's.
Not solved. Options if it becomes a problem: require an explicit user sentence ("شركتي ...")
before a field is written, or store the sentence the value came from alongside it so it can be
audited in Settings > البيانات.

## 2. Drafts are checked for invented numbers and signatures, not invented reasons
`draftProblems` rejects a draft that signs as Yovia or the team, and rejects any number that is
not in the user's message or in the in-scope work profile. It cannot detect an invented cause
("حصلت ظروف غير متوقعة في الإنتاج") written in prose. The draft card tells the user it is a
draft, and nothing leaves the app, but the reviewer still has to catch an invented reason.

## 3. Nothing is sent
There is no send path in the app. `guardSendClaim` prefixes a correction to any reply that
claims something was sent. Publishing from the user's accounts is not built and needs his yes.

Tests for all of this: `node test/guards.test.js` (39 cases).
