# Lie groups: report

`kit/math/lie` has SO(3), SU(2), SE(3), SL(2,ℝ) and SL(2,ℂ), their actions, the Hopf map and a rigid body. It is about 860 lines in 13 files, with a [README](../../../../kit/math/lie/README.md), [tests](../../../../test/kit/lie.test.mjs) and two rebuilt demos: [tumbling body](../../../../demos/tumbling-body/main.ts) and [Möbius plane](../../../../demos/mobius-plane/main.ts).

```ts
import { SO3, SL2R, halfPlane, rigidBody } from 'kit/math/lie'

const R = SO3.mul(SO3.exp([1, 0, 0], 0.3), SO3.exp([0, 0, 1], 0.5))  // the right factor acts first
SO3.log(R)                                                          // angle times axis
halfPlane.act(SL2R.exp([[0, -1], [1, 0]], 0.4), [0.5, 2])            // turn about i
const next = rigidBody([1, 2, 2.5]).step({ R, L: [0, 1, 0] }, 0.02)
```

## What the demos needed

Calls to the old library in the ten demos, counted from their source:

| Operation | Demos | Where |
| --- | ---: | --- |
| exp | 8 | all but `dzhanibekov` and `modular-tiling` |
| Draw a rotation or motion in three.js | 7 | every SO(3), SU(2) and SE(3) demo |
| Act on a point by a Möbius map | 3 | `mobius-h2`, `modular-tiling`, `riemann-sphere` |
| log | 3 | `rolling-ball`, `rotation-noncommutativity`, `tumbling-flight` |
| Rigid body step | 3 | `dzhanibekov`, `spinning-top`, `tumbling-flight` |
| Classify, and find fixed points by hand | 2 | `mobius-h2`, `riemann-sphere` |

Two more demos, `sphere-holonomy` and `graph-holonomy`, use only `SO2.log`, which is `Math.atan2`. No demo uses `bracket`, `coadjoint`, `hat`, `vee`, Lie-Poisson structures, Padé, polar or Iwasawa directly.

## Why the old one was built as it was, and what changed

The old module is a class for each group over a shared base class. The base was there to supply defaults for bracket, adjoint and coadjoint, so that the Lie-Poisson code could take any group. The planning notes also expected SL(n), Sp(2n) and SO(p,q), where defaults save real work. The demos never went there.

- **Plain values instead of classes.** I first considered `R.mul(S).act(p)`. Plain rows and quaternions won: they can be written as on paper, saved in an undo history and sent to a worker. The five shapes differ, so TypeScript catches a quaternion passed as a matrix.
- **`exp(X, t)` means exp(tX).** This replaces the old `stepBody` and `stepWorld`.
- **The group interface stays, at six members.** Its callers are `interpolate` and the shared group-law test, over all five groups. That is thin by the "two real callers" rule. No demo needs it yet, but without it `interpolate` would be written five times.
- **SU(2) logarithms go up to 2π.** The old one stopped at π and so returned the logarithm of the rotation, which is not an inverse of exp on SU(2).
- **The rigid body step.** The old one took RK4 for L and then one rotation for R, which is first order in R. Halving the step halved its difference from the new one. The new step splits the energy into exact rotations.

## How I know it works

| Check | Result |
| --- | --- |
| Group laws, exp and log, Ad, on 200 random elements of each group | 10⁻¹¹ or better |
| exp against the matrix power series | 10⁻¹² |
| SO(3) log at angle 10⁻¹⁶⁰, and within 10⁻¹⁵ of π | relative 10⁻¹⁴, and exp(log R) = R to 10⁻¹⁴ |
| Double cover: -1 after one turn, 1 after two | 10⁻¹⁵ |
| Hopf fibers against the existing `hopfCircle` | on the same circles |
| Hyperbolic distance under Möbius maps, in all four models | 10⁻⁹ or better |
| Free asymmetric body, a million steps of 0.02 | energy within 3.3 × 10⁻⁷, no drift. Momentum in space within 3 × 10⁻¹³ |
| Its flip period, against the elliptic integral | second order |
| Symmetric top against its exact motion, in 1, 7 or 1000 steps | 10⁻¹² |
| Body with torque, against `Dop853` | second order |
| Heavy top in steady precession, against Lagrange's rate | second order |

I broke the code in seven places. Five breaks failed a test at once. Two did not, so I added tests that catch them. The new Möbius orbits agree with the old library to 2 × 10⁻¹⁴. Both demos were watched running at port 5215 with no console errors.

A fresh subagent solved four new problems from the README on its first try. It still found real gaps: no rotation about i, the disk coordinate unnamed, and no way shown to get a top's energy. Those are fixed. Type-checking the README also caught an example that failed in TypeScript.

All 511 kit tests pass: the 490 existing ones, unchanged, and 21 new ones. The three parts of `check:kit` pass.

## Left out

Bracket and coadjoint, Lie-Poisson structures, SO(2), SE(2), SU(1,1) as its own group, Iwasawa and polar factors, and the larger groups. No demo asks for them. Geodesics between two given points and a torque that depends on L are the first things I would add. The other eight demos were not rebuilt.

## What surprised me

- `exp` needs no small-angle series. sin(x)/x is accurate for every nonzero x, so with half-angle formulas only x = 0 is special.
- Taking |L|²/2m out of the energy, with m the middle moment, makes every body with two equal moments exact.

## Changes wanted elsewhere

- `kit/three/tsconfig.json` lists demos by hand. Add `demos/tumbling-body` and `demos/mobius-plane`. They pass with its settings, but `npm run check:kit` does not cover them yet.
- `kit/README.md` needs a row for rotations and Möbius maps.
- **Two versions of complex numbers.** The special functions branch has a `Complex` class that rejects infinity. Here a point is `[x, y]` and infinity is allowed, because Möbius maps need it. The small internal `complex.ts` could borrow that arithmetic after both land.

## For Steve

1. Are plain arrays right, or do you want methods, as `Matrix` and `Vec3` have? This is the choice that is hard to change later.
2. Should the originals `dzhanibekov` and `mobius-h2` be deleted now? I left them alone.
