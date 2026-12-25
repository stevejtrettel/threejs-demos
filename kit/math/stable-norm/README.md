# The stable norm of a punctured torus

Import from `kit/math/stable-norm`. The surface is a complete hyperbolic torus with one cusp. The stable norm on its homology H₁ = ℝ² assigns to a primitive integer class the length of the simple closed geodesic in that class. This module computes those lengths, polygons inside and outside the unit ball, and the area as a function of the hyperbolic structure.

```ts
import { markedTorus, normBall, remark, stableNorm, traceOf } from 'kit/math/stable-norm'

// Traces of the simple curves (1,0), (0,1) and (1,1), with x² + y² + z² = xyz.
const torus = markedTorus([3, 15, 6])
traceOf(torus, [2, 1])        // 3
stableNorm(torus, [2, 1])     // 1.9248…, the length 2 arccosh(3/2)
stableNorm(torus, [4, 2])     // twice that

const ball = normBall(torus, 4)
ball.inner.area               // 0.8917179…
ball.outer?.area              // 0.8918043…
ball.excess                   // 8.647e-5, the difference

// Use the classes (1,0) and (2,1) as the new basis.
const better = remark(torus, [1, 0], [2, 1])
better.traces                 // [3, 3, 3], the hexagonal torus
normBall(better, 4).inner.area // unchanged
```

## The marking

A torus is stored as its three shortest curves, whose slopes are integers a, b and a + b in the basis you chose. `torus.shortest` shows them. They are found by Markoff's descent: while the longest of three curves can be exchanged for a shorter one, exchange it.

- `remark(torus, a, b)` changes the integers and leaves the traces alone. The curve now called (p,q) is the one that was called pa + qb. The polygons move by the corresponding integer matrix and their areas stay the same, up to the last digits.
- Reading a torus from three traces in a bad marking costs accuracy, because three long curves determine the short ones less precisely. Keep a `MarkedTorus` and use `remark` in preference to passing traces around.

## What the polygons bound

`normBall(torus, N)` uses the classes ma + nb with m² − mn + n² ≤ N², where a and b come from `torus.shortest`. The cutoff N counts from the shortest curves, so the same N means the same polygon in every marking. All statements hold for every integer N ≥ 1.

| Result | Exact statement |
| --- | --- |
| `inner` | The convex hull of the points ±v/ℓ(v). These lie on the unit sphere, so the hull is inside the ball. |
| `outer` | The intersection of the half-planes given by both one-sided support lines at every one of those points. It contains the ball. |
| `excess` | area(outer) − area(inner). The true area lies between the two, so either one is within `excess` of it. |

The first line follows from convexity. The second uses the formula of [Doan, Li and Nguyen](https://arxiv.org/abs/2605.14574), derived in [cap.ts](cap.ts), for the slope of the norm at a corner. It involves the trace of u + v. Two curves u and v determine only the pair of traces of u ± v, so the marking must decide which is which. Between neighbours in this fan u + v is never the shorter one.

**These are Float64 estimates of exact bounds.** Rounding can move an area either way, so the printed numbers certify nothing. For that see the interval arithmetic in the `stable-norm` project.

- Against 200-digit values, areas agree to about 3 parts in 10¹⁵ on two ordinary tori, and to 3 in 10¹⁴ on one whose shortest trace is 2.003. Near the cusp a length depends on trace − 2, which has few digits left.
- `excess` is computed without subtracting areas, and keeps about 12 digits even when it is far below the rounding error of the areas. On the hexagonal torus at N = 24 it is 4 × 10⁻²³ and the two areas are equal as printed.
- With very long curves, beyond traces of about 10¹⁵⁰, two support lines can agree completely in Float64. Then `outer` and `excess` are `undefined` and `unresolved` lists the pairs of slopes. The inner polygon is still returned.

## Varying the hyperbolic structure

`tracesAbove([a, b])` is the symmetric picture of Teichmüller space, the surface x² + y² + z² = xyz projected along (1,1,1) to the plane. Every point has one torus above it, and (0,0) gives (3,3,3). `projectTraces` goes back.

For derivatives use the simplex coordinates α = x/yz, β = y/xz, γ = z/xy, which are positive with sum 1. The traces are explicit in α and β, so no equation has to be solved.

```ts
import { compose, jet } from 'kit/math/functions'
import { innerArea, simplexCoordinates, tracesFromSimplex } from 'kit/math/stable-norm'

const area = compose(innerArea(8), tracesFromSimplex)   // a function of (α, β)
const J = jet(area, [1/3, 1/3], 2)                      // at the hexagonal torus
J.value                 // [0.8918031568…]
J.partial(1, 0)         // approximately [0], a critical point
J.partial(2, 0)         // [∂²/∂α²], positive

simplexCoordinates([2 * Math.SQRT2, 2 * Math.SQRT2, 4])  // approximately [1/4, 1/4], with γ = 1/2
```

`innerArea(N)` is a formula in the traces (x, y, z). Compose it with any coordinates whose target is `traceSpace`.

- Its curves are (m,n) with m² − mn + n² ≤ N² in the marking of (x, y, z). It equals `normBall(…, N).inner.area` when α, β, γ ≤ 1/2, which is when (1,0), (0,1) and (1,1) are the three shortest curves. Elsewhere it is still a lower bound for the area, but a poorer one. Pass the traces of `torus.shortest` to stay in the good region.
- **A small excess says nothing about derivatives.** These are the exact derivatives of a polygon's area, up to rounding. At the hexagonal torus the second derivative changes sign between N = 1 and N = 2.
- `normBall(…).inner.area` is continuous, with a crease where the three shortest curves change.

## Errors

`markedTorus` refuses traces that are not positive or miss the equation by more than one part in 10¹². Give irrational traces in full, as `2 * Math.SQRT2`. `traceOf` takes primitive classes only, and `stableNorm` takes any integer class. Traces that overflow throw.

Demos: [norm-ball-bracket](../../../demos/norm-ball-bracket/main.ts), [stable-norm-landscape](../../../demos/stable-norm-landscape/main.ts). [Tests](../../../test/kit/stable-norm.test.mjs).
