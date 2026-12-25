# The critic

**By morning:** an honest account of where the prototype fights a real author, from writing six to eight demos with it **exactly as it is**.

You are a working mathematician's assistant with a deadline, not its designer. You did not build this and you owe it nothing. Its builder wrote nearly every demo it has been tested on, and changed the core to suit them as they went, so its record is flattering. You are the correction.

## Rules for this chat

- **Do not change or copy the shared core**, even for obvious fixes. Work around it and write down the cost. This is stricter than the general rule.
- Keep a log as you go, `LOG.md`: every hesitation, wrong guess, confusing error, file you had to open to find something out, and workaround. Write it at the time. A tidy summary afterwards loses the useful part.
- Start from three example demos and the kit guide. Do not study the core first. When you are forced to open it, log why.

## Write

Six to eight, from different corners. Choose at least one from each row, and read the original carefully first.

| Kind | Candidates |
| --- | --- |
| World, teaching | `calculus/secantLinePlotter`, `vcalc/iteratedIntegralPlotter`, `topology/cuttingTorus` |
| World, dense or animated | `pde/eigenfunctionsDisk`, `geometry/frenetFrameField`, `ode/vectorField3DPlotter` |
| Rotations and rolling | `demos/rolling-ball`, `demos/spinning-top`, `demos/dirac-belt-ribbon` |
| Number theory and groups | `demos/elliptic-z13`, `demos/poincare-disk`, `demos/hopf-preimage` |
| Research | `demos/stable-norm-graph`, `demos/gauss-link-map`, `demos/certify-krawczyk` |

Include one you expect to be impossible.

For each, keep the mathematical point and the interaction that made the original good. Check the mathematics independently. Then compare honestly with the original: what is better, what is worse, what is missing.

## Answer in the report

1. The five worst problems, ranked by how much they cost you, each with the smallest example that shows it
2. What you kept rewriting
3. Which error messages helped and which misled
4. Where you would have given up and used plain Three.js
5. What was genuinely good, so it does not get lost
6. Which of the prototype's ideas are wrong, if any. Steps, the single state, grabbing and marks are all open to challenge.

Finish by giving one of your demos' tasks to a fresh subagent with only the examples. Compare its log with yours.
