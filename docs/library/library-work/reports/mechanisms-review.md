# Mechanisms: review

**Merge.**

The mathematics is right, and I would build on it. The errors were at the edges: what happens after an event, at a balanced pull, at a locked pose. All of those below are fixed, each in its own commit with a test that failed before.

Read against the [handoff](../mechanisms.md) and the [builder's report](mechanisms.md).

## Attacks that worked

| What went wrong | Now |
| --- | --- |
| Curvature accepted velocities that stretch a bar. It returned 0.667 where the true value was 0.123. | It throws |
| Curvature 1 at a locked pose, a rod with a joint in line, whose poses form only a circle | It throws `Locked` |
| An arm pulled straight back along itself did not move. It answered `'edge'`, "no small motion brings it closer", which was false. | It bends and arrives |
| After a terminal event the README says to go on from `run.y`. With a step of 0.03 that threw "Not a pose", because the state came from the cubic between steps. | The last state is put back on the bars |
| A run started inside another run's event broke the outer one | Each run has its own stepper |
| A speed far too large for the step halved steps without end | `'tooManySteps'`, once the halvings pass `maxSteps` |
| Bricard's octahedron was called singular while eight other bars still served. Seen with `smallestMargin` at 0.0734. | It tries other bars first |
| `inner` counted velocities at pins, which the README says are ignored | Ignored |
| With joint masses of 10⁻²⁴, `launch` said that the bars allow no motion | Works from 10⁻³⁰ to 10³⁰ |
| A speed of `NaN` was accepted | It throws |
| At lengths of 10¹² or 10⁻¹², sliding and turning were compared in unlike units, so motions that move a pin passed for rigid ones. With pins out of the metric, a flat parallelogram became `'locked'`. I found this by running my attacks again after the fixes. | `'crossing'` at every scale |
| Far from the origin, a drag that had arrived said `'edge'` | `'arrived'` |

## Attacks that failed

- **Crossings.** A parallelogram stops before its flat pose at steps 0.01, 0.1 and 1. With the coupler off by a part in 10⁶ or more it goes through, on the same branch at every step size. Off by 10⁻⁷ it is called singular, because its margin falls below `smallestMargin`. The README says so.
- **Dragging.** 1,500 drags of a crank–rocker, with targets up to a million bar lengths away, never changed loop. At 294 poses called `'edge'`, no random small motion came closer.
- **Scale.** Lengths from 10⁻¹² to 10¹² give the same run and drag.
- **Graphs.** Repeated bars, separate pieces, a joint with no bars, joints in the same place and graphs with no pins all work. Bars of zero length are refused.
- **Curvature by hand.** A double pendulum has curvature c/(2 − c²)², c = cos(a − b). It agrees to 10⁻¹⁴, and with massive bars to eight digits.
- **Bars with mass.** Two uniform rods agree with my own integration of their angles to 10⁻¹¹.
- **Sparse solver.** Solutions and traces agree with dense LU to 4 × 10⁻¹⁵ on 60 random matrices.
- **Backward.** Order 2 returns to 10⁻¹⁴, even with 31 halvings. Order 4 does too without halvings. With them it missed by 0.006.
- **The proof in `step.md`.** I checked it line by line and it holds.

**Five deliberate breaks.** The tests caught three. Calling every undecided pose a crossing passed, and a new test now catches it. Removing the rule that a drag step must come closer also passes, and still does: the step test alone was enough in all 3,600 further drags I tried. I added a test of the promise itself.

## Two problems from the README alone

- **Peaucellier's linkage.** Seven bars. The traced joint stays on its line to 2 × 10⁻¹⁴, and drags along it arrive. It stops, correctly, where the linkage folds flat. This is now a test.
- **`demos/m4-bending`**, which has not been rebuilt. Its map of |II|² takes about 100 lines of parametrization and finite differences. Here it is four lines with `motions` and `secondForm`. They agree to 6 × 10⁻⁷ at 1,600 poses, about what the finite differences allow.

## The locked shape that could swing

Acceptable. A rod with a joint in line could swing as one body, and is refused with `'locked'`. The method relies on independent bars, and here they allow a false motion that only the extra bar forbids. Nothing wrong is ever returned, and bracing the joint off the line cures it. The README said this in two places. I added it to the table of kinds, where a reader meets the word.

## Overlap with the kit

Little. It uses `record`, `fixedStepper`, QR, SVD and LU. The Cholesky factorization is the only sparse one in the kit. The conjugate gradients in `drag.ts` need a projection and a trust region, which `discrete/poisson.ts` does not offer.

## What remains weak

- **Energy wanders when steps are halved.** Three rods falling for time 400, with energies of a few units, were off by up to 1.7 at step 0.3, 0.6 at 0.15 and 0.08 at 0.05. `run.halvings` reports it.
- **A run can stop almost a whole step before a crossing.** With step 1 it stopped 0.8 early.
- **The independent bars are chosen at the start pose.** Another assembly of the same bars can be refused although `inspect` calls it `'redundant'`. The README now says to build a second mechanism there.
- **A very short bar in a rough drawing** can make `assemble` give up. It says so. I tried one fix, which did not help, and dropped it.
- **Poses read between steps** must be corrected before dragging or measuring from them. The README now shows how.
- After an event the last pose comes from Newton's method, so the proof in `step.md` does not cover that one small correction.

## Checks

- This module: 44 tests pass, 31 before.
- Full kit suite, in three parts: all 692 tests pass. I changed `rigid-motions.ts` while they ran, so I ran the part that holds this module again afterward. Nothing else in the suite uses the module.
- `npm run check:kit` passes.
- Both demos in headless Chrome at 1280 × 800 and 390 × 844: they run, a red joint or corner can be dragged, the locked octahedron refuses, and there are no errors on the page. I emulated the phone size with a mouse, not touch.

Existing files changed outside the module: one row in `kit/README.md`.
