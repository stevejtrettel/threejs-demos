# Motion

**Goal:** metrics, geodesics and Hamiltonian motion in any dimension, in `kit/math/motion/`.

## Why

The kit's formulas, derivatives, adaptive solver and flows already work in any dimension. Only `metric.ts`, `geodesics.ts` and `problems/` assume two coordinates, because every study so far was on a surface. Black holes, linkages, Lie groups and mechanics need more. A scratch test of one general layer agreed with exact answers on the 3-sphere, hyperbolic space and Schwarzschild. The numbers are in [next extractions](../next-extractions.md#the-dimension-question).

Surfaces keep their own code. Nothing here replaces `metric.ts`.

## Read

- `docs/planning/nd-generalization.md`, `docs/library/spaces.md` and `docs/library/numerics.md`. These record the reasoning so far.
- `experiments/math/spaces/metric.ts`, a two-dimensional version of nearly this design built on formulas
- `src/math/{manifolds,geodesics,symplectic,ode,relativity}` and their READMEs
- `math-lib/src/math/{riemannian,symplectic,numerics}` and `math-lib/docs/plans`
- `kit/math/integrate/` and `kit/math/functions/flow.ts`, which you build on

## Build, in this order

1. **A metric** from a formula, of any signature: inner product, raise and lower, gradient of a function.
2. **Geodesics** through the existing solver, so recording, events and replay come for free.
3. **Hamiltonian systems** from a formula for H, with its exact differential.
4. **Fixed-step methods** that respect energy: Verlet for separable H, implicit midpoint and fourth-order Gauss for the rest. Follow the existing `Stepper` interface if it fits. If it does not, explain why.
5. **Static spacetimes:** null directions and the optical metric, following the good separation of spacetime and chart in `src/math/relativity`.

Stop after any of these if the earlier ones are not excellent.

## Check

Great circles in S³. Semicircles in H³. Light bending against the series 4M/b + 15πM²/4b². Null geodesics staying null. Agreement with `inducedMetric` on a torus. Measured order of each method. Energy of a double pendulum over a long run, compared with an adaptive method.

## Rebuild

The double pendulum, and one of `World/worlds/blackhole`.
