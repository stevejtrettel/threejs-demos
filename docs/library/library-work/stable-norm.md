# Stable norms

**Goal:** the stable norm of a once-punctured torus, with bounds you can trust, in `kit/math/stable-norm/`.

## Why

This is Steve's own research. At least ten demos rest on `demos/_shared/{markoff,stableNorm,stableNormUpper}.ts`, and `demos/stable-area` has a second, differentiable version. An error in the outer bound went unnoticed in the demos even though `docs/library/function-cases.md` had already described it. One tested version should end that.

## Read

- `docs/notes/stable-norm-extremal-supports.md` and `docs/library/stable-area.md`, `docs/library/function-cases.md`, `docs/library/operators.md`
- The shared files above, including the corrected outer polygon on this branch, and every demo that imports them
- `demos/stable-area/{model,study}.ts` and `experiments/math/operators/stable.ts`

## Build

1. Traces and lengths of simple curves from a marked triple, by the Vieta recurrence.
2. The inner polygon and the outer polygon, each saying exactly what it bounds and at what cutoff.
3. Area, and its derivatives over the space of structures, following `stable-area`. Keep the case where no outer estimate exists.
4. The marking as a real input. Changing it must permute directions and leave the ball alone.

State clearly what is proved, what is a numerical estimate, and what rounding does to the bounds. Do not call something a bound if floating point can break it.

## Check

Independent traces from explicit matrices in SL(2,ℝ). Containment for random markings of the same torus, including (3, 6, 3) and (3, 15, 6), where the old code failed. Invariance of the area under remarking. Derivatives against differences.

## Rebuild

`norm-ball-estimates`, and one figure on moduli space.
