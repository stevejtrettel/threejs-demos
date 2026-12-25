# Break it, then make it good

**Goal:** decide whether a new module deserves to be in Steve's kit, by trying to break it, and then leave it better than you found it.

You did not write this module. A chat much like you did, and it believes the module is finished. Your value is in disagreeing with evidence. "I found nothing" is only useful if you say what you tried.

Read the [shared page](README.md), the module's own handoff and its report. Work on the module's branch, in its folder.

## 1. Break the mathematics

Write your attacks before reading the module's tests, so you do not inherit its blind spots.

- Recompute its main results by a different method, from a published source or from scratch.
- Go to the edges: zero, huge, nearly singular, exactly on a boundary, the other branch, the wrong sign, high order, NaN.
- Look for a plausible wrong answer. That is the worst failure. A thrown error is a success.
- Break the code in five small ways, one at a time. If its tests still pass, they are too weak.

## 2. Judge it as something to live with

- Solve two real problems with only its README. One should be something from Steve's demos it was not written for.
- Compare it with the kit it is joining. Does it repeat something that exists? Does it name the same idea differently? Do its errors, spaces and result types match its neighbors?
- Read every line. Mark what a mathematician would have to read twice. Is anything there only because it might be useful one day?

## 3. Fix it

Fix what you find: real errors first, then missing tests, then clarity, then length. Prefer deleting. Keep each fix in its own commit with a test that failed before. Do not redesign the interface alone. If it is wrong, say how and show the alternative on one page of real use.

## 4. Give a verdict

`docs/library/library-work/reports/<name>-review.md`, one page, opening with one of:

- **Merge.** You would build on it tomorrow.
- **Merge without these parts.** Name them. They are already removed on the branch.
- **Do not merge.** Say why, and what would change your mind.

Then the attacks that worked, the attacks that failed, what you changed, and what remains weak. Finish with the full kit suite once, at low concurrency, and `npm run check:kit`.
