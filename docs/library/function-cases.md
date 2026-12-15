# What should count as a function?

[Native maps](../../kit/math/functions/README.md) · [Function design](function-design.md) · [Studies](studies.md#differentiation)

These are authoring tests for the general map interface. Some have working calculations in the repository. The interfaces for bounds, solver results and function-valued outputs are open. The most useful test is to take the same mathematical question through several representations and see what changes.

[Working follow-up](operators.md) · Callable fields, a moving fifth maximum, implicit series and finite stable-norm estimates now have runnable experiments.

## Start with two controls

1. Lift c(t) = (t,t²) to X(u,v) = (u,v,uv). The height is t³. Compare direct differentiation, composing the two differentials, pulling back the height covector and composing jets at t = 2. The cubic expansion is exact. At t = 0 the height is stationary but the spatial curve is regular. [Public tests](../../test/kit/functions.test.mjs)
2. Take f(x,y) = exp(xy). At the origin the only nonzero coefficients have equal powers, with coefficient 1/k! on xᵏyᵏ. The corresponding mixed partial is k!. Move the center off the origin and compare a path series with the full expansion. [Reference checks](../../experiments/math/autodiff/formula.test.mjs)

## One stable-norm example spans several kinds of function

Fix the marking of a hyperbolic once-punctured torus. Vary the **structure** p. Distinguish the convex body B(p), the norm of a homology vector, a support value in a given direction and the area V(p). Differentiating in a direction on the boundary and varying the structure are different questions.

**An implicit chart.** In the sibling checkout see `stable-norm/src/stable_norm/charts.py`. Write ρ = a²+b² and solve

$$
F(s,a,b)=s(3+s)^2-(5+s)\rho/2+b(3a^2-b^2)/(3\sqrt{6})=0
$$

on the branch through s = 0 at (a,b) = (0,0). The three traces are 3+s plus the components of a(1,−1,0)/√2 + b(1,1,−2)/√6. The [local chart in this repo](../../demos/_shared/markoffChart.ts) uses height h = √3(3+s). Here Fₛ = 9 at the center. An analytic check on the solver's jet is s = 5ρ/18 + O(‖(a,b)‖³), so ds = 0 and the Hessian is (5/9)I there. This is the chart Hessian, distinct from the area Hessian.

**A finite calculation.** Choose a fixed cyclic set of primitive signed slopes. Evaluate the trace recurrence once per required slope, then ℓᵥ = 2 acosh(tᵥ/2). Consecutive slopes contribute det(u,v)/(2ℓᵤℓᵥ) to the inner polygon area. Expose the vertices and contributions as well as the sum. Reuse this computation for the outer supports. Compare the same slope lists explicitly. The [demo](../../demos/_shared/stableNormUpper.ts) and the sibling checkout use different cutoff forms.

**A branch regression.** For the re-marked hex torus (3,6,3), the slopes (1,0) and (1,1) both have trace 3. The two possible opposite traces are 3 and 6. The marked mediant (2,1) has trace 3·3 − 6 = 3. The older demo's larger-root shortcut produces 6. Keep the actual marked trace, following `stable-norm/tests/test_geometry.py::test_wrong_root_regression_and_actual_supports` and `src/stable_norm/supports.py`. A small residual in the cubic cannot distinguish the roots.

**An enclosure.** For valid finite constructions, retain the geometric inclusion P⁻ₙ ⊆ B ⊆ P⁺ₙ. This gives Lₙ ≤ V ≤ Uₙ. Along a fixed ray the inner polygon gives a lower radial bound but an **upper** bound on the norm of the unit direction, since the norm is the reciprocal radius. A floating-point rendering is not a validated enclosure. Keep the marking, slope set, precision and evidence for each claim. Compare the [inner](../../demos/stable-norm-inner/main.ts) and [outer](../../demos/stable-norm-outer/main.ts) pictures with the sibling's Arb calculations.

**A limit.** Make V the mathematical target. Treat N as part of a finite approximant or as a refinement choice. A request for a tolerance can share the existing trace table and refine gaps. It may return a useful bracket before meeting its tolerance. Do not differentiate the cutoff decision or infer a derivative bracket from a value bracket. For example, 0 ≤ ε(1+sin(x/ε²))/2 ≤ ε while its derivative at zero is 1/(2ε). For the stronger local result see `stable-norm/docs/local-tail.md` and `src/stable_norm/taylor_bounds.py`, where analytic remainder estimates do additional work.

## One implicit rule, three very different solvers

For a selected solution y(p) of R(y,p) = 0, at a regular point let A = Rᵧ and B = Rₚ. Implement the two actions using solves.

$$
A\,δy=-B\,δp,\qquad A^Tλ=α,\qquad (Dy)^*α=-B^Tλ.
$$

These are coordinate covectors. An adjoint between spaces with chosen inner products needs their pairings. Keep the branch, the residual and conditioning evidence with the solution. Reuse an existing factorization or preconditioner where possible. For higher jets, each new unknown coefficient enters linearly through A, with a right-hand side assembled from lower orders. Test this first on the scalar chart above.

### A root of a nonlinear system

Compare the [Kepler example](../../experiments/math/autodiff/examples.ts) to the Markoff chart and to y² = p. On p > 0 the latter has two branches. At p = 0 the curve is regular but projection onto p fails as a smooth coordinate. A continuation parameter can remain usable. A warm start is solver state. A seed or path that specifies the desired mathematical branch belongs to the definition. Check that sampling the same points in a different order preserves the intended branch.

### A fifth maximum

Take the center-of-mass moment of inertia I and an autonomous vector field V. Let g = dI(V). Count isolated positive-to-negative crossings strictly after the start. On a branch with a stable sequence of crossings the fifth time T solves g(φₜ(x)) = 0. Write y = φ_T(x) and w = Dₓφₜ(x)v evaluated at fixed t = T. Then

$$
δT=-dg_y(w)/dg_y(V(y)),\qquad δy=w+V(y)δT.
$$

A valuable control is the peak **height**. Its derivative is dI_y(w) because the time correction is multiplied by g(y) = 0. The endpoint generally needs the correction. Check dg_y(δy) = 0 and compare all three quantities with fresh solves. Request time, state, height and optional trajectory from one integration. In a regularized chart compare physical times.

Use the [existing shooting calculation](../../demos/periodic-orbits/model.ts) as a reference. Test a changed count, near-degenerate maximum, and missed pair of crossings. Tighten the [event search](ode.md#which-events-can-we-find) separately from local integration tolerances. A finite horizon with four detected maxima leaves the unrestricted question unresolved. The event equation alone cannot specify “fifth”.

### A numerically solved elliptic PDE

On a fixed square take −div(κ∇u) = f with zero Dirichlet data and uniformly positive κ. Start with κ = 1 and the [existing discrete Poisson operator](../../demos/laplacian/grid.ts). Then vary conductivity on fixed cells. Three distinct maps are useful.

| Map | Question |
| --- | --- |
| (κ,f) ↦ u | Which field solves this problem? |
| x ↦ u(x) for a fixed solution | How does the field vary spatially? |
| κ ↦ cᵀuₕ for a fixed load | Which changes to conductivity affect a weighted measurement? |

For A(p)u = b(p), the push solves Aδu = δb − (δA)u. For a fixed sensor c, solve Aᵀλ = c once. Then δ(cᵀu) = λᵀ(δb − (δA)u). Assemble contributions to many conductivity components locally, like the [mesh energy pullback](mesh-autodiff.md). Use a weighted patch average first. It avoids an unstated assumption that evaluation at a point is well-defined on a weak solution space.

For constant conductivity and sampled forcing the [grid](../../demos/laplacian/grid.ts) uses b = h²f. A source perturbation therefore has pullback h²λ in the raw coordinates. Check the forward/reverse pairing, compare the [sine inverse](../../demos/laplacian/sine.ts) with [iterative solves](../../demos/laplacian/solve.ts), and verify uniform κ scaling gives u(κ) = u(1)/κ. Refine grid spacing separately from the solve tolerance. Keep interpolation error, discrete residual and continuum error distinct. Sampling 10,000 locations on one solution should require one PDE solve.

## Other cases worth keeping

| Function | Why the result type matters |
| --- | --- |
| [Mass distribution to drum modes](spectrum.md) | A repeated eigenvalue can define an isolated invariant subspace while a particular ordered eigenvector is ambiguous. Compare projectors. |
| [Source to geodesic distance](ddg.md) | At the cut locus a distance can be single-valued with multiple minimizing paths. Compare the minimum value, its one-sided slopes and the set of minimizers. |
| [Periodic orbit from energy](equations.md) | Combine a return event with a fixed-point solve. Choose a section or phase, continue a family and track the multiplier that makes the solve singular. |
| [Boundary data to harmonic measure](../../test/kit/walk-on-spheres.ts) | The target can be deterministic while the evaluator is random. Record sampling uncertainty, seed and stopping bias separately. |
| Parameter to a constrained minimum | An active constraint can change. Compare the optimal value, the optimizing point and the active set, each of which can have different regularity. |
| Loop to a continued root of z² = p | One circuit about zero exchanges roots. A start sheet and path can be indispensable inputs even when every local solve is regular. |

## What to ask before extending the API

For each example, write down the mathematical input and output, what selects a branch, which approximation is being differentiated, what evidence comes back and which work is reusable. Give the author a way to compose the mathematical outputs without turning tolerances, iteration counters or proof status into differentiable coordinates. Keep the current finite-dimensional API small until a field, a bracket and an event calculation have each tested that boundary.
