# The demo page

**Goal:** a second, clean version of the page that holds a demo together, in `experiments/page/`. It stays an experiment. It is not part of the kit yet.

## Why

`experiments/studio/` showed that steps, one moving state, grabbing and marks are good ideas. A critic then wrote seven demos on it and reported where it is dishonest or awkward. Read that report closely: `/Users/stevejtrettel/Code/threejs-demos/.claude/worktrees/overnight-critic-b16fd2/experiments/studio/critic/REPORT.md` and `LOG.md`. Also read `docs/library/review/after-seven.md` on why a shared host was put off, and `docs/library/parameters.md`.

## Build

Rewrite it from the ideas, in plain readable code. Roughly in this order:

1. **Honest failure.** If any part fails, the whole page stays at the last inputs that worked, pictures and numbers together, and says why. Controls stay live. Steve chose this.
2. **No silent NaN.** A mark, point or readout refuses a non-finite number and names the step and the first bad item. `null` means deliberately absent.
3. **Sliders and state.** A slider's limits hold however its value changes. A slider can show a value that also moves by itself. Changing an input that a state survives keeps its undo history.
4. **Runs and trails.** A real run and stop control. A trail belongs to the state, not to the picture.
5. **What is under the pointer.** A view tells `press` which surface and chart point it hit.
6. **One page of documentation** listing every call, with its arguments in order.

**One open question:** should undo cover sliders? Steve has not decided. Build it so either answer is a single setting, with undo covering sliders as the starting value, and make a small demo where he can feel the difference.

Keep the update rules and random tests in `experiments/studio/checks`. They found real bugs.

## Check

Turn every numbered trap in the critic's `traps.check.ts` into a test that now passes. Rewrite three of the critic's demos on the new page: `krawczyk`, `rolling` and `iterated`. Give the documentation page to a fresh subagent and have it write a demo.
