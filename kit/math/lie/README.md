# Lie groups and their actions

Rotations, rigid motions and Möbius maps, with the exponential, the logarithm and the spaces they act on. Rotations and rigid motions are plain arrays and objects, so they can be saved, copied and sent to a worker. Complex entries and points are the kit's [`Complex`](../complex/README.md). It runs in Node and in the browser.

```ts
import { SO3, interpolate, matrix4 } from 'kit/math/lie'

const turn = SO3.exp([0, 0, Math.PI / 2]) // a quarter turn about z
const tilt = SO3.exp([1, 0, 0], 0.3) // exp(0.3 X), an angle of 0.3 about x
const R = SO3.mul(tilt, turn) // turn first, then tilt

SO3.act(R, [1, 0, 0]) // where R takes the x axis
SO3.log(R) // angle times axis, of length at most π
const path = interpolate(SO3, SO3.identity, R)
path(0.5) // halfway along the shortest rotation

mesh.matrixAutoUpdate = false // in three.js
mesh.matrix.fromArray(matrix4(path(0.5), [0, 0, 2])) // rotation, position
```

## The five groups

| Group  | An element                          | Its Lie algebra                                  |
| ------ | ----------------------------------- | ------------------------------------------------ |
| `SO3`  | three rows of a rotation matrix     | `[x, y, z]`, the axis times the angular speed    |
| `SU2`  | a unit quaternion `[w, x, y, z]`    | the same vectors as `SO3`                        |
| `SE3`  | `{ rotation, translation }`         | `{ omega, v }`, the velocity field p ↦ ω × p + v |
| `SL2R` | `[[a, b], [c, d]]` of determinant 1 | real matrices of trace 0                         |
| `SL2C` | the same with `Complex` entries     | complex matrices of trace 0                      |

Each has `identity`, `mul(g, h)`, `inverse(g)`, `exp(X, t = 1)`, `log(g)` and `Ad(g, X)`, the conjugate gXg⁻¹. In a product the right factor acts first. `exp(X, t)` means exp(tX), so a loop over `t` traces a one-parameter subgroup. `interpolate(group, g, h)` returns the path g exp(t log(g⁻¹h)).

Each name is both a value and a type, so `R: SO3` means R ∈ SO(3). For `Matrix` methods, use `matrix(R)` from `kit/math`.

To step an orientation with angular velocity ω, write `SO3.mul(SO3.exp(omega, dt), R)` if ω is in space axes and `SO3.mul(R, SO3.exp(omega, dt))` if it is in body axes. Either way R stays a rotation, and the step is exact while ω is constant.

**Changing groups.** `SU2.toSO3(q)` is the double cover, and `SO3.toSU2(R)` is the lift with w ≥ 0. `SU2.toSL2C(q)` and `SL2R.toSL2C(g)` are the inclusions.

## The actions

| Space            | Points                                 | Action                                            |
| ---------------- | -------------------------------------- | ------------------------------------------------- |
| R³               | `[x, y, z]`                            | `SO3.act(R, p)`, `SU2.act(q, p)`, `SE3.act(g, p)` |
| S³               | a unit quaternion                      | `SU2.mul(q, p)`                                   |
| Upper half-plane | a `Complex` with im ≥ 0, or `infinity` | `halfPlane.act(g, z)`, g in `SL2R`                |
| Unit disk        | a `Complex` with \|w\| ≤ 1             | `disk.act(g, w)`, the same g in `SL2R`            |
| Riemann sphere   | a `Complex`, or `infinity`             | `riemannSphere.act(g, z)`, g in `SL2C`            |
| Hyperbolic space | `[x, y, t]` with t > 0                 | `halfSpace.act(g, p)`, g in `SL2C`                |

`halfPlane`, `disk` and `halfSpace` have a `distance`, with curvature -1. To change model use `halfPlane.toDisk`, `disk.toHalfPlane`, `halfSpace.toBall` and `halfSpace.fromBall`. The disk coordinate is w = (z - i)/(z + i), so i goes to the center, 0 to -1 and infinity to 1. The point (0, 0, 1) is the center of the ball.

`infinity` comes from `kit/math/complex`, and is not a number. The actions on the half-plane and the sphere can return it, so check `p === infinity` before reading `p.re`, or write `finite(p)` where you know better. For example, no matrix takes an interior point of the half-plane to ∞. `distance`, `toDisk` and the actions accept the result as it is. `riemannSphere.toSphere(p)` puts ∞ at the north pole, and `fromSphere` goes back.

`classify(g)` gives `'identity'`, `'elliptic'`, `'parabolic'`, `'hyperbolic'` or `'loxodromic'` for an element of `SL2R` or `SL2C`. It describes the Möbius map, so g and -g give the same answer and -1 is the identity.

`riemannSphere.fixedPoints(g)` lists the fixed points in no particular order: two, one if g is parabolic, or none for ±1. `halfPlane.fixedPoints(g)` keeps those in the closed half-plane. That is one interior point if g is elliptic, and otherwise real numbers or `infinity`, on the boundary.

For mirrors, circles, geodesics between two points and tilings, use [`kit/math/spaces`](../spaces/README.md). Here a hyperbolic geodesic is an orbit of a one-parameter subgroup:

```ts
import { I } from 'kit/math/complex'
import { SL2R, halfPlane } from 'kit/math/lie'

const stretch = [
  [1 / 2, 0],
  [0, -1 / 2],
] as const // unit speed along the imaginary axis
const g: SL2R = [
  [2, 1],
  [1, 1],
] // any g moves it to another geodesic
const geodesic = (s: number) => halfPlane.act(SL2R.mul(g, SL2R.exp(stretch, s)), I)

halfPlane.distance(geodesic(0), geodesic(3)) // 3
halfPlane.toDisk(geodesic(3)) // the same point in the disk
```

