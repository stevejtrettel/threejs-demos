# Lie groups and their actions

Rotations, rigid motions and Möbius maps, with the exponential, the logarithm and the spaces they act on. Everything is a plain array or object, so it can be saved, copied and sent to a worker.

```ts
import { SO3, interpolate, matrix4 } from 'kit/math/lie'

const turn = SO3.exp([0, 0, Math.PI / 2])     // a quarter turn about z
const tilt = SO3.exp([1, 0, 0], 0.3)          // exp(0.3 X), an angle of 0.3 about x
const R = SO3.mul(tilt, turn)                 // turn first, then tilt

SO3.act(R, [1, 0, 0])                         // where R takes the x axis
SO3.log(R)                                    // angle times axis, of length at most π
const path = interpolate(SO3, SO3.identity, R)
path(0.5)                                     // halfway along the shortest rotation

mesh.matrixAutoUpdate = false                 // in three.js
mesh.matrix.fromArray(matrix4(path(0.5), [0, 0, 2]))   // rotation, position
```

## The five groups

| Group | An element | Its Lie algebra |
| --- | --- | --- |
| `SO3` | three rows of a rotation matrix | `[x, y, z]`, the axis times the angular speed |
| `SU2` | a unit quaternion `[w, x, y, z]` | the same vectors as `SO3` |
| `SE3` | `{ rotation, translation }` | `{ omega, v }`, the velocity field p ↦ ω × p + v |
| `SL2R` | `[[a, b], [c, d]]` of determinant 1 | real matrices of trace 0 |
| `SL2C` | the same with each entry `[re, im]` | complex matrices of trace 0 |

Each has `identity`, `mul(g, h)`, `inverse(g)`, `exp(X, t = 1)`, `log(g)` and `Ad(g, X)`, the conjugate gXg⁻¹. In a product the right factor acts first. `exp(X, t)` means exp(tX), so a loop over `t` traces a one-parameter subgroup. `interpolate(group, g, h)` returns the path g exp(t log(g⁻¹h)).

Each name is both a value and a type, so `R: SO3` means R ∈ SO(3). For `Matrix` methods, use `matrix(R)` from `kit/math`.

To step an orientation with angular velocity ω, write `SO3.mul(SO3.exp(omega, dt), R)` if ω is in space axes and `SO3.mul(R, SO3.exp(omega, dt))` if it is in body axes. Either way R stays a rotation.

**Changing groups.** `SU2.toSO3(q)` is the double cover, and `SO3.toSU2(R)` is the lift with w ≥ 0. `SU2.toSL2C(q)` and `SL2R.toSL2C(g)` are the inclusions.

## The actions

| Space | Points | Action |
| --- | --- | --- |
| R³ | `[x, y, z]` | `SO3.act(R, p)`, `SU2.act(q, p)`, `SE3.act(g, p)` |
| S³ | a unit quaternion | `SU2.mul(q, p)` |
| Upper half-plane | `[x, y]` with y ≥ 0, or infinity | `halfPlane.act(g, z)`, g in `SL2R` |
| Unit disk | `[x, y]` | `disk.act(g, w)`, the same g in `SL2R` |
| Riemann sphere | `[x, y]`, or infinity | `riemannSphere.act(g, z)`, g in `SL2C` |
| Hyperbolic space | `[x, y, t]` with t > 0 | `halfSpace.act(g, p)`, g in `SL2C` |

`halfPlane`, `disk` and `halfSpace` have a `distance`, with curvature -1. To change model use `halfPlane.toDisk`, `disk.toHalfPlane`, `halfSpace.toBall` and `halfSpace.fromBall`. The half-plane point i is the center of the disk, and (0, 0, 1) is the center of the ball.

Infinity is the point `riemannSphere.infinity`, which is `[Infinity, 0]`. `riemannSphere.toSphere(z)` puts it at the north pole, and `fromSphere` goes back.

