# Functions and automatic differentiation

[Studies](studies.md#differentiation) · [Mathematical language](language.md) · [Gravity experiment](../../experiments/math/autodiff/gravity.mjs)

**Implementation decision, 14 December 2026.** Develop the [native function system](../../kit/math/functions/README.md). Keep Rose and jax-js as optional comparison experiments. The [compiled results](compiled-autodiff.md) and [mesh study](mesh-autodiff.md) explain the decision.

**Working follow-up** · [Defining and evaluating mathematical functions](function-design.md) tests an explicit formula builder, a custom Kepler rule, prepared Taylor recurrences and emitted JavaScript inside DOP853. The sketches below record the earlier alternatives.

## What an author writes

Consider a saddle and a curve in its chart. Today we can write the first two lines below with the existing [maps](../../kit/math/maps.ts). The remaining lines sketch a possible interface.

```ts
const X = surface(D, (u,v) => [u,v,u*v])
const c = chartCurve(I, D, t => [t,t*t])

const patch = withPartials(X, (u,v) => ({
  u:[1,0,v], v:[0,1,u], uu:[0,0,0], uv:[0,0,1], vv:[0,0,0]
}))
const path = lift(patch, withVelocity(c, t => [1,2*t]))
const L = linearize(path, t)
if (L.ok) L.push(1)  // [1,2t,3t²]
```

This is a useful control. Most of the derivative code describes zeros. Try an opt-in second spelling that can generate the same partials.

```ts
const patch = surfaceFormula(D, ({mul}, u,v) => [u,v,mul(u,v)])
const c = chartFormula(I, D, ({mul}, t) => [t,mul(t,t)])
```

JavaScript arithmetic on numbers discards the extra information a dual number needs. Passing a dual through a numeric callback with ordinary multiplication or Math.sin cannot reliably recover the derivative. Use explicit, typed operations for the opted-in formula. Interpret it with numbers for drawing and with differentiable scalars when requested. Test whether vector operations such as dot, cross and scale make this pleasant on real examples. Keep a separate comparison with handwritten code. If formulas become illegible, try a restricted source transform on those same examples before adopting a new syntax. It would need diagnostics for captures, mutation, branches and unsupported calls.

**Keep plain functions useful.** A value-only curve can still be sampled and lifted. Its derivative may be unavailable. A fast handwritten field can supply its own differential. A black box can be probed numerically when the caller explicitly asks for an estimate. Never run an author's callback at construction just to infer its shape or discover whether it supports AD.

## What travels between components

Keep domain, chart identity, codomain and evaluation conventions from [maps](../../kit/math/maps.ts). Keep arity-specific conveniences for curves, patches and fields. An ODE right-hand side can still write into a caller-owned buffer. Adapt these to one mathematical operation at a point when differentiation is requested.

| Request | Meaning and minimum information |
| --- | --- |
| Evaluate | Return a value or write into a supplied output. No derivative storage on the ordinary drawing path. |
| Linearize at x | Return the value and available actions of the local linear map. Bind to this input, parameter snapshot and chart. |
| Push v | Compute Df(x)v for a tangent v. Compose in evaluation order. |
| Pull α | Compute α∘Df(x) for a covector at the output. Compose in reverse order. |
| Jacobian | Choose input and output bases explicitly. Columns come from pushing input basis vectors, rows from pulling output coordinate covectors. |
| Higher orders | Request a specific object such as a surface jet, a Hessian action or a series along a curve. First-order rules alone promise none of these. |

For the saddle path, push 1 through c and then X. Pull the height covector back through X to (v,u), then through c to 3t². This check works even at t = 0 where the height derivative vanishes. The full path velocity still has first component 1. A scalar field's pull of 1 is its differential. Computing a gradient also requires a metric, as in [the non-identity flat metric example](language.md#differential-and-gradient).

**Implementation trial.** For small real coordinate blocks, use Float64Array with a row-major m × n Jacobian, output index first. Allow push and pull independently. Request missing actions explicitly, with an opt-in dense conversion for small maps. Avoid allocating a dense matrix behind a large operator. A reusable linearization owns its saved data. In a hot loop try a workspace valid until the next evaluation, and test that stale use is detected. Never retain a mutable integrator stage or a renderer buffer by accident.

**Parameters.** Make active arguments explicit. Gravity with fixed masses is a state map. Varying one mass adds an input column. For a time-dependent field distinguish time, state and parameter directions. A closed-over camera or playback speed contributes no column. Changing parameters invalidates the old evaluation, while the same compiled formula can accept new parameter values.

**Failure.** Preserve [evaluation errors](../../kit/math/domain.ts) for values. Distinguish a valid value with missing rule, nonsmooth point, chart boundary, ill-conditioned solve or nonfinite derivative. Report the failing stage and method. A zero derivative is valid. At a cut, require an explicit branch or one-sided request. Executing one branch of abs at zero does not prove differentiability. AD cannot generally detect every kink, so document primitive domains and leave branch stability to the model. Numerical estimates should carry their stencil, step and error evidence.

## The central law for k-jets

**An author should be able to compose two functions and then ask for the jet, or compose their jets at matching points and get the same answer.** This is a requirement for every supported finite order k wherever the functions are sufficiently smooth. An implementation may compute just the pieces needed for a particular question.

For a map f from n coordinates to m coordinates at x, store the expansion in increments h, truncated by **total degree**. Each coefficient is an m-vector.

$$
P_f(h) = \sum_{|\alpha|\le k}\frac{\partial^\alpha f(x)}{\alpha!}h^\alpha,
\qquad \alpha! = \prod_i \alpha_i!.
$$

The constant is the value. First-order coefficients give the differential. At second order the coefficient of h₁² is half the corresponding second partial, while the coefficient of h₁h₂ is the mixed partial itself. Expose both coefficient and partial queries with distinct names. A missing monomial within a computed order has zero coefficient. A request beyond that order is unavailable.

For y = f(x), take the outer expansion at y. Substitute only the increment into it.

$$
P_{g\circ f}(h) = \big[P_g(P_f(h)-y)\big]_{\le k}.
$$

The inner increment has zero constant term, so discarding terms above degree k at each step is safe. A truncated expansion about a different point cannot generally be recentered exactly. Reevaluate there. When the orders differ, promise only the smaller order. Require the same intermediate chart or insert the chart transition as a map.

### A calculation to keep as a test

Take φ(s,t) = (s,t+s²) and X(u,v) = (u,v,uv). At (2,3) the intermediate point is (2,7). The height of X∘φ is st+s³. Its full cubic jet in increments a,b is

$$
14 + 15a + 2b + 6a^2 + ab + a^3.
$$

The height covector pulls back to (15,2). The second partial in s is 12. Along (2+r,3+r²) the second derivative of height is 16, since the path contributes another 2·2. A Hessian applied to the initial velocity alone would miss that term. In general,

$$
D^2(g\circ f)[v,w] = D^2g[Df\,v,Df\,w]+Dg\,D^2f[v,w].
$$

On manifolds the jet belongs to the map at a point. Its coefficient table depends on both charts. Transform the entire jet by composition with coordinate transitions. Individual higher partials generally do not transform as tensors. A covector at y needs only the differential to pull back. A scalar function near y pulls back by precomposition and can carry its entire jet with it.

### Three ways to request local information

| Question | Computation to try |
| --- | --- |
| What happens under every small perturbation of a two-parameter chart? | Full multivariate jet, including mixed terms. |
| What happens along one prescribed curve? | Feed its truncated series through the map. One series cannot determine every mixed partial in several variables. |
| What is a particular higher derivative applied to vectors? | Seed independent directions and extract the mixed coefficient of their parameters. For repeated v use the straight line x + tv and multiply the degree-k coefficient by k!. |

A full jet takes m times binomial(n+k,k) scalar slots in dense storage. At order four, a 12-state to 12-state flow has 21,840 slots, compared with 60 along one trajectory of initial conditions. Keep value, push, pull and directional series independently accessible. Test agreement with full jets on small problems. For a map with only a handwritten first-order rule, require further evidence before promising higher derivatives.

The [reference implementation](../../experiments/math/autodiff/jets.mjs) uses sparse polynomials with addition, multiplication, constants and exp. It supports variable finite order in Euclidean coordinates. Its push and pull read the degree-one coefficients. This lets us check other engines independently of how they compute those actions. The [tests](../../experiments/math/autodiff/jets.test.mjs) compare direct evaluation with substitution, check associativity on a chart, surface and measurement, and exercise exp(xy) through degree twelve. Run them with

```sh
node --test experiments/math/autodiff/jets.test.mjs
```

This is a numerical reference for small examples. It uses mutable coefficient maps, exact center comparison and floating-point arithmetic. It has no chart identity checks, error bounds or general smoothness detection. A finite jet is local derivative data. It cannot by itself establish convergence of an infinite Taylor series or give a reliable drawing radius.

## Build or import

| Source | What to take from it | Decision for this study |
| --- | --- | --- |
| [JAX cookbook](https://docs.jax.dev/en/latest/301/cookbook.html) and [Julia ChainRules](https://juliadiff.org/ChainRulesCore.jl/stable/) | Separate directional actions from dense matrices and let applications supply rules. | Borrow the mathematics. Make the solver consume the same action regardless of its origin. |
| [ForwardDiff](https://juliadiff.org/ForwardDiff.jl/stable/user/limitations/) | Generic arithmetic and generic intermediate storage matter throughout a computation. | Build a small reference dual evaluator. Start with one direction. Test packed seeds only when repeated evaluations cost enough to matter. |
| [Rose](https://github.com/rose-lang/rose) and [its design paper](https://arxiv.org/abs/2402.17743) | Typed functions, custom rules for opaque calls, transposition and WebAssembly compilation. | The [compiled comparison](compiled-autodiff.md) favors generated JS for frequent small calls. See [grouped mesh iterations](mesh-autodiff.md) for the case where Rose had a small lead. |
| [jax-js feature matrix](https://github.com/ekzhang/jax-js/blob/main/FEATURES.md) | Array transformations, JVP, VJP and batching. Its matrix lists float64 on CPU and Wasm, no WebGPU float64, no native complex arrays or custom JVP/VJP. | Try batches of independent rays or trajectories. Keep array ownership inside the adapter. Recheck features against the tested release before adoption. |
| [tadiff](https://github.com/RobinKa/tadiff) | Scalar reverse-mode expressions with symbolic output. | Revisit for displaying derivatives. Its documented scalar scope leaves the vector and solver interfaces to us. |
| [CasADi](https://web.casadi.org/docs/) | Directional products, structural sparsity and compressed Jacobian assembly. | Use as a model when a sparse study needs assembly. Start with local block derivatives and matrix-free actions. |

Avoid building a tape, compiler, symbolic simplifier or tensor runtime until a measured gap justifies it. If a wide scalar objective needs reverse mode, compare an imported implementation with a handwritten pull first. For a two-input surface, two pushes give every first partial. For a scalar loss of a thousand parameters, one reverse sweep can be worth the storage. Measure both setup and use.

## First evidence from gravity

The [executable probe](../../experiments/math/autodiff/gravity.mjs) factors out the acceleration of one body due to another from [planarThreeBody](../../kit/subjects/three-body/planar.ts). It uses displacement d in the plane and source mass m. For r = ‖d‖ > 0,

$$
f(d,m)=m d/r^3,\qquad Df(d,m)[v,\mu]
= m(v/r^3-3d(d\cdot v)/r^5)+\mu d/r^3.
$$

The mass column makes the matrix 2 × 3. Checking only the symmetric spatial block could hide a transpose mistake. Four inputs include an axis and a close pair. Node 26.13.1 produced the following results with component tolerance 10⁻¹² max(1, |reference|).

| Implementation | Value | Push | Pull |
| --- | --- | --- | --- |
| Local dual pairs, four operations | pass | pass | unimplemented |
| Rose 0.4.10 compiled | pass | pass | pass |
| @jax-js/jax 0.1.30 Wasm float64 | pass | pass | pass |

The same formula ran with all three. The explicit reuse operation in the formula is a cost of jax-js ownership. Try hiding it in a backend before asking people to write formulas this way. These are correctness checks on a small smooth kernel. They tell us nothing yet about browser speed, long integrations, collisions or the accuracy of the whole three-body model.

Run from the repository root. Only the optional comparison installs packages, in a fresh temporary directory.

```sh
node experiments/math/autodiff/gravity.mjs
trial=$(mktemp -d)
cp experiments/math/autodiff/gravity.mjs "$trial/"
(
  cd "$trial" || exit 1
  npm install --ignore-scripts --no-audit --no-fund rose@0.4.10 @jax-js/jax@0.1.30
  node gravity.mjs --external
)
```

## Study sequence and decision points

### 1. Compare authoring and solver inputs

Begin with the saddle above and a scalar curve such as sin(t²). Add a nonlinear reparameterization of the saddle. Verify the second derivative includes the first derivative of the outer map applied to the acceleration of the inner curve. Feed the resulting [SurfaceJet](../../kit/math/surface-geometry.ts) to the existing geometry code. Check mixed partials, orientation reversal, a rank-deficient chart and an ordinary point with zero curvature. Show the chart tangent, lifted tangent and pulled height differential together.

With the dense solver studies in [the backlog](studies.md), swap only the derivative provider for the square caustic receiver, tall inconsistent distance residual and wide level-set constraint. Compare accepted steps, residuals, rank decisions and minimum-norm choices. The choice of least squares, damping or regularization belongs to the solver. Use a nonsymmetric example for the pairing identity α(Jv) = (Jᵀα)(v).

**Decision** — keep the smallest interface that lets these consumers mix hand and generated derivatives without changing the geometric or solver code. Record the formulas side by side, including type errors for accidental scalar coercion.

### 2. Separate a program's derivative from a model's derivative

- **Planetary motion.** Assemble the pair blocks for all three bodies. Check that common translation gives zero acceleration variation, and compare one mass column to fresh solves. First differentiate a fixed-step Verlet update against [the atlas sensitivities](../../demos/atlas/models.ts). Then compare the refined discrete flow with the continuous variation δy′ = f_y δy + f_p δp. Record physical time and step count separately. Treat a regularization switch as a separate experiment.
- **First return.** In [shooting](../../demos/periodic-orbits/model.ts), include the initial energy lift. For event g(t,y,p)=0 and fixed-time variation S, compute δT = −(g_y S + g_p δp)/(g_t + g_y f), then S + f δT. Here x = 0 gives δT = −δx/v_x. Compare all three columns with [fresh return solves](../../test/kit/continuation.test.mjs). Track crossing identity. Flag near grazing and loss of a return. Do not silently differentiate step acceptance or bisection counts.
- **Implicit roots.** At a regular converged root F(z,p)=0 solve F_z δz = −F_p δp. For an output covector α solve F_zᵀ λ = α and return −F_pᵀ λ. Reuse the factorization. Check residual and conditioning first. At a fold try the augmented continuation equations and label the new parameter. [JAX custom_root](https://docs.jax.dev/en/latest/_autosummary/jax.lax.custom_root.html) illustrates this separation.

**Decision** — establish which operations deserve custom rules. Keep the long trajectory outside a reverse tape until a concrete objective warrants an adjoint or checkpointing study.

### 3. Find the limits of first-order real arithmetic

- **Stationary points.** Compare Hessian actions on [singular surfaces](../../test/kit/singular-surfaces.test.mjs) with analytic quadratic forms. A vanishing Hessian can require the next homogeneous term for the tangent cone. Away from critical points a coordinate Hessian needs a connection correction for intrinsic use.
- **Series.** Store ordinary coefficients aₖ = f⁽ᵏ⁾(0)/k! along a parameter. Test exp(t), repeated products and a shifted base point. Compare with [JAX jet's two conventions](https://docs.jax.dev/en/latest/jax.experimental.jet.html). For the [nested cusps](equations.md#cases-for-the-future-autodiff-study) choose the branch and uniformizing parameter first, then check composition through degree twelve. Ordinary AD at a singular point cannot choose a Puiseux branch or certify multiplicity. Keep exact polynomial operations available separately.
- **Complex maps.** Represent each complex coordinate by two reals initially. In [projective homotopy](../../test/kit/homotopy.test.mjs) hold a valid patch fixed, including at W = 0, and differentiate the real continuation parameter separately. For holomorphic maps check J(iv) = iJ(v) and compare overlapping patches via the transition differential. Test conjugation as a negative control. Use the real pairing Re(a* b) for pulls, which gives the Hermitian adjoint for complex-linear maps.

**Decision** — compare specialized second-order jets with nested AD. If nesting is supported, test independent perturbations so an inner derivative cannot consume an outer seed. Keep series, exact coefficients and complex structure explicit where they change the mathematics.

### 4. Decide what to ship

Use the same input fixtures for every implementation. Sweep centered differences over scaled steps from 10⁻² to 10⁻¹⁰, recording truncation and roundoff, with solver tolerances tighter than the measured change. Use independent analytic checks as well. Include nonfinite inputs, a collision, domain edges, an unavailable derivative, a disconnected constant result and repeated calls after parameter edits. Check values alone against the original demos.

Measure cold import and compile time, incremental bundle size, steady evaluations per second, temporary allocations and peak memory. Separate one interactive probe, a full surface grid, repeated ODE stages and a wide scalar objective. Include browser and worker runs, device and precision, and transfer/readback time. Compare TSL values and directional derivatives on identical samples against the CPU reference with precision-specific tolerances. Keep Three.js out of the mathematical implementation.

Promote an adapter only if it passes the relevant independent checks, improves the actual authoring or runtime cost on a named workload, and leaves value-only users free of its startup and dependencies. Record a failure case and the fallback. Until then keep the experiments local and the [study checklist](studies.md#differentiation) open.
