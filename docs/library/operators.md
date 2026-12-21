# When a function returns a function

[Casebook](function-cases.md) · [Native coordinate maps](../../kit/math/functions/README.md) · [Working authoring example](../../experiments/math/operators/author.ts) · [Run the studies](#reproduce)

[Follow-up on curved spaces](spaces.md) applies these operators to tangent vectors, covectors and changing coordinates.

The [authoring guide](authoring-functions.md) now adds higher-order time and peak height, a discrete PDE sensor jet and full mixed derivatives of a finite inner polygon. The callable arc and field retain their typed first-order rules.

**Recommendation.** Let an author pass a function to another function, receive a function back, and compose the result. Let each space say what counts as a perturbation and what can act on that perturbation. Use the existing formula compiler inside an operator wherever the coordinates are small and explicit. A PDE solver can own its grid, numerical method and local derivative rule.

I tested this design outside the kit. The study uses the repository's actual solver, integrator and differentiation code. The call syntax works today in [experiments/math/operators](../../experiments/math/operators). Naming and generality are still open.

## How it reads

Fix the source at 1, take conductivity κₚ(x,y) = exp(pxy), and impose zero temperature on the unit square's boundary. A material parameter p selects an entire conductivity function. The elliptic solve returns another function, temperature. A sensor reads a weighted average at two locations.

```ts
import { experiment } from './author.ts'

const { conductivity, temperature, grid, sensor, response } = experiment(64)
const k = conductivity(0.4)
const T = temperature.linearize(0.4) // one PDE solve
const u = T.value                    // a callable field
const reading = sensor(u)

k(0.3,0.7)                          // conductivity here
u(0.3,0.7)                          // temperature here
grid.spatial(u,0.3,0.7)             // spatial derivative inside this cell

const change = T.push(1)            // one tangent solve, returns another field
change(0.3,0.7)                     // ∂u/∂p here
const rate = sensor(change)

// Same rate by pulling a sensor load back through the whole calculation.
// Reuse T to avoid repeating the base solve.
const load = sensor.linearize(u).pull(1)
const check = T.pull(load)

// Or prepare the whole composed scalar measurement at another parameter.
const J = response.linearize(0.5)
const slope = J.pull(1)
```

The [definitions](../../experiments/math/operators/author.ts) are short enough to read together.

```ts
const conductivity = family(expression(parameters, (p,x,y) => p.mul(x).mul(y).exp()))
const materials = compose(fixedSource(one), conductivity)
const temperature = compose(grid.solve, materials)
const response = compose(sensor, temperature)
```

This gives three different mathematical operations that can all be mistaken for “the derivative of temperature”.

| Expression | Holds fixed | Varies | Result |
| --- | --- | --- | --- |
| `grid.spatial(u,x,y)` | material and source | location | two spatial partials |
| `T.push(dp)` | observation coordinates | material parameter | an entire field |
| `T.pull(load)` | a chosen measurement at this linearization | parameter, via its dual | a covector on the parameter line |

For a moving probe z(p), the derivative is the field variation evaluated at z plus the spatial differential applied to z′. The [tests](../../experiments/math/operators/elliptic.test.mjs) compare this sum with fresh solves. The bilinear interpolant is continuous, but across a cell edge the two normal derivatives can differ. The spatial routine conservatively asks for an open cell. The fixed-location temperature can still be evaluated on the edge.

## Which objects have to survive composition?

The [operator experiment](../../experiments/math/operators/operator.ts) has one callable object and one local calculation.

- **Space.** A value type X, a direction type V and a covector type C, with a pairing C × V → ℝ. A grid checks ownership at runtime. Two grids with the same number of nodes can still have different meanings.
- **Operator.** A callable F with source and target spaces and a linearization rule. The rule returns an owned value and two actions. Composition evaluates the inner linearization once, gives its value to the outer linearization and composes the actions in the appropriate order.
- **Pairing.** For each local result L, require ⟨α,L.push(v)⟩ = ⟨L.pull(α),v⟩. This can be checked without coordinates or a dense matrix. On the parameter line a covector is a number. On the conductivity space it is a callable that accepts a perturbation field. On the discrete solution space it is a load in the dual basis.

The distinction matters. A positive conductivity can vary in a signed direction. A sensor can act on a field without being a field of the same kind. A point evaluation is legitimate on this finite-dimensional space of continuous bilinear functions. Do not assume point evaluation on a continuum space of equivalence classes.

The [type checks](../../experiments/math/operators/types.ts) reject a field passed where a load is expected. One numerical representation used here is a callable with privately owned coefficients. Given u, calling u(x,y) interpolates the coefficients. A second operator on the same grid can read them directly. The caller must explicitly project onto another grid. Two consecutive inverses with different frozen conductivities can therefore be written as

```ts
const A = grid.inverse(k1)
const B = grid.inverse(k2)
const f = grid.project(source)
const u = compose(B,A)(f)
```

This takes two solves. Both operators reuse their prepared solver, and neither resamples its input field. The projection copies interior values and imposes the zero boundary. In this experiment plain callbacks are sampled at evaluation time. Treat their captures as fixed throughout an evaluation. Solved fields and linearizations retain snapshots, independent of subsequent solver runs.

### What I would keep and what I would change

| Approach | Where it worked | Limitation |
| --- | --- | --- |
| Plain callable | Spatial probes and source definitions are extremely simple. | Calling alone gives no basis identity, derivative rule or guarantee that work is reused. |
| Flat coordinate formula | Parameterizing conductivity, field-stage variations and implicit Taylor calculations. | Expanding all PDE unknowns into one graph would lose the solver structure. |
| Callable with a known representation | The field has both pointwise evaluation and cheap reuse by another solve. | Transferring to a new space requires a stated interpolation or projection. |
| Space-aware operator with local actions | The same composition law handles numbers, functions, measurements and orbit segments. | Six free type parameters are cumbersome for authors declaring their own operators. The prototype requires both actions and its load type admits only loads built on that grid. |

**Proposed authoring rule.** Make the value callable when pointwise evaluation makes sense. Let named spaces infer the direction and dual types. Keep buffer methods for inner loops. Let a solver supply a custom rule and expose incomplete capabilities. Keep a solver's stopping criteria and numerical diagnostics outside the differentiated coordinates. Make reuse deliberate through a saved calculation. Calling the same operator twice currently starts two computations. This is more predictable than caching arbitrary closures or floats.

## Elliptic operator and adjoint

The [elliptic implementation](../../experiments/math/operators/elliptic.ts) solves −div(κ∇u) = f. At n intervals per side, h = 1/n. B forms oriented endpoint differences on edges touching the interior. Boundary values are fixed to zero. K contains conductivity samples at edge midpoints. On the interior

$$
A=B^T K B,\quad Au=h^2 f,\qquad
A\,\delta u=h^2\delta f-B^T\delta K\,Bu.
$$

The implementation reuses the [conjugate gradient plan](../../demos/laplacian/solve.ts) with the [constant-coefficient sine inverse](../../demos/laplacian/sine.ts) as preconditioner. An off-grid reading contributes its four bilinear weights to a nodal load c, excluding the fixed boundary. Solve Aᵀλ = c. Since the stencil is symmetric the same solver works. Then

$$
c^T\delta u = h^2\lambda^T\delta f -
\sum_e (B\lambda)_e(Bu)_e\,\delta\kappa_e.
$$

The pullback stores these weights. It can act on a new pair of functions by sampling and contracting, with no further solve. For a nodal load c, the discrete L² density is c/h² because the pairing is h² times the dot product. This conversion is specific to the chosen grid and inner product. It is tested independently. An FEM mass matrix would change the conversion.

### Work and accuracy

One run on Darwin arm64, Node 26.13.1. A measurement 0.7u(0.312,0.46) + 0.3u(0.578,0.793) on the 64-interval grid, κ = 1+xy, f = 1. Compare 32 perturbations cos(jx+3y), j = 1,…,32 after the same primal solve. Medians over five runs following one warmup. Times include sampling the directions. Work counts are the primary result.

| How to get the 32 rates | Additional linear solves | Time |
| --- | ---: | ---: |
| Push each perturbation | 32 | 201 ms |
| Pull the sensor once and pair with every perturbation | 1 | 9.89 ms |

Maximum rate discrepancy was about 2.3 × 10⁻¹⁵. Pairing is still linear in the number of sampled directions. A parameterization with many localized controls should consume the weights directly. For one perturbation and many sensors the work advantage can go the other way. The [tests](../../experiments/math/operators/elliptic.test.mjs) also query a field 10,000 times after one solve and check second-order decay of the first-order Taylor remainder.

A separate manufactured solution uses κ = 1, f = sin(πx)sin(πy). The continuum center value is 1/(2π²) and the discrete one is 1/(8n²sin²(π/(2n))). The last column below uses the variable-conductivity family exp(pxy) at p = 0.4 with the same two sensors as above and unit forcing.

| n | Interior unknowns | Center error vs discrete solution | Center error vs continuum | Sensor derivative |
| ---: | ---: | ---: | ---: | ---: |
| 8 | 49 | 6.94e−18 | 6.56e−4 | −0.01194077 |
| 16 | 225 | 5.55e−17 | 1.63e−4 | −0.01234820 |
| 32 | 961 | 2.78e−17 | 4.07e−5 | −0.01243322 |
| 64 | 3,969 | 5.55e−17 | 1.02e−5 | −0.01245787 |
| 128 | 16,129 | 2.08e−17 | 2.54e−6 | −0.01246242 |

Correct differentiation of a discrete solution and convergence to the continuum derivative require separate evidence. The study checks positive edge samples, a true relative residual and convergence status. It does not certify positivity between samples, continuum regularity or a derivative error bound. A zero iteration budget on a nonzero load reports an unresolved solve.

## A trajectory as a value with a moving endpoint

The [fifth-maximum example](../../experiments/math/operators/maximum.ts) uses the two-body Kepler problem as an analytic control. The initial relative position is (1,0) and the velocity is (0,s), with 1 < s < √2 and gravitational parameter 1. Count maxima of I = |q|²/2, excluding the initial zero of q·v. DOP853 locates the fifth falling crossing of q·v. The trajectory ends at that event. The [library event detector](ode.md#which-events-can-we-find) may miss crossings at large steps, so the tests refine the maximum step.

```ts
const { orbit } = fifthMaximum()
const L = orbit.linearize(1.1)
L.value.time       // physical time of the fifth maximum
L.value.height     // I at that maximum
L.value(0.5)       // state halfway through this orbit segment
L.push(1)(0.5)     // its variation at fixed fraction
L.pull(u => u.time + 2*u(0.3)[0])  // linear observation of a varied arc
```

The output is on a fixed domain [0,1]. At fraction r the state is y(rT(s),s), whose variation includes rT′ times the flow vector in addition to the fixed-time variation. A variation at a fixed physical time would answer a different question. The height's extra term vanishes at a maximum. At s = 1.1 the time was 40.26722906043 and its derivative was 168.2048808863. The time agreed with 9π/(2−s²)^(3/2) within 1.8 × 10⁻¹¹. One integration supplied the entire local result.

The pullback uses a stored forward variation for one scalar parameter. This is not a many-parameter trajectory adjoint. The observation callback must be linear. The [tests](../../experiments/math/operators/maximum.test.mjs) cover the closed-form answers, moving sample times, a short horizon, a circle and a nearly degenerate maximum. The next test is a three-body trajectory with changing event identities.

## Stable norm and the limits of a common interface

The [interactive study](stable-area.md) extends this comparison to cutoff 10 and reports unresolved caps when the support differences approach Float64 precision.

The [implicit series experiment](../../experiments/math/operators/implicit.ts) takes a scalar residual R(s,p), a chosen regular root s₀ and an input series p(t). At degree j, set the unknown coefficient sⱼ to zero, evaluate the residual series and divide the negative degree-j residual by Rₛ at the base point. Every degree uses the same denominator. This low-order implementation replays a whole series per order. The slope and base residual checks are heuristic. A multiple root is rejected.

The [stable-norm experiment](../../experiments/math/operators/stable.ts) uses it twice, first on the symmetric Markoff chart and then on 2 cosh(ℓ/2) − trace = 0. A fixed Farey fan uses p²−pq+q² ≤ N² and the actual marked mediant trace. Each gap gives a finite inner-area contribution and an outer support estimate. The output records unresolved caps and never claims certification. The inner-area path series and its derivatives are available separately.

| Cutoff | Inner area at hex | Outer estimate | Second a-partial of finite inner area |
| ---: | ---: | ---: | ---: |
| 1 | 0.809708485 | 0.897001065 | −0.092722018 |
| 2 | 0.884168311 | 0.892039278 | 0.002902638 |
| 3 | 0.891230664 | 0.891816506 | 0.022809993 |
| 4 | 0.891717917 | 0.891804387 | 0.025061724 |
| 6 | 0.891801882 | 0.891803177 | 0.025611262 |
| 8 | 0.891803157 | 0.891803166 | 0.025626116 |

The finite inner areas improve while the second derivative even changes sign. At cutoff 8 the Float64 values and Hessian agree with the displayed Arb fixtures in the sibling checkout's `results/hex-bracket-n8.json` and `results/hex-hessian-n8.json` within 10⁻¹³. The [regression checks](../../experiments/math/operators/stable.test.mjs) include the smaller-root case (3,6,3), a shifted chart center and mixed directions. They require no sibling runtime. The code follows its `charts.py`, `traces.py` and `supports.py` conventions. No certificate is transferred to Float64. No derivative of the limiting area has been inferred.

This is a useful place to stop generalizing. A pair of bounds with a refinement policy carries different information from a differentiable map into a two-dimensional space. Keep a point estimate, geometric containment, arithmetic certification and derivative evidence distinct. A future result type should let an author refine a value while preserving the original marking and expose exactly which finite calculation a jet describes.

## Research that influenced the experiments

| Project | Specific idea to test here |
| --- | --- |
| [Chebfun guide](https://www.chebfun.org/docs/guide/guide01.html) and [ApproxFun operators](https://juliaapproximation.github.io/ApproxFun.jl/latest/usage/operators/) | A numerical function can carry a useful representation. Explicit domain and range spaces let operators exploit it. Test by composing two solves without resampling. |
| [SciML solution objects](https://docs.sciml.ai/DiffEqDocs/dev/basics/solution/) | A numerical solution can be evaluated by calling it. Retain dense interpolation and specify the time coordinate of a returned arc. |
| [Firedrake cofunctions and Riesz maps](https://www.firedrakeproject.org/firedrake/apidoc/firedrake.cofunction.html) | Give dual values their own representation. Make conversion to a field depend on the pairing. |
| [JAX custom linear solves](https://docs.jax.dev/en/latest/_autosummary/jax.lax.custom_linear_solve.html) | Differentiate the defining equation with forward and transpose solves. Keep iterative convergence choices outside the derivative. |
| [pyadjoint reduced functionals](https://www.dolfin-adjoint.org/en/latest/documentation/pyadjoint_api.html) and [Taylor verification](https://www.dolfin-adjoint.org/en/release/documentation/verification.html) | Treat a measured response as a function of the controls. Check convergence of the Taylor remainder in addition to dual pairings. |
| [FLINT power series in ball arithmetic](https://flintlib.org/doc/algorithms/ball-arithmetic/power-series.html) | Separate arithmetic on series coefficients from the work required to bound omitted terms. Compare finite results to the sibling project's validated calculations. |

## Reproduce

From the repository root, using the existing installation and a Node version with TypeScript stripping, run

```sh
node_modules/.bin/tsc -p experiments/math/operators
node --test experiments/math/operators/*.test.mjs
node experiments/math/operators/measure.mjs
```

No additional dependencies, generated modules or browser globals are required. The study imports the existing Laplacian demo and two internal integrator helpers. Keep these adapters here until the representation and ownership decisions are ready for the kit.