`classify(g)` gives `'identity'`, `'elliptic'`, `'parabolic'`, `'hyperbolic'` or `'loxodromic'` for an element of `SL2R` or `SL2C`. `halfPlane.fixedPoints(g)` and `riemannSphere.fixedPoints(g)` list the fixed points. The list is empty for ±1.

A hyperbolic geodesic is an orbit of a one-parameter subgroup:

```ts
import { SL2R, halfPlane } from 'kit/math/lie'

const stretch = [[1 / 2, 0], [0, -1 / 2]] as const   // unit speed along the imaginary axis
const g: SL2R = [[2, 1], [1, 1]]                     // any g moves it to another geodesic
const geodesic = (s: number) => halfPlane.act(SL2R.mul(g, SL2R.exp(stretch, s)), [0, 1])

halfPlane.distance(geodesic(0), geodesic(3))         // 3
halfPlane.toDisk(geodesic(3))                        // the same point in the disk
```

## The Hopf map

`hopf(q)` is the point of S² where the rotation q takes the north pole. `hopfLift(p)` is one point of the fiber over p. Multiply on the right to go around the fiber.

```ts
import { SU2, hopf, hopfLift, stereographic } from 'kit/math/lie'

const q = hopfLift([1, 0, 0])
const fiber = (t: number) => SU2.mul(q, SU2.exp([0, 0, 1], t))   // 0 ≤ t < 4π
hopf(fiber(2))              // [1, 0, 0]
stereographic(fiber(2))     // a point of R³ to draw, projecting from -1
```

## A rigid body

```ts
import { rigidBody, SO3 } from 'kit/math/lie'

const body = rigidBody([1, 2, 2.5])                     // principal moments of inertia
let state = { R: SO3.identity, L: [0.02, 1, 0] as const }
for (let i = 0; i < 1000; i++) state = body.step(state, 0.02)
```

R takes body axes to space axes, and L is the angular momentum **in body axes**. The momentum in space is `SO3.act(R, L)`, and the angular velocity in body axes is `body.angularVelocity(L)`. A second argument `rigidBody(inertia, R => torque)` adds a torque about the pivot, also in body axes. It may depend only on R. For a top of weight `mgl` with its center of mass on the body's third axis and gravity along -z, the torque is `[mgl * y, -mgl * x, 0]` where `[x, y] = R[2]`. For a pivoted body, use moments about the pivot.

A step is a product of exact rotations. Without torque the momentum in space is constant up to rounding, and a body with two equal moments moves exactly. Otherwise the error is second order in the step. Over a million steps of 0.02 with the moments above, the energy stayed within 3.3 × 10⁻⁷ of its starting value and the momentum within 3 × 10⁻¹³.

## Where the logarithm jumps or fails

- **SO(3) and SE(3).** At a half turn, πn and -πn are both logarithms. You get one of them, and nearby rotations can give the other.
- **SU(2).** Vectors go up to length 2π, so `interpolate(SU2, …)` may take the long way around in space. Use `SO3` for the shortest rotation. `log(-1)` throws, because every direction works.
- **SL(2,R).** An element of trace at most -2 throws. All but -1 have no logarithm. For an isometry of the plane, -g is the same map and has one.
- **SL(2,C).** Trace -2 throws. The logarithm jumps where the trace is real and less than -2.

Bad input throws too: a vector that is not finite, a determinant or trace that is off, a quaternion that is not a unit, or a point outside its space. `SO3.act` and `SO3.mul` do not check that a matrix is a rotation, but `SO3.log` does.

A million successive products of rotations left R Rᵀ within 5 × 10⁻¹¹ of the identity. To clean up a longer run, use `SU2.toSO3(SO3.toSU2(R))`.

## See it working

[Tumbling body](../../../demos/tumbling-body/main.ts) · [Möbius plane](../../../demos/mobius-plane/main.ts) · [tests](../../../test/kit/lie.test.mjs)
