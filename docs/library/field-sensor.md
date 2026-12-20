# A field and a sensor

[Design](design.md) · [Study C](review/studies.md#C) · [Mathematical source](../../demos/field-sensor/model.ts) · [Regression tests](../../test/kit/field-sensor.test.mjs)

Run `npm run dev` and open **field-sensor**. Drag the sensor and watch the solve count. Change the source strength, then the conductivity. Click **Compare ∂u / ∂a** to compute a derivative two ways. Run `node demos/field-sensor/check.mjs` to reproduce the calculations without a renderer.

## Prepare once, solve twice, read anywhere

We solve $-\nabla\cdot(\kappa\nabla u)=f$ on the unit square with zero Dirichlet boundary data. Start with $\kappa=1$. The [public entry point](../../kit/math/discrete/index.ts) specializes to this geometry and boundary condition.

```ts
import { squareGrid, poisson, sineTransform, reconstruct, bilinear } from 'kit/math/discrete'
import { prepare, solve, requireComplete } from 'kit/math/problems'

const grid = squareGrid({ intervals: 64 })
const A = poisson(grid)
const inverse = prepare(A, sineTransform())
const f = (x: number, y: number) =>
  2 * Math.PI**2 * Math.sin(Math.PI*x) * Math.sin(Math.PI*y)
const run = solve(A.load(f), inverse)
const u = requireComplete(run)
const read = reconstruct(u, bilinear())
const v = requireComplete(solve(A.load(() => 1), inverse))

u.at(32,32)                 // 1.0002008218097
read.evaluate([.33,.72])    // uses the first solution
inverse.solves              // 2
```

The grid has $n$ equal intervals in each direction, $h=1/n$. The current implementation accepts powers of two from 2 to 2048. That restriction comes from the shared radix-two implementation. Coefficients have index $j(n+1)+i$ for the node $(ih,jh)$. `u.coefficients()` gives an owned Float64 copy including the zero rim. `grid.sample(g)` samples the free nodes of a known field. Optional `exclude(i,j)` in the grid constructor fixes additional interior nodes to zero. Bilinear reconstruction extends those zeros across the enclosing square.

The grid captures the mask. The operator captures edge conductivities. A load captures its data when constructed. Reuse the same operator and preparation for a new load. Build a new operator and preparation after changing conductivity. A mask change requires a new grid. Identity checks reject a foreign load or field even at exactly the same dimensions. Keeping an old solution keeps its coefficients valid after later solves. The demo explicitly passes the retained field to both views.

## What convergence establishes

For unit conductivity use the five-point stencil $A=h^2(-\Delta_h)$. A source density contributes $b_{ij}=h^2 f(ih,jh)$. By contrast, `A.apply(grid.sample(g))` manufactures a discrete load directly. This isolates the solver from continuum approximation error. The sine mode above has stencil eigenvalue $8\sin^2(\pi/(2n))$, giving the center value

$$
u_h(1/2,1/2)=\left(\frac{\pi}{2n\sin(\pi/(2n))}\right)^2.
$$

The [check script](../../demos/field-sensor/check.mjs) compares the sine inverse, unpreconditioned conjugate gradients and this exact amplitude. Representative Node 26.13.1 results follow.

| Intervals | Center | Absolute continuum error | Relative residual of sine solve |
| ---: | ---: | ---: | ---: |
| 16 | 1.0032189644 | 0.003219 | 5.9 × 10⁻¹⁵ |
| 32 | 1.0008035777 | 0.000804 | 2.5 × 10⁻¹⁴ |
| 64 | 1.0002008218 | 0.000201 | 1.3 × 10⁻¹³ |
| 128 | 1.0000502009 | 0.000050 | 5.6 × 10⁻¹³ |

The continuum error falls by a factor close to four at each refinement. The discrete center error stays below $10^{-13}$ in these tests. Subtracting neighboring samples to check the residual loses relative precision as the mesh becomes finer.

A complete run meets the requested relative Euclidean residual tolerance against the original load. For a zero load the residual is absolute. The default tolerance is $10^{-11}$ and the CG limit is $5n$ iterations. Inspect `run.report` for method, tolerance, iterations, status and residual. `requireComplete` throws with the failed run as its cause on a limit, breakdown or precision failure. Invalid inputs and incompatible preparations throw directly.

The [solver kernels](../../kit/math/discrete/kernels.ts) also serve the [Laplacian comparison](laplacian.md). They rescale extreme loads before applying the solver, recompute the true residual with scaled norms and reject overlapping load and solution storage before clearing scratch. The [R5 tests](../../test/kit/laplacian.test.mjs) include a tiny nonzero load that previously passed at zero iterations. The low-level `kernels` namespace uses borrowed work arrays. Prefer the retained field interface above for sketches.

## A fixed sensor and a moving one

Write $B$ for oriented edge differences with zero extension at fixed nodes. For a positive sampled conductivity, $A=B^T\operatorname{diag}(\kappa_e)B$ uses edge midpoints. Symmetry and positive definiteness on free nodes allow CG. For a variable material or a mask use the full-square sine inverse as a preconditioner. Direct sine inversion requires the complete square and the default unit operator.

```ts
import { conjugateGradient } from 'kit/math/discrete'

const K = poisson(grid, x => 1 + 2*x)
const P = prepare(K, conjugateGradient({ preconditioner: 'sine' }))
const base = requireComplete(solve(K.load(f), P))
const point = [.33, .72] as const
const c = K.sensor(point)
const rhs = K.variation(base, { conductivity: x => x })
const du = requireComplete(solve(rhs, P))
const lambda = requireComplete(solve(c, P))
const forward = c.pair(du)
const adjoint = rhs.pair(lambda)
```

The sensor scatters bilinear interpolation weights to free nodes. It acts as a discrete covector without the source area factor. For perturbations of the source and conductivity, `variation` constructs $r=h^2\delta f-(\delta A)u$. Thus $A\delta u=r$, $A^T\lambda=c$ and $c^T\delta u=\lambda^T r$. The same prepared solver handles the transpose because this stencil is symmetric. For many sensors reuse the forward field. For many parameter directions reuse the adjoint and change only the variation load.

At $n=64$, $\kappa=1+ax$, $a=2$, the forward and adjoint readings were −0.077144784248018 and −0.077144784247967. Fresh solves at $a\pm 10^{-4}$ gave a centered difference of −0.077144784284000. The forward and transpose solves took 21 and 18 iterations. The script records setup, a base solve and 10,000 reconstruction queries separately. Only the base solve advances the counter during that sequence.

For sensor velocity $v$, add $\nabla(I_h u)\cdot v$ to the fixed-sensor rate. `read.probe(point)` returns the value and spatial partials of the bilinear reconstruction. On a vertical grid line it leaves `dx` undefined and preserves the tangential partial within an open edge. The analogous rule applies to horizontal lines. At a node both are unspecified. This avoids silently choosing a side.

**Limit of the comparison.** Tolerance-stopped CG approximates a linear inverse. At the [R4 settings](review/findings.md) the relative pairing defect was 9.01% at tolerance 0.1 even though both solves passed. It fell below $6\times10^{-13}$ at tolerance $10^{-11}$. Check the observable and its variation independently under refinement. These measurements do not certify a continuum derivative.
