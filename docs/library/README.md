# A mathematics library for making pictures

**[Current project checkpoint](review/current.md)** · [Handoff for the next design conversation](review/next-chat.md)

**Start with the [recommended architecture and build order](design.md).** It gives the [authoring examples](design.md#authoring), technical decisions, tradeoffs and [implementation progress](design.md#build). Explicit computation and author-managed sharing are agreed. The seven planned increments have working examples. The working guide describes what you can use today.

**[Architecture checkpoint after increment 7](review/after-seven.md)** · What held up across the seven increments, the [increment 8 contour fix](review/after-seven.md#increment-8-contour-fix), [linked field transfer](review/after-seven.md#checking-a-second-field-after-a-cut) and [dependency checks](../../kit/README.md#portable-imports).

[Review record](review/README.md) · [Independent objections and counterexamples](review/findings.md) · [Study inventory](studies.md)

**[Drawing and saving mathematics](presentation.md)** records what shipped in increment 7. Run `npm run replay` for saved heat fields, `npm run kepler` for trajectory replay, `npm run cut` for the saddle or `npm run torus` for WebGPU capture. See [verification and remaining work](presentation.md#verification).

**[Two clocks on a saddle](saddle-geodesic.md)** compares a geodesic and a lifted straight line at equal time and equal arc length. Run `npm run dev` and choose **saddle-geodesic** or run `node demos/saddle-geodesic/check.mjs` for the numerical study alone.

**[Bending a geodesic](associate-geodesic.md)** measures which edits require a new solve as a catenoid bends into a helicoid. Open **associate-geodesic** or run `node demos/associate-geodesic/check.mjs`.

**[Heat on a sphere](sphere-heat.md)** separates spatial and temporal error, then compares two field transfers across a diagonal flip. Open **sphere-heat** or run `node demos/sphere-heat/check.mjs`.

**[Area of a stable norm ball](stable-area.md)** compares a marked polygon, support estimates and second partials as the cutoff grows. Open **stable-area** or run `node demos/stable-area/check.mjs`.

**[A field and a sensor](field-sensor.md)** measures a Poisson solution repeatedly and checks a sensor derivative in two ways. Open **field-sensor** or run `node demos/field-sensor/check.mjs`.

**[Working library guide](../../kit/README.md#find-a-working-example)** · Choose an operation by task, find its public import and open a runnable example. The [documentation checklist](../../kit/README.md#document-a-new-operation) covers additions to the kit.

**[Find a periodic orbit without guessing its period](shooting.md)** works through a return map, Newton correction, stability check and trajectory replay. See also [linear algebra and nonlinear solves](../../kit/math/linear/README.md) and [differentiable flows](../../kit/math/functions/README.md#differentiate-an-ode-flow).

**[Master list of mathematical studies](studies.md)** · Working examples, proposed experiments and questions for the rewrite.

**Design proposal · 13 December 2026 · Visual studies in progress**

**[Authoring functions, differentials and jets](authoring-functions.md)** compares eleven maps through a common interface. [Runnable TypeScript](../../experiments/math/authoring/examples.ts)

[Native functions and automatic differentiation](../../kit/math/functions/README.md) supports composition, jets and custom solver rules. The [design study](function-design.md) and [backend decision](compiled-autodiff.md) record measurements for orbits and mesh energies.

[When a function returns a function](operators.md) tests an elliptic solution operator, a trajectory that stops at its fifth maximum and finite stable-norm series.

[Differentiation on a curved space](spaces.md) compares sixth-order geodesic expansions across two sphere charts and derives the double pendulum equations from bob positions and potential energy.

[Which linkages can move?](linkages.md) compares actual and first-order motion of planar and spatial bar networks, including eight coupled flexible octahedra.

[Same lengths, four poses](linkage-branches.md) follows a platform through folds and verifies four distinct local inverses and their derivative signs with integer arithmetic.

[Monodromy of a six-leg platform](monodromy.md) verifies a nonsingular path from A to C with identical final lengths and compares the Taylor expansions before and after the loop.

[Braiding the roots](complex-monodromy.md) discovers entire complex fibers, certifies their monodromy permutations and transports jets through the [continuation API](../../kit/math/continuation/README.md).

[A surface, a curve and their samples](../../kit/README.md#draw-the-same-path-in-two-spaces) introduces the geometry API. [Lines on a saddle](../../demos/saddle/main.ts) draws them with [sheet and tube](../../kit/README.md#draw-a-sheet-and-a-tube). The [migration plan](foundation-plan.md) explains how to replace a demo while keeping its URL.

[Equations, varieties and caustics](equations.md) links a ray map and an implicit renderer through a shared polynomial root problem.

[Three working rendering studies and their tradeoffs](rendering.md) are the starting point. Develop all mathematics for these animations in this repository. The sibling projects are sources of ideas and tested code. They can evolve independently.

Compare the glazed saddle with [Unwinding a circle](first-study.md#working-comparison), a matte WebGPU drawing that deforms the same mesh while preserving its metric.

[Hopf fibers](hopf-links.md) explores linked selection across a sphere and a family of tapered tubes. Its projection agrees with the original Hopf chart.

[Light cones](light-cone.md) uses [adaptive sampling](../../kit/README.md#refine-a-generated-family) to resolve a family of null geodesics. The same function can distribute points along a curve or curves across a surface.

[Free fall](pythagorean.md) follows Burrau’s Pythagorean problem through nine close passes. The switching stepper records each pair in Levi-Civita coordinates and replays in physical time.

[Falling triangles](falling-triangles.md) links the Anosova domain and the equal-area shape disk to individual orbit previews. A separate worker progressively refines a neighborhood of the selected start.

[Geodesic Boards and Pinkall’s Hopf tori](boards-and-tori.md) starts with a [working board](../../demos/geodesic-boards/main.ts) for parallel transport, geodesic families and Jacobi fields. [Pinkall’s tori](../../demos/pinkall/main.ts) links a spherical curve, its marked period lattice and the projected torus.

[Particle study](particles.md) compares solid beads, additive micro-points and a smoothed projected density on the same seeded sample. [Lorenz flow](particles.md#a-moving-cloud--lorenz-flow) drives these views with a WebGPU RK4 integrator.

[Geodesic billiards](../../demos/geodesic-billiards/main.ts), [ABC flow](../../demos/abc-flow/main.ts) and [double pendulums](../../demos/double-pendulum/main.ts) explore [trajectory histories and linked drawings](particles.md#drawing-a-history). [Dam break](../../demos/dam-break/main.ts) studies [particle–grid fluid simulation](particles.md#dam-break).

[Heat flow and Walk on Spheres](pdes.md) compare explicit and implicit diffusion with a probabilistic solution of a steady Dirichlet problem. [Wave lab](pdes.md#classical-waves) explores double-slit interference with two Laplacian stencils. [Quantum waves](pdes.md#quantum-waves) compares a spectral method with a unitary finite-difference evolution.

The [next six PDE studies](pdes.md#what-the-studies-share) explore reaction and diffusion, incompressible flow, intrinsic surface operators, drum spectra, absorption and numerical error. Each keeps its mathematics local while sharing presentation controls.

[Generative mathematics](generative.md) proposes the next experiments, starting with a three-body close encounter, a return map and a geodesic board. Each tests a library decision against a picture a mathematician would want to make.

[Solving ODEs](ode.md) records the working DOP853 implementation, event detection and comparison with the three-body code. Try [the oscillator](../../kit/README.md#solve-an-ode-and-find-crossings).

[One motion, many pictures](trajectory/README.md) shows how to record a solution for later queries. [Figure eight](figure-eight.md) uses one recording to connect an orbit with its shape sphere. A close-encounter experiment tests which coordinates and clock the recording must preserve.

**Rendering decision.** Use Three.js `WebGPURenderer` and TSL for all new work and rewrites. Integrate the WebGPU edition of `three-gpu-pathtracer` on demand for selected scenes. See the [renderer policy](architecture.md#renderer-policy).

**Collection decision.** Curate by mathematical idea across the gallery, World and standalone projects. Rebuild the strongest pieces, replace or merge overlapping ones and retire those we no longer want. The [build sequence](roadmap.md) starts with choosing the examples.

Imagine drawing a circle around the waist of a catenoid. Pull a slider and the surface opens into a helicoid. The circle becomes a helix and then a straight line. Its length stays exactly $2\pi$. Pin a little normal arrow anywhere on the surface. Its foot moves and its direction stays fixed.

The library should make it easy to discover that last fact while playing with the first picture.

## Design review

**Start with [the mathematical core](core/README.md).** The [worked examples](core/examples.ts) compile against proposed TypeScript declarations. The [behavioral contracts](core/contracts.md) describe what we still need to verify in an implementation.

[Three familiar illustrations](core/authoring.md) put the language to work on the coordinate markers from World, the dual-view gradient demo and the comparison of torus geodesics.

Can you change the mathematical question without rebuilding the illustration? On [one saddle with two metrics](language.md#one-question-three-experiments), the diagonal and the geodesic can trace the same parabola and still disagree at a given time.

The home of the code, renderer and curation strategy above are settled. The interfaces below are proposals. No `kit/` imports are required by the existing studies.

| Question for review | Proposed answer |
| --- | --- |
| [What should writing the mathematics feel like?](language.md) | Start with tuples and functions. Keep domains, maps, metrics and derivatives available for further work. |
| [Can I trust a value I read off the picture?](numerics.md) | Preserve the equation, approximation, method and diagnostics. Test the measurement independently. |
| [What changes when I drag a slider?](parameters.md) | Give each quantity an owner. Propagate changes to the affected branches and compute on demand. |
| [How does the same object become a figure?](geometry.md) | Keep samples and discrete geometry usable on their own. Let a cut supply its own perfectly fitting border. |
| [Which calculations belong on the GPU?](computation.md) | Share the mathematical result first. Compare a second evaluator on speed, error, picking and export when warranted. |
| [Can I reproduce the picture next year?](infrastructure.md) | Give a figure and its interactive version the same model, checked imports and a saved recipe. |

[Four runnable experiments](checks.md) test these choices against existing code. See also the [original survey](sources.md), [authoring examples](foundations.md), [first illustration](first-study.md), [architecture](architecture.md) and [build sequence](roadmap.md).

## Three things worth keeping

| Project | What to carry forward |
| --- | --- |
| `World` | The pleasure of writing an equation, choosing a domain and a coloring, and putting a mathematical object on screen. A whole vocabulary of small things to draw. |
| `math-lib` | Mathematics that reads like mathematics. The same computation works in a notebook-like script, a numerical test, a live demo and an export. |
| `threejs-demos` | A working collection of geometry, projections, live meshes, linked views, visual themes and numerical checks. The demos show what you reach for when making a real illustration. |

**Keep this repository.** The full local history fits in an 11 MiB Git directory. Only about 0.83 MiB of packed objects are outside the current commit and its tree. A fresh repository would lose useful context for very little saving. [Measurements and caveats](sources.md#repository-health)

## What authoring should feel like

The `surface` and `sheet` calls below work today. The studio, metric and curvature APIs are proposals.

**A one-off illustration** should take about as much thought as the formula.

```ts
import { surface } from 'kit/math'
import { sheet } from 'kit/three'
import { studio } from 'kit/studio'

const saddle = surface([-2, 2], [-2, 2], (u, v) => [u, v, u * v])
const view = await studio({ up: 'z', mode: 'light', palette: 'Lagoon' })
view.add(sheet(saddle, { grid: [12, 12] }))
```

**A bespoke application** should be able to use the very same object with its own renderer, event loop and interface.

```ts
const drawing = sheet(saddle, { material: myMaterial })
scene.add(drawing)
const point = saddle.evaluate(0.5, 0.3)
```

**A computation** should run with just the math import. A Node script can sample the saddle, form its induced metric, or compare numerical and analytic curvature. Drawing can happen later, on a different machine.

The brief for an agent should be as short as the brief for a colleague. Find the closest working example, change the formula, choose the marks that explain it, and check the invariant. Every public recipe should be a running example with a small source file and a known result.

## Decisions to review

| Decision | Recommendation | Cost or reason to revisit |
| --- | --- | --- |
| How much framework to provide | Ordinary TypeScript math, ordinary Three.js objects, optional studio and UI. Give the new code a clean `kit/` boundary alongside `src/`. | Two generations coexist during migration. Name one recommended example per task to prevent confusion. |
| How objects update | Explicit sources, batched updates, reusable buffers. Make a single formula usable without an update graph. | Requires tests for dependency order, disposal and shared results. |
| What to build first | The catenoid–helicoid study, then one of your Hopf tori, then a dynamical system. | The first has exact checks. The next two expose problems that an elegant surface example alone would miss. |

## What counts as a good library

- **An illustration has a point.** The default camera, color, lines, controls and motion help someone see a particular mathematical fact.
- **The common operations compose.** A curve in a chart can become a curve on a surface, a tube, a trail, a set of tangent vectors, a measurement or a file.
- **The author can leave at any layer.** It should be easy to use just a solver, just a material, or a complete scene. A custom application keeps its own layout and state.
- **Speed and fidelity are observable.** Track time, allocations, numerical error and the difference between the interactive image and the final illustration.
- **A piece earns its place.** Choose the strongest treatment of an idea across repositories. Preserve useful math and checks even when we retire the old presentation.

Review the saddle as a small authoring exercise and the associate family as the first finished illustration. Develop the detailed animation, visual style and interaction designs alongside the pieces that will exercise them.
