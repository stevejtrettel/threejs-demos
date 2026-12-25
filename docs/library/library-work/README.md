# Library work: read this first

One handoff for each chat. Every chat reads this page, then [what to pull into the kit next](../next-extractions.md), then its own handoff.

[Motion](motion.md) · [Triangle meshes](meshes.md) · [Implicit surfaces](implicit-surfaces.md) · [Complex and special functions](special-functions.md) · [Lie groups](lie-groups.md) · [World worklist](world-worklist.md)

Second group, started from the branch `library-next`: [Mechanisms](mechanisms.md) · [Figures](figures.md) · [Stable norms](stable-norm.md) · [Repairs](repairs.md) · [The demo page](demo-page.md)

## The job

Steve is a research mathematician. `kit/` is his library for turning mathematics into working code and pictures. He wrote many demos and wants what they share in the kit, written well enough that he enjoys using it for years. He asked for work that is **good, useful, clean, and reads as if a careful person wrote it.**

A small finished module he can use tomorrow beats a large one he has to repair. If time runs short, finish less.

## Before writing

1. Read the code you are translating, its README, and the kit's nearest relative. Say in your report why each was built the way it was. Past decisions were made on purpose.
2. Write the example first: the ten lines a mathematician would want to type. Design the module so those lines work.
3. Try a second design for the main interface and say why you chose one.

## The code

Read `kit/math/metric.ts`, `kit/math/integrate/solve.ts` and `kit/math/discrete/surface.ts` first. Match them. **Do not copy the style of `experiments/studio/`.** It was written fast to test ideas.

- Names a mathematician would say aloud. Short names only for short formulas, matching the notation in the comment above them.
- One statement per line, and space around the parts of a formula. No clever compression.
- One idea per file, usually under 200 lines. Small functions that do one thing.
- Comments say what the code cannot: the formula used, its conventions, why a branch exists, when it fails. Cite the source of an algorithm. Do not narrate.
- Exact derivatives from `kit/math/functions` where possible. No hidden finite differences.
- Throw a clear error for bad input. Return a status when a calculation can fail honestly. Never return a plausible wrong number.
- No options nobody needs, no base classes for one subclass, no wrapper that only renames.
- When it works, read it all again and make it shorter and plainer.

## Where it goes

- A new folder, `kit/math/<name>/`, with an `index.ts` and a short `README.md` that opens with a working example.
- **Do not edit existing kit files.** The one exception is a single added line in `kit/package.json` to export your folder. If an existing file is wrong or in the way, describe the change in your report.
- Tests in `test/kit/<name>.test.mjs`. Rebuilt demos go in a new folder in `demos/`, leaving the original alone. `World` and the other sibling projects are read-only, in `/Users/stevejtrettel/Code/`.
- Your own branch. Commit as you go. No pushing, merging or pull requests.

## Proof

- Test against something independent: an exact solution, a theorem, a conserved quantity, a published value. State the accuracy you measured. Check that a test can fail by breaking the code once.
- Before finishing: `npm run check:kit` and `npm run test:kit`. All 490 existing tests must pass, unchanged.
- Rebuild at least one real demo on your module. Look at it in a browser. A tab in the background may receive no animation frames, so check for that before deciding something is broken.
- Give your README and nothing else to a fresh subagent and ask it to solve a small new problem. Fix what confuses it.

## Practical

**Share the machine.** Many chats run at once on a ten-core Mac, and Steve's other projects use it too. While working, run only your own test files. Run the full kit suite once near the end, with `node --test --test-concurrency=2 test/kit/*.test.mjs`. Close servers and headless browsers when you finish with them. Do not trust a timing taken while others are running: compare two methods side by side instead.

Run `npm ci` in a new worktree. Dev server ports: motion 5211, meshes 5212, implicit surfaces 5213, special functions 5214, Lie groups 5215. Keep each test under about a minute. Do not wait for Steve. Make the sensible choice and write it down.

## The report

`docs/library/library-work/reports/<name>.md`, one page: the example, what works and how you know, what you left out, what surprised you, changes you want in existing kit files, and anything only Steve can decide.
