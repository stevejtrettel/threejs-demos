# Mechanisms

**By morning:** a tested library for linkages and other bar mechanisms: any graph, 2D and 3D, with masses, free and forced motion, and dragging by any joint.

This is the most checkable of the five. Use that. The mathematics tells you when you are wrong.

## What exists

- `experiments/studio/core/linkage.ts`: planar bars with hinge and rod masses, second-order free motion, `reach` for dragging a joint, and a chart for the four-rod sphere. `checks/linkage-check.ts` has its checks.
- `experiments/math/linkages/`: graphs in 2D and 3D, rank and flexes, a second-order obstruction test, local charts, continuation through folds, exact certificates. Read `docs/library/linkages.md`, `linkage-branches.md` and `monodromy.md` in full. They are careful about what is proved and what is only numerical. Keep that standard.
- `src/math/linkages/`: the earlier library, whose README planned the projection and constrained motion you are building.
- The M³ and M⁴ demos and `linkage-config-space`, joint work with Edmund Harriss, Aaron Abrams and Dave Bachmann.

Say how these relate before writing anything. There are at least three designs here and each made sense for its purpose.

## Build

1. **One model.** A graph of joints and bars in 2D or 3D, with pins, hinge masses and rod masses. Rods with length constraints, not springs.
2. **Motion.** Free motion, gravity, damping and a driven joint. Second order or better.
3. **Dragging.** Any joint toward a target, moving through valid poses and stopping at the edge of its reach. It must not jump between branches.
4. **Singular poses.** Decide what happens where the bars stop being independent, for example a flat four-bar. Detect it and say so. Do not step through and hope.
5. **Geometry of the pose space** where it has dimension two: metric, curvature, bending, geodesics.
6. **Scale.** The coupled cells have 72 free coordinates. Measure where dense algebra stops being good enough.

## Check against

- Total curvature 4π for the four-rod sphere with 2 < L < 4, for several masses. For L < 2 the surface has genus 4, so the total should be −12π. That one has not been done.
- Energy with gravity, order of accuracy, and long runs of at least 100,000 steps.
- A pendulum and a double pendulum built from bars, compared with `demos/double-pendulum`.
- The Bricard octahedron flexes, and the locked octahedron must not. The six-leg platform's four poses and their derivative signs are in `linkage-branches.md`.
- Steve's closed-form metric in `demos/m4-geodesic-linkage`. Note a known flaw there: at exactly t = π/2 an old branch makes it degenerate, giving 0 where the limit is about 0.566.
- `demos/linkage-config-space` uses a first-order integrator. Compare, but do not edit it.

## Show it

Three short demos on the prototype: a mechanism that does something recognizable, the Bricard octahedron flexing in your hand, and one chosen by you that Steve has not seen. Drawing should stay plain. The looks chat owns style.

## Deliver also

A recommendation on what should move into `kit/math`, and what should stay a study.
