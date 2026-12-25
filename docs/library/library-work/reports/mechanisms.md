# Mechanisms: report

`kit/math/mechanisms/`, 13 short files, about 1,240 lines. [README](../../../../kit/math/mechanisms/README.md) · [Proof that a step keeps its branch](../../../../kit/math/mechanisms/step.md) · [Tests](../../../../test/kit/mechanisms.test.mjs)

```ts
const rods = mechanism({ points: roughDrawing, pins: [0, 4], bars: [[0, 1], [1, 2], [2, 3], [3, 4]], lengths: [1, 1, 1, 1] })
const law = dynamics(rods, { step: 0.01, gravity: [0, -1] })
const run = law.run(law.launch(rods.start), 10)
run.status                                    // 'ok', or 'singular' at a crossing
drag(rods, rods.start, 2, [1.3, -1])          // { pose, gap, status }
gaussCurvature(rods, rods.start)
```

## What I changed from the study

The mathematics is the study's: constant mass matrix, RATTLE, the step test and its proof. On six mechanisms, runs of both agree to 2 × 10⁻¹³. These parts are new.

- **A pose lists every joint, pins included.** A pin is infinitely heavy, so its row of W⁻¹ is zero. The study's index tables and special cases for pinned ends disappear.
- **One solver.** A sparse factorization also gives the few entries of the inverse that the step test needs (Takahashi's equations). There is no dense path.
- **Dragging** uses conjugate gradients in a trust region. It needs no basis of motions, and all 2,100 trial drags of small mechanisms finished.
- **The singular-pose test** ignores turning as a whole, which had hidden the crossing of a rhombus with one pin. It says `'undecided'` where the study said "crossing" without proof.

| Mechanism | CPU per step, new and study | One drag, new and study |
| --- | ---: | ---: |
| 4 rods | 44, 13 µs | 10, 2 ms |
| 64 rods | 233, 576 µs | 32, 465 ms |
| 8 coupled octahedra, 72 coordinates | 0.4, 0.6 ms | 28, 154 ms |
| 24 coupled octahedra, 216 coordinates | 2.4, 21 ms | 232 ms, 6.5 s |

Both ran side by side on a very busy machine, so trust only the ratios. Small mechanisms are about three times slower: the kit's stepper also computes a slope for reading between steps. In the last row the new drag ran out of its 200 steps, with gap 0.28 where the study reached 0.16.

## Second design, and reuse

I first planned a stepper to pass to `record`, like `verlet`. A stepper can only answer `'nonFinite'` at a crossing, which is not "stop and say so". So `law.run` wraps `record` and names the reason, as `geodesic` does.

- **Used:** `record`, events and `fixedStepper`, and QR, SVD and LU from `kit/math/linear`.
- **Not used:** `mechanicalSystem`, which needs coordinates that the poses do not have globally. The tests compare with it. Nor `continuation/rows.ts`, since `Matrix.qr` does the same.
- **States hold velocities**, not momenta as in `motion`. W is constant and people start from velocities. The README warns of it.

## How I know

| Check | Result |
| --- | --- |
| Total curvature of four rods | −12π at L = 1 and 4π at L = 3, within 0.01π on 32³ points |
| Double pendulum against `kit/math/motion`, time 5 | below 10⁻⁷ |
| Pendulum periods, point mass and uniform rod | below 10⁻⁷ |
| Order of accuracy | 2 and 4, within 0.15 |
| 20,000 steps, none halved | energy error does not grow |
| Bricard's octahedron | goes around a closed curve of length 23.826, all bars exact to 10⁻¹³ |
| Locked octahedron | refuses every launch and drag |
| Six-leg platform | its four poses, rates and all 24 signs |
| 500 drags of a crank–rocker | never change loop. Correcting straight to the target often does. |
| Longest allowed steps | joined to their start by nonsingular poses |

Eight deliberate breaks were all caught. The full kit suite passes, 679 tests, and so does `npm run check:kit`.

A fresh subagent with only the README built a Watt linkage, a falling prism and a rhombus. The physics worked on the first scripts. It found an impossible target in my example, the hidden crossing above, and missing advice on marking a point on a bar. All are fixed.

## Demos

[`four-rod-geodesics`](../../../../demos/four-rod-geodesics/model.ts) rebuilds `m4-geodesic-linkage`. The hand-derived metric and the bounce at the poles are gone, and the joints can be dragged too. [`bricard-octahedron`](../../../../demos/bricard-octahedron/model.ts) flexes or refuses. They share `demos/_shared/studies/mechanismView.ts`. I dragged, threw and switched both in a browser, at desktop size only.

## Surprises and limits

- **Halved steps still let energy wander.** The study's test at both ends of a step cuts the leak from 3.1 to 0.23 in one hard run of 12,500 steps, but not to zero, because the choice to halve is only nearly reversible. `run.halvings` reports it.
- **Bars with mass make the matrix full**, so sparseness helps only when the joints carry the mass.
- **A locked shape cannot tumble or swing as one body.** It is refused, though it could really move. A joint in line on a rod is the common case, and the README shows how to brace it.
- **A run stops within a step of a crossing**, not at it.

## Left out

Driven joints, the ways out of a crossing (`branches`), the search for a nearby singular pose, and the walker, which needs a motor. Driven joints are the first thing I would add. The study has them working.

## Changes I want in existing files

- `kit/math/integrate/types.ts`: a `StepStatus` for a step the method refuses. Then a mechanism could be an ordinary stepper.
- `kit/README.md`: a row pointing here.

## For Steve

Is a motor worth adding now? It would bring back the walker, at the cost of time-dependent equations throughout.
