# A mathematical sketchbook · Recommended architecture and build order

**[Current project checkpoint](review/current.md)** · Increment 8 results, rendering direction and open decisions.

**Original recommendation · 17 December 2026** · [Architecture checkpoint after increment 7](review/after-seven.md)

[Authoring](#authoring) · [Mathematical contracts](#contracts) · [Execution and drawing](#execution) · [Build order](#build) · [Evidence](review/findings.md) · [Available API](../../kit/README.md)

**Build a library of ordinary mathematical objects with explicit numerical operations.** A geodesic calculation produces a path, an elliptic solve produces a discrete field, and a finite stable norm calculation produces a marked polygon with estimates. Give each answer the operations that make mathematical sense for it. Share a few precise contracts for composition, local linear actions, numerical evidence and observations. Keep a complete sketch intelligible as a TypeScript program executed from top to bottom.

**Where we are.** The [review](review/README.md) mapped the existing kit and established examples capable of falsifying a design. Three [independent reviews](review/findings.md) challenged its assumptions. The comparison of alternative architectures in that review left the authoring model underdetermined. This document chooses one, resolves the default behavior and gives the order in which I would build it. Use it for proposed work wherever earlier sequences differ.

* **Agreed with the author.** Compute explicitly. Humans and agents create and share the relevant mathematical context and computed answers. The library documents this obligation. See [Decision 1](review/README.md#explicit-computation).
* **In use now.** The [package](../../kit/package.json) exposes mathematics, functions, continuation and Three.js drawings. The working tree includes newer numerical code than the base commit. [Consumer tests](../../test/kit/types/) show what can be imported. The old [declarations](core/README.md) and experimental modules describe additional possibilities.
* **My recommendations.** The remaining choices below, including API spellings, are proposals. No general space hierarchy, solver framework, reactive runtime or renderer rewrite is a prerequisite for the first changes.

### The central design choice

Use **specialized public objects and small shared protocols**. An author can supply a curve by a callback, a path recorded elsewhere, a field on a mesh or a numerical method that can only apply a transpose. Each enters at its natural level. Put the work of reconciling representations in library adapters. Keep numerical kernels free to work on flat buffers.

The strongest rival is a common typed operator for every map, including solution operators. It makes nested expressions, inferred spaces and automatic chain rules attractive. It also puts point evaluation, potentially expensive solves, failure, partial information and branch selection behind similar syntax. I would pay for some adapter duplication to keep those distinctions visible. At the other extreme, entirely unrelated domain APIs would make every sensitivity calculation reimplement composition, base checks and duality. Share those laws from the beginning.

The reviewers differed about what to put at the center. The mathematical review favored a local linear action, the numerical review an accepted calculation, and the visualization review an observation that can survive on its own. **I would put the mathematical object in the author's hands and keep all three interfaces independent.** For a field, the author can read its coefficients, retain the solver report for a paper, ask separately for a sensitivity, or send just a sampled picture to a collaborator.

| Choice | Recommended default | What we give up |
| --- | --- | --- |
| Compatibility | Check space, role and base at public boundaries. Pass flat buffers inside kernels. | Interchangeability of same-sized arrays without a conversion. |
| Numerical success | Short calls require completion of the named task. Detailed calls preserve coverage, diagnostics and assumptions. | Some sketches need to specify a branch, gauge or selection rule. |
| Reuse | Retain stable answers and explicitly share preparations. | Memory for snapshots and responsibility for refreshing inputs. |
| Interaction | Schedule explicit recomputation after edits. Preserve path-dependent commands in order. | The convenience of triggering an arbitrary solve from a property read. |
| Drawing | Keep the sampled observation usable alone. Attach model queries separately. | A saved image or mesh cannot answer every question the live model could. |

<a id="authoring"></a>
## 1 · What the author writes

**Rule for humans and coding agents.** Define a shared chart, mesh, marking or branch once. Prepare the work that survives a change of input. Compute once for each intended set of inputs. Pass that same answer to probes, measurements and pictures. Put a solve inside a sampling loop only when the experiment really is a family of solves. Two calls request two calculations. Sharing is ordinary naming and argument passing. There is no global session to initialize.

The geodesic, Poisson and stable norm excerpts use working calls, with problem data supplied by the studies. The problem-oriented `solve`, `prepare` and `requireComplete` come from `kit/math/problems`. The existing stepper and formula APIs keep their names.

### A geodesic in two pictures

Continue the [latitude example](../../test/kit/types/latitude.ts) with `surface` added to its imports. Here `guide` already holds the result of parallel transport.

```ts
const ray = g.geodesic(c.at(tau).point, guide.turn, 0.5)
const plane = surface(sphere.domain, (u, v) => [u, v, 0])
const onSphere = lift(sphere, ray.curve)
const inChart = lift(plane, ray.curve)
const halfway = onSphere.evaluate(0.25)
```

One unit-speed integration, two lifts and one evaluation of retained data. Keep the distance and oriented frame angle convention of this convenience call. Give it a strict completion contract. For an arbitrary initial velocity, an explicit integrator or an expected chart exit, use the general form.

```ts
const problem = geodesicProblem(connection, { point, velocity, time: [0, 2] })
const run = solve(problem, dop853({ rtol: 1e-10, atol: 1e-12 }))
if (run.kind === 'complete') {
  const spaceCurve = lift(X, run.solution.curve)
  const midpoint = spaceCurve.evaluate(1)
} else if (run.kind === 'partial') {
  inspect(run.coverage, run.reason, run.prefix)
} else {
  inspect(run.reason)
}
```

Here the midpoint is in affine time. For a Levi-Civita connection the speed is constant, though it need not be one. For a general connection there may be no preferred length. For the catenoid–helicoid family, supply the common intrinsic metric on a fixed cut and derive the connection once. On bending, replace only `X` and the lift. Deriving a fresh metric from each immersion forfeits that reuse. The library cannot infer an isometry from two callbacks.

### A Poisson field with two loads

Solve $-\Delta u=f$ on the unit square with zero Dirichlet data. Use $f=2\pi^2\sin(\pi x)\sin(\pi y)$ so the continuum answer at the center is one. Make the operator, load and reconstruction choices visible.

```ts
const grid = squareGrid({ intervals: 64 })
const A = poisson(grid)
const inverse = prepare(A, sineTransform())
const f = (x: number, y: number) =>
  2 * Math.PI**2 * Math.sin(Math.PI*x) * Math.sin(Math.PI*y)

const u = requireComplete(solve(A.load(f), inverse))
const center = u.at(32, 32)
const read = reconstruct(u, bilinear())
const probe = read.evaluate([0.35, 0.35])
const v = requireComplete(solve(A.load(otherSource), inverse))
```

`inverse` holds reusable transform data for this operator. It never constructs a dense inverse. `u` owns its discrete coefficients. Solving for `v` leaves `u` intact. A renderer can take the grid and coefficients directly. Only the reconstructed field has arbitrary point evaluation. For this stencil the center should equal $\pi^2/(4n^2\sin^2(\pi/(2n)))$, about 1.00020082 at $n=64$. A tiny residual and a visible discretization error can coexist.

Change the forcing and reuse the preparation. Change a coefficient in the operator and build a compatible preparation again. A variable conductivity generally loses the sine diagonalization. Use a stencil action and an iterative solver there. For a sensor derivative, solve $A\,\delta u=\delta b-(\delta A)u$ against the same base operator, then differentiate the sensor, including any direct dependence. A new sensor location alone costs one reconstruction query. [Existing solvers](../../demos/laplacian/) and the [operator experiment](../../experiments/math/operators/author.ts) supply the two starting points.

### Stable norm area near the symmetric point

The mathematical question concerns a limiting ball. The repeatable computation fixes a marking, a local chart and a finite fan. Keep that distinction in the names.

```ts
const family = stableNormBalls() // standard marking and local hex chart
const B8 = prepare(family, markedFan(8))
const p = [0, 0] as const
const b = requireComplete(solve(family.at(p), B8))
const picture = b.polygon
const { inner, outer, unresolved } = b.areaEstimate
const d2 = jet(B8.innerArea, p, 2).partial(2, 0)[0]
const B4 = prepare(family, markedFan(4))
const coarse = requireComplete(solve(family.at(p), B4))
```

The polygon and scalar estimates come from the same finite calculation. `B8.innerArea` is a differentiable finite scalar formula in the chosen chart. Asking for its jet explicitly pays for additional computation. Holding the combinatorics fixed is part of the question. An adaptive rule that changes the fan with the parameter defines a different function.

In the [Float64 study](stable-area.md) at the origin the two estimates at cutoff 8 are approximately 0.8918031568 and 0.8918031661. Even with zero unresolved caps these are **uncertified**. If any cap is unresolved, retain the inner polygon, report the count and withhold the outer estimate. The second chart partial of the inner area changes from about −0.09272 at cutoff 1 to +0.02563 at 8. A narrow gap in values alone says nothing decisive about that derivative. Reserve `area(b.polygon)` for an ordinary finite measurement. Offer no implicit scalar conversion for the limiting area.

**Cost of this style.** A one-off sketch names more intermediate results than a lazy expression would. A solve can go unused, retained data occupies memory, and a stale answer can be paired with fresh inputs. Offer strict short calls, explicit retention options and checked compatibility. A global cache would need to infer equivalence of closures, tolerances, branches and mutable data. The author can usually express the desired reuse with a single variable.

<a id="contracts"></a>
## 2 · Spaces, values and representations

A coordinate pair might be a point of a torus, a velocity there or a covector. Equality of dimensions establishes none of those identifications. The [buffer factory](../../kit/math/values.ts), [chart domain](../../kit/math/domain.ts) and [formula space](../../kit/math/functions/formula.ts) currently divide this information in different ways.

**Recommendation.** Keep three independent concepts. A space descriptor names the mathematical carrier and coordinate convention. A domain imposes restrictions such as a chart cut or an integration interval. A representation tells a kernel how to read and write storage. Keep the existing factories behind adapters. In new APIs reserve `Space` for mathematical identity, `Layout` for storage. Avoid a required base class for all values.

```ts
const uv = space('longitude, latitude', 2)
const D = chartOn(uv, longitudeRange, latitudeRange)
const p = D.point([0, 0])
const v = tangent(p, [1, 0])
const a = covector(p, [0, 1])
const rate = pair(a, v)
```

A checked operation compares shared descriptors and roles. A based action also checks the base point or an explicitly identified common fiber. Use the same point handle in the short path. Allow explicit reidentification when the author supplies a valid equality or transport. A flat vector space can use its canonical trivialization. Make conversion between ordered coordinates a map. Restricting the domain can preserve the coordinate convention without making every input admissible.

Use TypeScript generics for static roles and runtime checks for identities created during a sketch. At a worker boundary serialize one descriptor table with local IDs and revisions, reconstruct references once and validate against the request. Independent descriptors with identical names never acquire compatibility by accident. This costs some ceremony in exchange for catching the swapped coordinates that pass through today's size-only adapters ([P4](review/probes.md#P4)). Keep plain tuples inside a callback whose enclosing operation already supplies the context.

## 3 · Functions, differentiation and implicit objects

Keep `surface(U, V, (u,v) => [u,v,u*v])` as a value-only definition. Preserve [formulas](../../kit/math/functions/README.md) as the opt-in finite arithmetic language for native differentiation and compilation. Accept analytic derivatives and external numerical implementations through adapters. Resist making arbitrary JavaScript traceable by convention.

A useful common interface is local. The following is the shape for an **already available** action. It places no constraint on how the action is stored.

```ts
type Push<V, W> = { push: (v: V) => W }
type Pull<A, B> = { pull: (b: B) => A }
type At<X, Y> = { point: X, value: Y }
type Forward<X, Y, V, W> = At<X, Y> & Push<V, W>
```

Keep source and target descriptors on the map. Let a checked local object carry either action, both or neither. Expose supported operations statically where possible and narrow dynamically for heterogeneous inputs. A request can still fail at a singular point. An action requiring a further iterative solve gets an explicit numerical call with its own report. Never disguise it as a cheap, infallible `push`.

* `compose(g,f)` means $g\circ f$. Check the intermediate convention, compose pushes forward and pulls backward, and preserve only capabilities supported all the way through. Keep formula–formula composition in the formula language. Adapt today's [paired local maps](../../kit/math/functions/maps.ts) directly. A field-valued solve can supply its own sensitivity operation without flattening a function space.
* A path jet, a multivariate partial and a covariant derivative are distinct requests. Record chart, ordering and factorial convention at the jet boundary. Require a connection where appropriate. At an interpolation edge with unequal one-sided slopes, keep the value and offer directional data. Decline a linear differential there. Finite differences are an explicit estimate with a step and a domain policy.
* For $F(z,w)=0$, use $F_z\,\delta z=-F_w\,\delta w$ on a selected regular sheet. A Newton correction from a seed returns a candidate with diagnostics. A local lift is scoped to a declared neighborhood with stated hypotheses. To follow a sheet elsewhere, request transport along a path and retain the accepted steps or a replayable record. A nearest-root rule cannot substitute for that history.

The last choice is observable. In [R1](review/findings.md) the two regular roots $z=w^2$ and $z=w-1$ never meet on the segment. At $w=1$ a fresh correction yields $0$ with slope $1$, while transport from $(0,0)$ yields $1$ with slope $2$. A “converged” badge would conceal the entire experiment.

## 4 · Numerical calculations and the meaning of success

Use explicit problem data, an optional finite representation, a prepared method, and a call that produces a retained result. Allow a direct method in place of a preparation. `prepare` performs setup now. `solve` performs the requested calculation now. `requireComplete` unwraps a complete answer and throws a diagnostic carrying the run otherwise. The detailed form is the foundation of the short form.

```ts
type Run<S, P, R> =
  | { kind: 'complete', solution: S, report: R }
  | { kind: 'partial', prefix: P, coverage: Coverage, reason: Stop, report: R }
  | { kind: 'failed', reason: Stop, report: R }
```

Use a partial result only where coverage has mathematical meaning. For an iteration that failed to converge, a last iterate may be useful in the report. It does not acquire the type of a completed field. Keep existing result objects and adapt at new public boundaries. No allocation of a report for ordinary arithmetic.

**Complete means the stated numerical request was met under its stated assumptions.** Preserve what was asked for, what was located and what evidence supports it. Common report data are input identity and revision, method and precision, stopping rule, work and warnings. Extend by subject with residual and scale, rank threshold, event bracket and direction, branch history, uncovered region or unresolved caps. Distinguish an estimate, a conclusion conditional on caller hypotheses and a verified bound. Require the relevant proof or validated procedure for the last category.

| Request | Default behavior I recommend | Stronger request |
| --- | --- | --- |
| Correct near a seed | Return a residual-tested candidate. Preserve domain and conditioning diagnostics. | A branch claim requires a supplied isolating condition or continuation evidence with its assumptions. |
| Differentiate a solution | Report the local action at the computed point with regularity assumptions. Reject known domain violations, unresolved singularity and unsupported assertions. | A certified derivative needs existence and regularity evidence in the relevant neighborhood. |
| Stop at a crossing | Say “first detected” in the travel direction, exclude the initial zero by default and record the convention. Return the detected bracket and crossing. | An ordinal mathematical assertion needs evidence excluding missed predecessors or a visible hypothesis. Its derivative also needs locally stable selection. |
| Request value and variation together | One accepted run determines the endpoint, event and variation. Replay retained data for later observations. | A fresh value-only solve may adapt differently. Compare it independently under refinement. |
| Encounter an invalid trial | Both interpreters classify domain failure alike so a globalized solver can reject the trial. | Shape errors, violated preconditions and unexpected exceptions escape as programming errors. |

Why be this particular? [P1](review/probes.md#P1) found 0.5 and 0.3 for supposedly the same event when sensitivities changed the adaptive steps. Even perfect detection leaves [R3](review/findings.md) intact. For $(t-p)(t-1)(t-2)$ just above $p=0$, the first rising crossing after time zero jumps from 2 to near zero. A perfectly regular local root derivative fails to differentiate that selection. For $z^2=w$ at slightly negative $w$, a small residual can even coexist with absence of a real root. Do not make strict convenience calls silently strengthen any of these claims.

## 5 · Linear and multilinear algebra

Start with the [existing dense methods](../../kit/math/linear/README.md). Use direct actions for the common contract, explicit matrices when the author needs entries, and factorizations as reusable preparations. Keep dense, sparse and matrix-free representations independent. Make solving a system a separate capability from applying it.

```ts
const factor = prepare(A, pivotedQR({ rankTolerance }))
const x = requireComplete(solve(A.load(b), factor))
const directional = L.push(v)
const dual = L.pull(alpha)
```

For a dual action require $\langle L^*\alpha,v\rangle=\langle\alpha,Lv\rangle$. An adjoint between inner product spaces additionally uses their identifications with the dual, giving $G_X^{-1}L^T G_Y$ in real coordinates. Handle complex conjugation according to an explicit pairing convention. A bilinear form evaluates on two arguments and fixing one slot gives a covector. Provide contractions and applications first. Dense tensor expansion is a separate request.

For approximate actions test the pairing defect under refinement and record tolerances on both solves. [R4](review/findings.md) saw about 9% disagreement at loose tolerance. Preserve the distinction between solving independent constraints, minimizing a residual over all rows and choosing a minimum-norm solution in a gauge. Each requires its own rank and compatibility policy. Require an appropriate positive definite problem for the ordinary conjugate gradient path. Recompute a scaled true residual against the original data and use scale-safe norms. A residual alone cannot count missing eigenmodes.

The cost of action-first design is that entry access, sparsity and cost estimates may be unavailable. Explicitly support structural metadata and assembly where a factorization or preconditioner needs it. Avoid recovering an enormous matrix by probing every basis vector as a fallback.

## 6 · Geometry and fields

Keep [the surface frame implementation](../../kit/math/metric.ts) as an efficient specialized route. Split the prerequisites of its operations. A surface defined by values can be drawn. Its first differential induces a metric where it is immersive. A unit normal requires suitable ambient structure and an orientation choice. Curvature may require higher derivatives. A length integral should never demand a Gaussian curvature routine.

| Operation | Least structure I would ask the author for |
| --- | --- |
| Measure a differentiable path | Its velocity and a metric along it. Stationary portions contribute zero length. |
| Invert arc length | Additional monotonicity or an explicit convention on constant portions. |
| Transport or integrate in affine time | A connection along the path or on the region of integration, respectively. A differentiable metric can supply its Levi-Civita connection. |
| Launch by angle and signed distance | An oriented orthonormal frame at launch and a unit-speed integration rule. |
| Detect transverse focusing on a surface | An appropriate Jacobi equation, curvature along the ray and initial data specifying the variation. |
| Display a path in higher codimension | A map to the display space, with separate validity and clipping rules. |

Start with one chart and explicit transition maps. A field assigns values in the appropriate fiber. Scalars pull back by composition, tangent vectors change by the differential and covectors by the associated dual rule. On overlap, compare after transition. A path that leaves known coverage stops with a reason unless supplied a transition policy. Keep unwrapped coordinates and winding where the experiment needs them. Test orientation reversal across a Möbius seam before assuming a global normal. An atlas can grow from these operations when automatic traversal is justified.

For a [Clifford torus](core/README.md), retain the intrinsic curve upstairs through a change of stereographic projection. A pole can break the drawing while leaving the trajectory intact. Recomputing the projected induced metric answers a genuinely different question. That distinction is why the model owns the metric and the view owns its projection.

## 7 · Discrete mathematics

Give a discretization a stable identity and revision. Distinguish incidence, embedding, degrees of freedom, field association and reconstruction. Begin with structured grids and indexed triangles. Use [half-edges](half-edge.md) where neighborhood traversal and editing pay for them. Let intrinsic edge lengths exist without positions in three-space. A renderer can duplicate a vertex across a seam while the model keeps a single vertex.

```ts
const T = triangulation(faces)
const g = intrinsicMetric(T, lengths)
const u = vertexField(T, coefficients)
const { stiffness, mass } = laplaceForms(g)
const total = mass.pair(ones(T), u)
```

With the positive stiffness convention, evolve heat by $M\dot u=-Ku$. A coefficient array for $Ku$ lives naturally in the dual. Recovering a field needs a mass solve or an explicit identification. On a connected closed surface, check load compatibility and choose a gauge such as zero mass mean for Poisson. Treat repeated eigenvalues through invariant subspaces and the mass pairing. Individual eigenvectors can rotate.

An edit declares its predecessor and successor, affected associations and available transfer maps. Compose a complete edit chain or rebuild from a valid snapshot. Invalidate dependent data when no transfer exists. Interpolation preserves some point readings while conservative transfer targets an integral. Choose by the experiment. Separate symbolic structure, numeric coefficients and load revisions so a change in one does not automatically destroy all reusable work. The extra bookkeeping earns its keep the first time two meshes have the same vertex count and different incidence.

<a id="execution"></a>
## 8 · Parameters, time and ownership

Start with explicit scripts. Add an optional [parameter layer](parameters.md) for repeated edits. Give the model ownership of the inputs, with controls as clients. Use an explicit computation node for an expensive operation. Ordinary field evaluation and drawing never start a hidden solve.

```ts
const ray = computation([initial], x => g.geodesic(x.point, x.angle, 1))
const image = derived([bend, ray], (b, r) => lift(associate(b), r.curve))
batch(() => { bend.set(theta); initial.set(next) })
refresh(image)
const path = image.current()
```

Here `g` is fixed by construction. `refresh` explicitly runs dirty dependencies once in order. A stale `current()` reports stale state. An interactive host may schedule refresh on a frame. This **revises** the earlier proposal that any read could trigger arbitrary work. It costs an extra call and requires handling pending state. In return a probe cannot unexpectedly block on an integration. Preserve an explicitly labeled previous snapshot while a replacement is pending.

Validate a batch before publishing any changes. Invalidate the union of dependents once. Advance the request generation at invalidation, including when a new computation has yet to start. Only the current generation may publish. Failure, cancellation and disposal release pending ownership and permit a retry where appropriate. A stale worker reply can be discarded even if the computation could not be interrupted.

Distinguish three forms of dependence.

* Formula nodes represent arithmetic for differentiation and compilation.
* Current inputs determine replaceable results. Intermediate slider positions can be skipped.
* Commands advance state. Preserve ordered paths for continuation, edits and evolution. A lift of $z^2=w$ around zero changes sign even when the parameter returns to its start. Keep simulation time, regularized solver time and display time distinct. Skip frames only when the required mathematical observations survive.

**Lifetime rule.** Public retained answers own their necessary data or reference stable, versioned inputs. Copy mutable input buffers at capture. A callback closing over mutable state cannot be snapshotted automatically. Require a stable definition for retained evaluation, or materialize samples with their narrower promise. Document borrowed views and the call that expires them. Prepared read-only data may be shared. Give concurrent calls separate scratch. Checked output-buffer kernels reject overlapping byte ranges unless documented as in-place safe. Test partially overlapping typed-array views as well as identical arguments. This is the price of making an earlier answer a valid comparison after an edit.

## 9 · Visualization, TypeScript boundaries and extension

Give each drawing a concrete input that an author can compute or load. A sampled path carries parameters, points and breaks. A mesh file carries triangle indices, coordinates and named vertex fields. Keep the original evaluator separately when the study needs more than interpolation. See [increment 7](presentation.md) for the working examples and limits.

```ts
import { samplePath, readPath } from 'kit/paths'
import { pathTubes } from 'kit/three/path'

const helix = samplePath([0, 6], t => [Math.cos(t), Math.sin(t), t], { segments: 256 })
const liveDrawing = pathTubes(helix)
const replay = pathTubes(readPath(JSON.parse(JSON.stringify(helix)), 3))
```

A hit records the source and revision, primitive and local coordinates, plus the display mapping needed to interpret them. Ask explicitly for the drawn interpolation, reconstructed field or original evaluator. Only offer available readings. In [R7](review/findings.md), a triangle hit at $(0.35,0.35)$ reads 0 and the bilinear field reads 0.16. A saved mesh can answer the former without the original field. Save enough additional data to support the latter when that is the figure's purpose.

Keep sampling separate from appearance, camera, selection and scheduling. Refresh positions, normals, bounds and picking data together when geometry changes. Preserve holes and split invalid segments. Avoid connecting across a chart cut by proximity. Let each drawing own its created GPU resources and borrow supplied materials. Disposing one view must leave its sibling and the mathematical result usable.

| Import boundary | Responsibility and permitted dependencies |
| --- | --- |
| `kit/math` | Portable values, geometry, linear algebra and numerical methods. No UI, renderer or scheduler. Keep hot kernels internal. |
| `kit/math/functions` and `kit/math/continuation` | Formulas, map adapters and branch operations above shared math primitives. Keep the basic curve and surface entry points usable without AD. |
| `kit/math/discrete` | Square grids, retained fields, reconstruction, loads and Poisson operators. |
| `kit/mesh` | Solve on a triangle mesh, walk around it and edit it. May import the mesh, the math and the solvers. Neither `kit/mesh-fields` nor `kit/math` may import it. |
| `kit/math/problems` | Explicit problem, method and solve calls with retained results and diagnostics. |
| `kit/paths` and `kit/mesh-fields` | Sampled paths and triangle fields. Read saved values without a renderer or solver. |
| `kit/geometry` | Triangulate charts, cut meshes and trace boundaries and sections. Retain source faces and weights. |
| `kit/three/path`, `kit/three/field` and `kit/three/mesh-drawing` | Draw sampled paths, fields and meshes in Three.js. Map hits back to parameters or mesh points. |
| `kit/three` | Drawings from portable data, with convenience adapters for current math inputs. Keep [sheet](../../kit/three/sheet.ts) and [tube](../../kit/three/tube.ts) usable in custom hosts. |
| `kit/interactive` | Merge replacement edits and discard superseded replies. The application owns the clock, computation, workers and views. |

Maintain one repository, strict TypeScript source entry points and the [import checks](../../scripts/check-kit-imports.mjs). Add exports as the corresponding working examples land. A new method supplies a preparation and run for a stated problem with its own diagnostics. A new renderer can consume the same paths or fields. Neither requires registering a global object type.

Keep the existing [rendering direction](rendering.md) for new Three.js work with WebGPU and TSL. Use SVG or Canvas for suitable planar figures. A tracer, editor and studio are optional consumers. Separate numerical recipes from figure recipes. Record mathematical inputs, history, source version, discretization, method, tolerances, precision and seed independently of samples, projection, camera, palette and capture settings. Include retained data for replay when reconstructing the computation is impractical.

<a id="build"></a>
## 10 · Build order and handoff

**Implemented in the working tree.** The [Newton regression](../../test/kit/nonlinear.test.mjs) checks that interpreted and generated formulas both reject the negative trial and converge to 1 for $\log x=0$ from 3. Invalid dimensions and unclassified exceptions still escape. The [function tests](../../test/kit/functions.test.mjs) cover generated element diagnostics and overlapping differential buffers. The [metric tests](../../test/kit/metric.test.mjs) cover coordinate identity, explicit conversion and stable callback captures across edits. [P2–P5](review/probes.md#P2) record the original failures.

**Roots and returns.** The [selection regressions](../../test/kit/selection.test.mjs) cover P1 and R1–R3. [Branch correction](../../kit/math/continuation/README.md#which-root-did-we-differentiate) exposes the recovered point, differential and stopping evidence, with optional local predicates. [Recorded shots](../../kit/math/functions/README.md#which-crossing) share one integration across the path, return and derivative. The [Kepler study](../../experiments/math/flows/examples.test.mjs) checks the first and fifth apocenters on that recording and the fifth crossing's time derivative. Detection completeness, stable ordinal selection and branch identity remain mathematical hypotheses. A [directional shot](../../kit/math/functions/README.md#record-one-direction) records only the requested variation alongside the state.

**Samples and edits.** A [sampled sheet](../../kit/guides.md#save-a-sampled-surface-and-interpret-a-pick) can be transferred and picked with no live model. The [half-edge lab](half-edge.md#keeping-fields-synchronized) checks each field's predecessor. [Unwind](../../test/kit/unwind.test.mjs) maintains cached picking bounds. [Orbit previews](falling-triangles.md#interrupted-previews) recover from worker failure and discard late replies. These cover rectangular grids, CPU raycasting and simulated worker failures. The [torus study](presentation.md#capturing-one-torus-step) adds a real GPU readback check.

**Roles and base points.** The [checked interface](../../kit/math/functions/README.md#points-tangents-and-covectors) uses point identity and immutable components. The [saddle example](../../test/kit/types/based.ts) uses a chart velocity, a pullback and a metric gradient. [Regression tests](../../test/kit/based.test.mjs) include a folded map, a nonlinear coordinate transition, a restricted chart and the mistaken composition from R6. The current adapter uses the existing paired actions. Independent push-only and pull-only capabilities remain future work.

**First geometry study.** [Two clocks on a saddle](saddle-geodesic.md) implements the first experiment of [study A](review/studies.md#A). The new `kit/math/problems` entry point supplies `geodesicProblem`, `dop853`, `solve` and `requireComplete`. Both diagrams share one recorded path.

**Geometry edits.** [Bending a geodesic](associate-geodesic.md) completes the edit experiment in increment 2. A bend preserves the recording at natural height. A vertical stretch makes the metric depend on angle. The study measures solves, sampling, position uploads and sheet replacements, including a simultaneous bend and relaunch.

**Return maps.** [Kepler and van der Pol](shooting.md) exercise increment 3. One selected return supplies the physical path, fixed-time variation, event-time variation and moving endpoint. The four-input Kepler study compares 8 integrated coordinates with 20 for the full matrix. The periodic orbit study retains the accepted Newton shot and independently checks the multiplier by replaying the divergence integral. [Event subdivisions](ode.md#which-events-can-we-find) refine detection on the dense interpolant independently of ODE tolerances.

**Field and sensor.** [The square-grid study](field-sensor.md) exercises increment 4. Explicit preparation and retained fields support multiple loads, variable conductivity, bilinear observations and forward and adjoint sensor checks. The current operator specializes to a homogeneous Dirichlet square. [Tests](../../test/kit/field-sensor.test.mjs) check stale preparations, discretization error and pairing defects. The [shared kernels](../../kit/math/discrete/kernels.ts) address the first two R5 cases.

**Finite stable norm.** [Area of a stable norm ball](stable-area.md) exercises increment 5. It retains the polygon and cap diagnostics together, differentiates a fixed-fan scalar through the implicit chart, and checks the second partial against independent polygon differences. At cutoff 10 the symmetric example withholds the outer estimate.

**Closed mesh heat.** [Heat on a sphere](sphere-heat.md) exercises increment 6 with lumped vertex mass, cotangent stiffness and backward Euler. It checks the coordinate mode under independent refinements, rotates a repeated eigenspace, and compares interpolation and conservation after a diagonal flip. Fields and picks carry the mesh's identity. An edit makes a new mesh. Since December 2026 the heat lives on the same [TriangleMesh](../../kit/mesh/README.md) that is saved and drawn.

**Presentation.** All six [increment 7 studies and checks](presentation.md#what-shipped) are implemented. The sphere and Kepler replays work without the original solvers. The saddle and torus share results between views. Keep explicit computation and author-managed sharing. The [remaining release checks](presentation.md#before-a-wider-release) cover broader usage than these studies.

**Increment 8.** The [heat contour study](review/after-seven.md#increment-8-contour-fix) makes edge interpolation independent of vertex numbering and reports unusable cut triangles. The [linked replay](review/after-seven.md#checking-a-second-field-after-a-cut) follows both fields back to their original faces. [Portable import checks](../../kit/guides.md#portable-imports) now cover all five source modules alongside the replay bundle checks.

The table records the original build order and the evidence sought for each increment.

| Order | Deliverable and migration | Evidence required before relying on it |
| --- | --- | --- |
| 1 · Trust the current computation | After P2, address [P3–P5](review/probes.md) separately. Add alias checks, declare capture lifetimes and bind formula coordinates to charts. Add small reproductions for selection, stale edits, worker failure and the two readings of a pick before extracting anything from demos. | Wrong role, chart, base or overlapping view fails clearly. Disjoint views work. A retained answer survives a later run. Keep failures reproducible for the later increments that fix them. |
| 2 · Ship the geometry example | Adapt the existing metric, surface and formula APIs to the smaller prerequisites. Deliver the [saddle and two views](review/studies.md#A) with both a value-only path and a differential. Add the general affine-time path alongside the frame method. | Recover the exact clock along the diagonal, then distinguish a changed velocity and a flat metric. Changing only the bend of the isometric family costs zero intrinsic solves. A new initial velocity costs one shared solve. Changing the metric must change the result in the control case. |
| 3 · Ship a trustworthy return map | Extend [recording](../../kit/math/integrate/integrate.ts), [flows](../../kit/math/functions/flow.ts) and continuation with selected-result evidence. Retain a joint endpoint and requested variation. Add a single-direction route before broadening sensitivity APIs. | Reproduce P1 and R1–R3 with distinct diagnoses. Check [Kepler's fifth apocenter](review/studies.md#B) and its derivative analytically. Compare a periodic orbit multiplier with an independent divergence integral. Measure state size for one direction versus all columns. |
| 4 · Ship a field and a sensor | Extract the rectangular operator, reusable preparation and reconstruction from the Laplacian demo. Add variable conductivity and an action-based solver. Reuse the local duality contract in [study C](review/studies.md#C). | Match the discrete sine amplitude and observe decreasing continuum error. Ten thousand probes cost one base solve. Compare forward, transpose and fresh perturbed solves. Reject a stale preparation. Fail the underflow and aliased-residual controls in [R5](review/findings.md) safely. |
| 5 · Ship the finite stable norm study | Promote the [marked calculation](../../experiments/math/operators/stable.ts) into a self-contained study using public formula and implicit APIs. Keep the specialized fan in the study. Save the finite polygon and diagnostics together. | Reproduce the values and partials in section 1, vary the cutoff, compare a fixed-fan partial against an independent calculation, and exercise an unresolved cap. Never report a certified endpoint from this Float64 path. |
| 6 · Validate a second discretization | Add closed-mesh heat flow, then one mesh edit and transfer. Use existing [DDG](ddg.md) and [spectrum](spectrum.md) studies for comparisons. | Preserve constants and mass, check the unit sphere coordinate mode against $e^{-2t}x$, refine time and space independently, and reject a skipped edit. Rotate a basis in a repeated eigenspace without changing its projector. |
| 7 · Share the presentation layer | Share sampled paths, mesh fields and optional update helpers. Keep their custom hosts. Deliver one saved figure, a replay with the solver absent and two independently mounted views. | Run [the release exercise](review/studies.md#shared-release-exercise) and [gallery checks](roadmap.md#quality-checks-that-follow-every-study). Measure real browser and GPU behavior independently of builds. Exercise retry, stale reply, disposal during export, pick after deformation and palette-only edits. |

Increment 2 introduced a real drawing. Increment 7 kept independent hosts, accepting some duplicate demo code. It keeps the mathematics and the saved-data path independently usable. Preserve the original demo route and its reference until the [handover checks](foundation-plan.md#how-an-old-demo-becomes-a-new-one) pass.

**Migration detail.** Keep today's `solve(stepper, initial, options)`, `record` and formula `prepare` intact. In the examples above, the problem-oriented `solve`, `prepare` and `requireComplete` belong together in a separate `kit/math/problems` entry point. Implement them as typed calls to the method supplied by the author. Start with geometry and reuse in the field example. No global overload list or automatic solver selection. Carry specialized result data through adapters. Do not rename working factories wholesale.

**For the implementing agent.** Read the specific row, its linked control and the [current guide](../../kit/README.md). Preserve strict import checks. For each change run `npm run check:kit` and `npm run test:kit` plus the relevant experiment or demo checks. Add public consumer examples for new calls. Report numerical error against a named reference, setup versus repeated cost, storage retained and work triggered by edits where applicable. Mark browser, GPU or independent-reference checks that were unavailable. A passing bundle says nothing about the rendered answer.

### Where this design could fail

* If the field sensitivity and flow implementations duplicate substantial logic for composing implicit maps, extract that common operation. Retain explicit evaluation and evidence even if the operator experiment ultimately supplies the implementation.
* If long trajectories make storage dominant, add explicit checkpoint and replay policies. If repeated reverse sensitivities dominate, add adjoints. Measure against the current dense variation path before choosing a backend.
* If multiple shooting or implicit mesh evolution outgrows dense methods, preserve the action interface and add sparse assembly, factorizations and preconditioning for measured problems. A dense fallthrough would defeat the design.
* If stable norm bounds or branch existence become research claims, introduce validated arithmetic and a domain-specific verification argument. Increasing precision alone cannot supply either claim.

The common foundation is intentionally small. The mathematical constraints are compatibility, domain of validity, duality and an honest account of which quantity was approximated. The choices of identity handles, explicit refresh, owned answers and module boundaries are engineering decisions. The exact spelling of `requireComplete` and the balance of methods versus free functions are matters of readability. Changing those names should never change the mathematics or the work performed.
