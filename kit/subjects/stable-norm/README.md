# The stable norm of a punctured torus

Import from `kit/subjects/stable-norm`. The surface is a complete hyperbolic torus with one cusp. The stable norm on its homology H₁ = ℝ² assigns to a primitive integer class the length of the simple closed geodesic in that class. This module computes those lengths, polygons inside and outside the unit ball, and the area as a function of the hyperbolic structure.

```ts
import { markedTorus, normBall, remark, stableNorm, traceOf } from 'kit/subjects/stable-norm'

// Traces of the simple curves (1,0), (0,1) and (1,1), with x² + y² + z² = xyz.
const torus = markedTorus([3, 15, 6])
traceOf(torus, [2, 1]) // 3
stableNorm(torus, [2, 1]) // 1.9248…, the length 2 arccosh(3/2)
stableNorm(torus, [4, 2]) // twice that

const ball = normBall(torus, 4)
ball.inner.area // 0.8917179…
ball.outer?.area // 0.8918043…
ball.excess // 8.647e-5, the difference

// Use the classes (1,0) and (2,1) as the new basis.
const better = remark(torus, [1, 0], [2, 1])
better.traces // [3, 3, 3], the hexagonal torus
normBall(better, 4).inner.area // unchanged
```

## The marking

A torus is stored as its three shortest curves, whose slopes are integer classes a, b and a + b in the basis you chose. `torus.shortest` lists them as `{ slope, trace }`. They are found by Markoff's descent: while the longest of three curves can be exchanged for a shorter one, exchange it. When two choices are equally short, as on the square torus, either may be kept. The areas do not depend on it.

- `remark(torus, a, b)` rewrites the slopes of these three curves and leaves their traces alone. The curve now called (p,q) is the one that was called pa + qb. The polygons move by the corresponding integer matrix and their areas stay the same, up to the last digits.
- Reading a torus from three traces in a bad marking costs accuracy, because three long curves determine the short ones less precisely. Keep a `MarkedTorus` and use `remark` in preference to passing traces around.

## What the polygons bound

`normBall(torus, N)` uses the classes ma + nb with m² − mn + n² ≤ N², where a and b come from `torus.shortest`. The cutoff N counts from the shortest curves, so the same N means the same polygon in every marking, up to a symmetry of the torus when curves tie. All statements hold for every integer N ≥ 1. The curves used are in `curves`, one from each opposite pair, in angular order.

| Result   | Exact statement                                                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `inner`  | The convex hull of the points ±v/ℓ(v). These lie on the unit sphere, so the hull is inside the ball.                          |
| `outer`  | The intersection of the half-planes given by both one-sided support lines at every one of those points. It contains the ball. |
| `excess` | area(outer) − area(inner). The true area lies between the two, so either one is within `excess` of it.                        |

The first line follows from convexity. The second uses the formula of [Doan, Li and Nguyen](https://arxiv.org/abs/2605.14574), derived in [cap.ts](cap.ts), for the slope of the norm at a corner. It involves the trace of u + v. Two curves u and v determine only the pair of traces of u ± v, so the marking must decide which is which. Between neighbours in this fan u + v is never the shorter one.

**These are Float64 estimates of exact bounds.** Rounding can move an area either way, so the printed numbers certify nothing. For that see the interval arithmetic in the `stable-norm` project.

- Against 200-digit values, areas for N up to 16 agree to about 3 parts in 10¹⁵ on two ordinary tori, and to 3 in 10¹⁴ on one whose shortest trace is 2.003. Near the cusp a length depends on t − 2, where t is the shortest trace, and rounding t alone moves lengths and areas by a relative amount up to about 10⁻¹⁶/(t − 2), and `excess` by a few times that. At t = 2.0000000001 we measured 4 × 10⁻⁸ in area and 10⁻⁷ in `excess`.
- `excess` is computed without subtracting areas, and away from the cusp keeps about 12 digits even when it is far below the rounding error of the areas. On the hexagonal torus at N = 24 it is 4 × 10⁻²³ and the two areas are equal as printed.
- Once the traces of two neighbours multiply to about 10¹⁶², their support lines can agree completely in Float64. On the hexagonal torus this happens before N = 200. Then `outer` and `excess` are `undefined` and `unresolved` lists the pairs of slopes. The inner polygon is still returned.

## Varying the hyperbolic structure

For pictures, project the surface x² + y² + z² = xyz along (1,1,1) to a plane, with coordinates a = (x − y)/√2 and b = (x + y − 2z)/√6. Every point (a,b) has exactly one torus above it.

```ts
tracesAbove([0, 0]) // [3, 3, 3], the traces of (1,0), (0,1), (1,1)
projectTraces([3, 6, 3]) // approximately [-2.121, 1.225], the point below
```

For derivatives use the simplex coordinates α = x/yz, β = y/xz, γ = z/xy, which are positive with sum 1. The traces are explicit, x = 1/√(βγ), y = 1/√(αγ), z = 1/√(αβ), so no equation has to be solved. `tracesFromSimplex` is this map as a formula. See [functions](../../math/functions/README.md) for `compose`, `jet` and `evaluate`.

```ts
import { compose, evaluate, jet } from 'kit/math/functions'
import { innerArea, simplexCoordinates, tracesFromSimplex } from 'kit/subjects/stable-norm'

const area = compose(innerArea(8), tracesFromSimplex) // a function of (α, β)
const J = jet(area, [1 / 3, 1 / 3], 2) // at the hexagonal torus
J.value // [0.8918031568…]
J.partial(1, 0) // approximately [0], a critical point
J.partial(2, 0) // [1.0378…], ∂²/∂α²

evaluate(tracesFromSimplex, [1 / 3, 1 / 3]) // approximately [3, 3, 3]
simplexCoordinates([2 * Math.SQRT2, 2 * Math.SQRT2, 4]) // approximately [1/4, 1/4], with γ = 1/2
```

`innerArea(N)` is a formula in the traces (x, y, z). Compose it with any coordinates whose target is `traceSpace`.

- Its curves are (m,n) with m² − mn + n² ≤ N² in the marking of (x, y, z). It equals `normBall(…, N).inner.area` when α, β, γ ≤ 1/2, which is when (1,0), (0,1) and (1,1) are the three shortest curves. Elsewhere it is still a lower bound for the area, but a poorer one. Pass the traces of `torus.shortest` to stay in the good region.
- **A small excess says nothing about derivatives.** These are the exact derivatives of a polygon's area, up to rounding. At the hexagonal torus ∂²/∂α² is −3.76 at N = 1 and +0.12 at N = 2, on the way to 1.04. Raise N and watch the derivatives settle. That is evidence and no bound.
- `normBall(…).inner.area` is continuous, with a crease where the three shortest curves change, as at the square torus. The crease belongs to the polygon. `innerArea(N)` has none, so its derivatives make sense there, but a fixed polygon lacks the symmetry of the square torus and its gradient there tends to zero only as N grows.

## Errors

`markedTorus` refuses traces that are not positive or miss the equation by more than one part in 10¹². Give irrational traces in full, as `2 * Math.SQRT2`. `traceOf` takes primitive classes only, and `stableNorm` takes any integer class. Traces that overflow throw, and `markedTorus` needs their squares to be finite too, so traces below about 10¹⁵⁴. `tracesAbove` refuses points beyond 10²⁵.

Demos: [norm-ball-bracket](../../../demos/norm-ball-bracket/main.ts), [stable-norm-landscape](../../../demos/stable-norm-landscape/main.ts). [Tests](../../../test/kit/stable-norm.test.mjs).
