# Overnight work: read this first

**Draft.** Five parallel chats, one handoff each. Every chat reads this page, then its own handoff.

[Looks](looks.md) · [2D figures](plane.md) · [Mechanisms](mechanisms.md) · [Surfaces on the GPU](gpu-surfaces.md) · [The critic](critic.md)

## The project

A TypeScript system for doing mathematics you can see. Steve is a research mathematician. He, or a coding agent working for him, should get from an idea to a real calculation, to an interactive picture, to a finished figure, without rebuilding everything each time. It lives in `kit/` and is meant to supersede two earlier systems: `World` (a sibling checkout) and this repo's `App` demos.

Goals: code that reads like the mathematics. Numbers you can trust. Nothing expensive hidden. An author can leave at any layer. Beautiful pictures that make a point. An agent can use it well.

The mathematics in `kit/` is strong. What it lacks is the **demo layer**: page, controls, views, dragging, time, and what recomputes when something changes. The prototype below is a candidate for that layer. Nothing about it is settled.

## The prototype

`experiments/studio/`. The shared core is `core/steps.ts`, `core/tasks.ts`, `core/near.ts`, `core/expression.ts`, and `web/page.ts`, `web/view.ts`, `web/mesh.ts`, `web/marks.ts`. Everything else there is a demo, a model or a test. Its [README](../../../experiments/studio/README.md) says how to run it. Learn it by reading `web/linkage.ts`, `web/closed.ts` and `web/sculpt.ts` with their models in `core/`.

What testing has supported so far:

- **Steps.** A demo is a program read top to bottom. A step lists its inputs, runs where it is written, and runs again only when an input changes. Reading an unlisted input throws. Returning the same object stops later work.
- **The older-answer rule.** With background workers, a step may use an older answer as long as nothing else it lists has already moved on. 200 random trials gave no mismatches. With the rule off, 6,201 of 9,179 readings were wrong.
- **One kind of state.** `start`, `carry` (what survives an input change), `step`, `fling`, `commands`, undo. A whole gesture is one change. A failure keeps the last good state and says why.
- **Grabbing.** `press` returns what was taken hold of. `move` turns the pointer into the next state. This idea comes from `src/interaction/DragBehavior.ts`.
- **Marks are descriptions.** `rods(...)` and `balls(...)` say what to draw and the view reuses real objects. Rebuilding objects each frame cost 38 ms, reusing them 2 ms.

Known weaknesses: the 2D side is thin, 3D picking needs hand-written ray tests, families of curves re-solve too much in-page, and non-finite values can pass silently.

## Rules

1. **Read before you build.** Read the history of whatever you touch and say why it was built that way before replacing it. Past decisions were made on purpose. Start with `docs/library/design.md` and `docs/library/review/next-chat.md`, then the reading your handoff names.
2. **Stay in your own folder**, `experiments/studio/<your track>/`, on your own branch. Commit there. Do not push, merge, open pull requests, or change `kit/`, `src/`, `demos/` or sibling repos. Those are read-only sources.
3. **The shared core is frozen.** If you need it to be different, copy the file into your folder, change the copy, and record the change and the reason in your report. Five chats editing one core would leave nothing usable.
4. **Experiment, compare, then decide.** Try at least two real alternatives for any central choice. Do not add a helper each time a demo needs one. If you notice you are patching, stop and redesign.
5. **Check against something independent:** a theorem, a conserved quantity, an existing implementation, a refinement study. Make sure a check can fail. Look at every picture yourself.
6. **Report honestly.** A clear "this does not work, and here is why" is a good result. Do not sell line counts.
7. **Do not wait for Steve.** Make the sensible choice, write it down, continue. Leave anything that is truly his to decide in the report.

## Practical

- A new worktree has no `node_modules`. Run `npm ci`.
- Use your track's port so servers do not collide: looks 5201, plane 5202, mechanisms 5203, gpu 5204, critic 5205.
- Three.js r187 is installed as `three-study`. New work uses WebGPU and TSL. See `docs/library/architecture.md#renderer-policy`.
- A browser tab in the background may get **no animation frames at all**. If something does not move, first check whether frames are arriving. Drive a page with `p.flush()` and `state.advance(dt)` when measuring. Do not claim it animates smoothly unless you saw it.
- The prototype's own checks: `node experiments/studio/check.mjs`, a few seconds. Open a demo with `PORT=<yours> npx vite --config experiments/studio/vite.config.ts` and `?demo=linkage`.
- Existing checks, from the repo root: `npm run check:kit` and `npm run test:kit`. Record the results before you start so you know what was already failing.
- Keep each test under about a minute. Split long ones into independent parts.

## The morning report

End with `experiments/studio/<your track>/REPORT.md`, about one page, plain language, most useful thing first:

1. What to look at first, with the exact command and address
2. What works, and the check that shows it
3. What failed or surprised you
4. What you learned about the design
5. Changes you want in the shared core, with reasons
6. Decisions only Steve can make
