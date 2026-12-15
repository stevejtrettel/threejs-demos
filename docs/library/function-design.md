# Defining and evaluating mathematical functions

[Autodiff research and conventions](autodiff.md) · [Working TypeScript examples](../../experiments/math/autodiff/examples.ts) · [Measurements](#measurements) · [Open decisions](#remaining-decisions)

**Design study · 14 December 2026.** Define the map once. Decide what to compute when a consumer asks a question. Decide how to run it when preparing a particular workload. A drawing, a curvature measurement and a continuation solver should be able to share the same definition without paying for each other's data.

The [native implementation](../../kit/math/functions/README.md) is available from `kit/math/functions`. [Experiments and independent checks](../../experiments/math/autodiff) use the same public module. See the [backend decision](compiled-autodiff.md) for the comparison with Rose.

The [function casebook](function-cases.md) follows an analytic formula, an implicit chart, stable-norm bounds, the fifth maximum of an orbit and a field obtained by an elliptic solve.

[Complex monodromy](complex-monodromy.md) separates a family of equations from a local solution, its continuation and the permutation induced by a loop. These operations are available from [kit/math/continuation](../../kit/math/continuation/README.md).

The [authoring guide](authoring-functions.md) exercises the common value, linearization and Taylor API across analytic formulas, numerical solves, branches and large indexed energies.

## A first piece

Take the path (t,t²) in a chart and lift it to the saddle z = uv.

```ts
const time = space('time', 1)
const chart = space('surface coordinates', 2)
const xyz = space('ambient position', 3)

const c = formula(time, chart, t => [t, t.square()])
const X = formula(chart, xyz, (u,v) => [u, v, u.mul(v)])
const Y = compose(X, c)

evaluate(Y, [2])                      // [2, 4, 8]
evaluate(partial(Y, 0), [2])          // [1, 4, 12]
evaluate(partial(partial(Y,0),0), [2]) // [0, 2, 12]
```

A partial is another map on the same coordinate domain. It can be drawn, composed, or differentiated again. In a general manifold this spelling produces coordinate components in the chosen trivialization. Differentiating a vector field intrinsically requires additional geometry.

The point (2,4) on the chart determines a linear map. Push the path velocity through it, then independently pull the height covector back.

```ts
const at = prepareLinearization(X)
const L = at(new Float64Array([2,4]))
const velocity = new Float64Array(3)
const height = new Float64Array(2)
L.push(new Float64Array([1,4]), velocity)       // [1,4,12]
L.pull(new Float64Array([0,0,1]), height)       // [4,2]
```

Both calculations give a height rate of 12. The second pairs (4,2) with (1,4). No metric was used. Raising the covector to a gradient would be a separate operation.

When acceleration and higher derivatives matter, prepare a jet.

```ts
const cubic = taylor(Y, 3)
const j = cubic.at([2])
j.coefficient(2)  // [0,1,6]
j.partial(2)      // [0,2,12]
j.partial(3)      // [0,0,6]

const surface = taylor(X, 2).at([2,4])
surface.partial(1,1)  // [0,0,1]
```

The [geometry adapter](../../experiments/math/autodiff/examples.ts) passes the five first and second partials directly to the existing [surfaceGeometry](../../kit/math/surface-geometry.ts). The tests recover the known Gaussian curvatures of both a saddle and a torus. A drawing of X alone can skip that calculation entirely.

## What a function is

Mathematically a map has a source, a target and a rule. A partial map also needs a domain of validity. Numerically the caller needs to know which operations are available, who owns the outputs and when a result is valid.

Keep three separate objects.

| Object | Lifetime | Contents |
| --- | --- | --- |
| Definition | Shared for the life of a piece | Source, target, fixed parameters, value rule and any derivative rules or formula |
| Prepared operation | Reused for many points, one per concurrent evaluator | Chosen request, executable arithmetic, scratch layout and buffers |
| Local result | One point and one parameter snapshot | An owned value, applicable differential or Taylor coefficients |

**Spaces have identity.** A velocity plane and a parameter rectangle may both have two components. Composition requires a shared intermediate space or an explicit conversion. The experiment checks this at composition by object identity. Its spaces only record a label and dimension. In the kit, bind them to existing [charts](../../kit/math/domain.ts), [coordinate views](../../kit/math/values.ts) and membership rules. A change of units or coordinates is a map with its own differential. Retain the source point at self-intersections.

**Distinguish points, tangents and covectors.** In coordinates they can all occupy the same number of doubles. They obey different transformation laws. A future owned result should bind its base point and chart and expose distinct TypeScript types. Inside a validated numerical loop, erase those wrappers and pass buffers. Today a wrong-sized seed fails and a same-sized seed in the wrong basis can slip through.

### Three ways to define the rule

1. **Ordinary callback.** Keep JavaScript arithmetic for value-only work. For example an existing ODE field can supply a `run(x,out)` method. A missing derivative is an unavailable capability. An optional finite-difference estimate belongs to an explicit request.
2. **Formula.** Use a pure builder with typed scalar expressions for fixed arithmetic. Its callback runs once with symbols. It constructs the computation directly, without sampling an example point. Use local variables, helper functions and loops over fixed topology. The full [three-body field](../../experiments/math/autodiff/examples.ts) uses the three unordered pairs. The builder expands that loop once.
3. **Custom mathematical operation.** Keep an ordinary implementation and supply a local rule. This is the right place to differentiate a converged root, a boundary crossing or an implicit step. Specify whether the rule describes an exact mathematical solution, the result of a discretization or the iterations of an algorithm.

A formula is the one opt-in case where running a builder at construction is part of the contract. Never inspect a numeric callback by running it on synthetic inputs. Ordinary arithmetic on an expression is a type error and numeric coercion throws. JavaScript truthiness and identity comparisons can still choose a branch at build time. Keep data-dependent branches, adaptive iteration and mutable simulation state out of the builder. Use a numerical map until a branch operation with documented behavior is available.

**Captures and parameters.** A number captured in a formula is a construction-time constant. The three masses in the field example are fixed. In the [gravity pair](../../experiments/math/autodiff/examples.ts) the mass is an input. To animate a parameter, make it an input and update its buffer. To differentiate only the state, give the parameter a zero tangent. To differentiate with respect to mass, seed that column. A future partial-application operation should freeze the selected inputs at a documented snapshot. Avoid caching by floating-point coordinates or mutable object identity.

### Combining rules

The public `compose(g,f)` fuses [two formulas](../../kit/math/functions/formula.ts) and preserves [custom operations](../../kit/math/functions/maps.ts) as numerical boundaries. The common contract should allow a value-only map, a push alone, a pull alone, or both. The current numerical adapter implements value-only and paired actions.

| Requested operation for g ∘ f | Necessary data and order |
| --- | --- |
| Value | Evaluate y = f(x), then g(y). |
| Push | Apply Df at x and Dg at y to the resulting tangent. |
| Pull | Pull back through g at y and then f at x. |
| k-jet | Substitute the inner increment into the outer expansion, to the common available order. |
| Series along a path | Pass the series through f and the resulting series through g. |

For a stack (f,g) sharing the input, concatenate pushes and sum the two pulls. For a product of independent maps use disjoint inputs and block-diagonal actions. For scalar functions, pullback of the entire function is precomposition. Pullback of its differential uses only first-order actions. These laws are also a specification for testing future combinators.

**A real boundary.** The [Kepler example](../../experiments/math/autodiff/examples.ts) takes (M,e), solves E − e sin E = M by safeguarded Newton iteration and returns (E,e). The custom push uses

$$
\delta E = \frac{\delta M+\sin E\,\delta e}{1-e\cos E}.
$$

The pull transposes these two rows. The numerical composite then uses a formula for the orbital position (cos E − e, √(1−e²) sin E). The test compares the combined push to fresh solves and checks the pairing with the pull. The solver has no higher-order rule yet. Requesting the orbit's full jet should report that fact. A promising extension solves for each successive series coefficient using the same scalar denominator, or the same factored Jacobian for a system.

## Choosing the calculation

| Consumer | Prepare | Key economy |
| --- | --- | --- |
| Grid or curve drawing | `prepare(f)` | Only primal arithmetic. Reuse input and output buffers. |
| One evolving variation | `action(f,'push',true)` | Fused value and Jv on the combined state (x,v). |
| One sensitivity to a measurement | `action(f,'pull')` | Reverse accumulation with seed α, without constructing J. |
| Many seeds at one fixed point | `prepareLinearization(f)` | Save local weights once. Benchmark against a small dense matrix and generated actions. |
| Dense Newton step | `jacobian(f)` | Push columns for few inputs or pull rows for few outputs. Row-major output either way. |
| Hessian-vector product of a scalar F | `action(differential(F),'push')` | Differentiate the pull of 1. Avoid a dense Hessian. |
| Full local expansion | `taylor(f,k)` | Reuse the coefficient layout and convolution schedule across points. |
| Expansion along one curve | `taylor(f,k,'path')` | Only k+1 coefficients per scalar, regardless of ambient dimension. |

The two action builders take a flat point followed by a seed. With the value flag set, the output is the value followed by the action. For example, the existing [DOP853](../../kit/math/integrate/dop853.ts) stepper accepts the augmented three-body state directly. The extra twelve components solve the continuous variational equation. This test never differentiates the adaptive step controller.

### Inside a prepared operation

[Formula construction](../../kit/math/functions/formula.ts) gives each scalar operation a slot. Equal operations on identical operands share a slot. Drop unused builder temporaries, retain the value domain of composed maps, and avoid general algebraic rewrites such as cancelling x/x. A singularity can disappear under a seemingly harmless rewrite.

For each edge from a to b, the local rule gives the weight ∂b/∂a. Forward propagation adds the input tangent times that weight into b. Reverse propagation adds the output covector times the same weight into a. Shared intermediates and repeated outputs require addition, including duplicate edges for x². The action transforms construct new graphs, so higher derivatives can use the same operations. A structural zero may be omitted. A derivative that happens to vanish at this point carries no such promise.

[Execution](../../kit/math/functions/execute.ts) provides a checked interpreter with a reusable Float64Array and an emitter for standalone JavaScript modules. For fixed hot kernels, write the emitted module at build time and import it normally. The benchmark imports generated code from memory in Node. The experiment has no Vite integration and does not require runtime code evaluation in a deployed app. Use only trusted graphs for emission. For a long simulation, compile the local field, keeping the integrator loop outside the graph.

For a graph with P scalar nodes and E operand edges, one value or one derivative action takes order P + E work. A saved linearization stores edge weights and needs one temporary per node. The current interpreter loops over the edges even when some seeds vanish. It offers two advantages over retracing a formula, predictable memory and reuse across directions. A small emitted kernel can be faster even when it recomputes the weights.

[Series evaluation](../../kit/math/functions/taylor.ts) stores coefficients by output component, then total degree and decreasing first exponent. Use `slot(...powers)` for lookup. The full coefficient count per scalar is C(n+k,k). The convolution schedule has C(2n+k,k) pairs before removing trivial terms. Multiplication convolves coefficients. Division solves q·b = a degree by degree, and square root solves q² = a. For exp, sin and cos apply the Euler derivative, which multiplies each homogeneous component by its degree. This avoids repeated graph differentiation at large k. See the [coefficient conventions](autodiff.md#the-central-law-for-k-jets).

Path input is packed by component, each block holding the point, velocity, acceleration divided by 2, and so on. For a straight line the higher input coefficients vanish. To extract a mixed multilinear action on a few directions, use `makeJet` to seed just those formal variables and `pushJet` to propagate them. This avoids expanding every ambient coordinate.

**Ownership.** The convenient `evaluate` and `at` paths allocate owned results. A prepared `run(x,out)` uses caller buffers and private scratch. Do not share one scratch area across overlapping calls. Each saved linearization owns its own data and survives later evaluations. Use separate input and output buffers across custom rules. A production adapter should translate mathematical failures to the kit's evaluation diagnostics and preserve programmer errors such as wrong dimensions.

## Measurements

One local run of [bench.mjs](../../experiments/math/autodiff/bench.mjs) on Darwin arm64, Node 26.13.1. Medians of seven timed loops after two warmups. Each loop varies the first input and consumes output values. Interpreted and emitted columns use the same graph with finite checks. The handwritten field uses the original pair loop, while the formula expands fixed pairs and embeds masses. Handwritten timings measure different implementations, so the comparison does not isolate the cost of AD.

| Request | Handwritten | Interpreted | Emitted JS |
| --- | ---: | ---: | ---: |
| Three-body field, 12 → 12 | 59 ns | 458 ns | 17 ns |
| One push, varying point | — | 1,043 ns | 35 ns |
| One pull, varying point | — | 1,036 ns | 34 ns |
| Full 12 × 12 field Jacobian | — | 2,312 ns | 71 ns |
| Torus value and all quadratic coefficients | 14 ns | 257 ns | 18 ns |
| Integrate three-body state to t = 1 | 16.8 µs | 78.9 µs | 10.0 µs |
| Integrate state plus one variation | — | 181.5 µs | 16.8 µs |

The integration used masses (3,4,5), positions (1,3), (−2,−1), (1,−1), zero initial velocities and absolute and relative tolerances of 10⁻¹². The [tests](../../experiments/math/autodiff/formula.test.mjs) compare the emitted augmented solve to the original field and centered differences of fresh solves. This short interval avoids the hard close encounters. It establishes neither long-time accuracy nor performance under regularization.

**Startup matters.** The field emitted about 7 KB of uncompressed source. Emission, Node module import and first evaluation cost 0.68 ms after 0.09 ms for building and preparing the graph. The Jacobian emitted about 30 KB. For a single hover query use an already prepared evaluator. For thousands of samples per frame, an ahead-of-time module is worth testing. On this run a fixed-point interpreted push cost 312 ns versus 1,692 ns to construct a new snapshot and push. Even the reused snapshot lost to the emitted action on this small field.

**Choose the question before optimizing the engine.** Fourth-order expansions of the three-body field gave the following results. Scratch counts are coefficient buffers only, excluding schedules, inputs, outputs and JS object overhead.

| Request | Scalars returned | Scratch bytes | Setup | Evaluation |
| --- | ---: | ---: | ---: | ---: |
| All mixed terms in 12 inputs | 21,840 | 1,033,760 | 7.08 ms | 1.75 ms |
| Along a single input line | 60 | 2,840 | 0.10 ms | 2.07 µs |

They answer different questions. The curve expansion cannot recover arbitrary mixed terms. On the smaller torus the general recurrence took 313 ns against 18 ns for the emitted quadratic expansion. For exp(xy) through degree twelve the prepared recurrence took 7.9 µs against 213 µs for the simple sparse reference with setup. The reference is a correctness oracle. No comparison here establishes a universal winner for sparse or dense arithmetic.

### Reproduce from the repository root

```sh
node_modules/.bin/tsc -p experiments/math/autodiff
node --test experiments/math/autodiff/*.test.mjs
node experiments/math/autodiff/gravity.mjs
node experiments/math/autodiff/bench.mjs
```

See the [compiled Rose comparison](compiled-autodiff.md) for WebAssembly timings and the [Rose and jax-js comparison](autodiff.md#first-evidence-from-gravity) for correctness checks. These timings compare local implementations only. Browser engines, workers, bundle compression, mobile devices, GPU transfer and memory pressure remain unmeasured.

## Remaining decisions

1. **Stabilize the mathematical laws first.** Keep the existing numerical callback and buffer conventions. Give maps explicit spaces and composable local actions. Keep the scalar-field differential distinct from the metric gradient. Make a series query separate from a full jet.
2. **Refine the builder.** Method syntax works for the saddle, torus and pairwise force. The expression for a whole force field still has more indexing and boilerplate than the handwritten version. Compare vector helpers and ordinary source transformed at build time on the same examples. The [Rose comparison](compiled-autodiff.md) favors local JS for frequent small calls. Use the native compiler for fixed local kernels and keep larger nonlocal objectives in the test plan.
3. **Preserve locality and test singular cases.** The [mesh energy comparison](mesh-autodiff.md) assembles local pullbacks through 122,886 variables. Avoid expanding the entire mesh into one graph. In the projective and cusp examples, test chart changes, broken branches and series at a singular point. A smooth real formula cannot alone choose the correct branch.
4. **Make costs inspectable.** Before allocating a plan, report coefficient count, estimated workspace and generated code size. Current experimental guards cap graph nodes, convolution pairs and buffer length. They are implementation limits. A caller should be able to request a smaller action explicitly when a full expansion is too expensive.

The current primitive set is finite real arithmetic with addition, subtraction, multiplication, division, square root, sine, cosine, logarithm and exponential. There is no general branch analysis, complex calculus, arbitrary precision, certified error control or automatic high-order rule for opaque code. Derivatives can overflow at intermediate steps even when the mathematical answer is finite. Near a singularity, checking a finite output is insufficient. The next tests should include conditioning, branch identity, coordinate scaling and independent analytic references.