The rotations about i are `SL2R.exp([[0, -1], [1, 0]], t)`. This turns the plane **clockwise by 2t**, so t = π gives -1, which moves nothing.

## The Hopf map

`hopf(q)` is the point of S² where the rotation q takes the north pole. `hopfLift(p)` is one point of the fiber over p. It is continuous except at the south pole, where some jump is unavoidable. Multiply on the right to go around the fiber.

```ts
import { curve } from 'kit/math'
import { hopf, hopfFiber, stereographic } from 'kit/math/lie'

const fiber = hopfFiber([1, 0, 0]) // a curve in S³, for 0 ≤ t ≤ 4π
hopf(fiber.evaluate(2)) // [1, 0, 0]
const circle = curve(fiber.domain, t => stereographic(fiber.evaluate(t))) // in space, to draw
```

- `stereographic([w, x, y, z])` is (x, y, z)/(1 + w). It throws at -1, which lies on the fiber over the north pole.
- `hopfWindow` is the same projection from another point, used by [hopf-links](../../../demos/hopf-links/model.ts) and [pinkall](../../../demos/pinkall/model.ts). It draws the fiber over the north pole as the vertical axis. `hopfCircle(p)` gives the circles it draws directly, with `center`, `axis` and `radius`.
- `hopfTorus(loop)` is the flat torus of all the fibers over a closed curve on the sphere. `torus.fiber(v).lift(t)` is the point at t along the fiber over the fraction v of the curve, and `torus.modulus` its conformal type.
- `flatTorus([x, y])` is a torus of any shape you ask for, that of the lattice with periods 1 and τ = x + iy. `torus.at(x, y)` rolls the plane onto it without stretching and gives the point of S³ with its two unit tangents. `torus.seen(x, y)` is the same in space, to draw, and `torus.sides` are the periods as vectors of that plane. [Rolling up a flat torus](../../../demos/rolling-torus/model.ts) uses it.

## A rigid body

```ts
import { rigidBody, SO3, type RigidBodyState } from 'kit/math/lie'

const body = rigidBody([1, 2, 2.5]) // principal moments of inertia
let state: RigidBodyState = { R: SO3.identity, L: [0.02, 1, 0] }
for (let i = 0; i < 1000; i++) state = body.step(state, 0.02)
```

R takes body axes to space axes, and L is the angular momentum **in body axes**. The momentum in space is `SO3.act(R, L)`. `body.angularVelocity(L)` is Ω in body axes, and `body.kineticEnergy(L)` is the energy of rotation.

A second argument adds a torque about the pivot, also in body axes. It may depend only on R. Here is a top with its center of mass on the third axis and gravity along -z. The row `R[2]` is the vertical direction seen in body axes, so `R[2][2]` is the cosine of the tilt. Use moments about the pivot.

```ts
const mgl = 1
const top = rigidBody([1, 1, 0.3], ([, , [x, y]]) => [mgl * y, -mgl * x, 0])
let spinning: RigidBodyState = { R: SO3.exp([0.5, 0, 0]), L: [0, 0, 3] }
spinning = top.step(spinning, 0.01)
const energy = top.kineticEnergy(spinning.L) + mgl * spinning.R[2][2]
const tilt = Math.acos(spinning.R[2][2])
```

A step is a product of exact rotations. The error is second order in the step, so halve the step and compare to choose one. Without torque there is more. The momentum in space is constant up to rounding, and a body with two equal moments moves exactly. Over a million steps of 0.02 with moments 1, 2, 2.5, the energy stayed within 3.3 × 10⁻⁷ of its starting value and the momentum within 3 × 10⁻¹³.

## Where the logarithm jumps or fails

These rules are about `log`, and so also `interpolate`. Every other function accepts the whole group.

- **SO(3) and SE(3).** At a half turn, πn and -πn are both logarithms. You get one of them, and nearby rotations can give the other.
- **SU(2).** Vectors have length less than 2π, so `interpolate(SU2, …)` may take the long way around in space. Use `SO3` for the shortest rotation. `log(-1)` throws, because every direction works, and so does `interpolate(SU2, q, h)` when h is -q up to rounding. Replace h by -h if you only want the rotation.
- **SL(2,R).** `SL2R.log` throws for trace at most -2, up to rounding. Only -1 has logarithms there, and it has many. For an isometry of the plane, take the logarithm of -g instead, which is the same map: `SL2R.mul([[-1, 0], [0, -1]], g)`.
- **SL(2,C).** `SL2C.log` throws for trace -2, up to rounding. It jumps where the trace is real and less than -2.

In the 2×2 groups g⁻¹h loses digits when g and h have large entries. At hyperbolic distance 16 from i, `interpolate` still has 9 digits. Near distance 20 it throws, because the determinant is no longer 1.

`classify`, `fixedPoints` and `log` square the entries, so they throw when the trace is above about 10¹⁵⁴.

Bad input throws too: a rotation vector that is not finite, a determinant or trace that is off, a quaternion that is not a unit, or a point outside its space. `SO3.act` and `SO3.mul` do not check that a matrix is a rotation, but `SO3.log` does.

A million successive products of rotations left R Rᵀ within 10⁻¹⁰ of the identity. To clean up a longer run, use `SU2.toSO3(SO3.toSU2(R))`.

## See it working

[Tumbling body](../../../demos/tumbling-body/main.ts) · [Möbius plane](../../../demos/mobius-plane/main.ts) · [tests](../../../test/kit/lie.test.mjs)
