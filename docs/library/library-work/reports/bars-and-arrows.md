# Bars and arrows: report

`boxes`, `disks` and `arrows` in `kit/three`, `arrows` in `kit/figure`, and three small functions for sums in `kit/math`. About 350 lines. Guides: [boxes and disks](../../../../kit/three/boxes.md), [arrows](../../../../kit/three/arrows.md). Five World scenes are rebuilt on them.

```ts
const parts = partition([-5, 5], 12)
const bars = parts.map((part): Box => [[part[0], 0, 0], [part[1], f(samplePoint(part)), 1]])
const drawing = boxes(bars, { color: k => bars[k]![1][1] < 0 ? 'tomato' : 'steelblue' })
drawing.update(others)          // any number of them

arrows(points.map((p): Arrow => [p, E(p)]), { length: 0.3, anchor: 'middle' })
```

## The scenes

| Demo | World scene | Checked against |
| --- | --- | --- |
| [`fubini-boxes`](../../../../demos/fubini-boxes/main.ts) | `riemannSum2DFubini` | The boxes, both sets of slabs and the block that are drawn have one volume, to 10⁻¹¹. Exact integrals, second order |
| [`disk-slices`](../../../../demos/disk-slices/main.ts) | `diskRiemannSumPlotter` | Closed formulas for the error of the ball and the cone, for any number of disks. Four exact volumes |
| [`riemann-convergence`](../../../../demos/riemann-convergence/main.ts) | `riemannSumSequencePlotter` | Order 2 for midpoints, 1 for edges, 2 at a corner, 1 at a jump |
| [`lotka-volterra`](../../../../demos/lotka-volterra/main.ts) | `vectorField2DPlotter` | H is constant to 10⁻¹¹. The time average is the equilibrium (Volterra's law) to 10⁻¹¹. Small periods tend to 2π/√(ac) |
| [`steepest-descent`](../../../../demos/steepest-descent/main.ts) | `gradientDescentSingle` | The height lost is ∫\|∇f\|². An exact path in a valley, to 10⁻⁸ |

World drew every bar and arrow as a copy of one unit shape, allocated once at the largest count, and recomputed everything each frame because its formulas could contain the time. Copies of one shape are right, and I kept them. The fixed maximum was the cause of its missing bars after 100 seconds. Its other mistakes are gone: disk areas halved, mirror images, sliders without effect, Euler steps and gradients by differences. Typed formulas are left out. Each scene offers three or four functions instead, with known answers.

## Design

- **The author passes a list, as with `rods`.** The other design was `boxes(f, partition)` and `arrows(points, rule)`, where the kit calls your function. It is shorter for one scene, but then the kit must know about sample rules, slabs, bases and time, and it computes heights a second time that you already needed for the sum.
- **A box is two corners.** The other design, an interval, a depth and a height, fixes which way is up.
- **An arrow is a point and a vector,** not two points, because equal lengths and zero vectors are about the vector. World also squashed long vectors with tanh. Scaling the vectors first does that without an option.
- **In space a value that is NaN throws,** with its index, and the drawing stays as it was. In a figure it is left out and reported. Each follows its neighbors, `rods` and `graph`.
- **A zero vector is a dot.**
- **The plane needed no bars.** `region` already draws them. It did need arrows.

`copies.ts` holds what the three drawings in space share. `rods` could use it too. I left `rods` alone.

## How I know it works

Twenty-one new tests. I broke the code in 36 ways. Seven breaks went unnoticed at first, and better tests now catch all of them. All 893 kit tests pass, the 872 existing ones unchanged, and so does `npm run check:kit`.

Every demo was opened at desktop and phone size and its controls used, by clicks or by setting them from a script. The best time for one update was 4 ms for 14,800 boxes and 8 ms for 10,000 arrows, on a busy machine.

A fresh reader with only the guides solved four new problems. That found a real trap: the middle of [−1, 1] came out as −5 × 10⁻¹⁷, so a bar for 1/x was enormous instead of refused. `partition` now gives exactly 0 there. I filled the gaps it named in the guides.

## What is weak

- **A pole near a sample point** still gives a huge, finite bar. Only the author knows it is a pole.
- **A vector that should be zero but was rounded** points anywhere when lengths are equal. The guide says so.
- **True lengths in a field with a wide range** leave most arrows tiny.
- **Disks have no hole,** so washers and `sphereAndCylinder2` still need a ring. The outlines of neighboring disks of equal radius do not show.
- **Flat arrows of one list have one color.**
- **The start of the descent is set with sliders.** The shared stage does not give out its camera, so the map cannot be clicked.
- An update rewrites the whole list, even if one bar changed.

## Changes to existing files

Export lines in `kit/math`, `kit/three` and `kit/figure`, two rows in `kit/README.md`, and the demos in `kit/three/tsconfig.json`. I also added one row to the table in `kit/figure/README.md`, because a reader looking for flat arrows starts there.

## For Steve

1. Should these scenes accept typed formulas, as World's did? It needs one shared reader for formulas. `riemann-sum-figure` has a small one that runs any JavaScript.
