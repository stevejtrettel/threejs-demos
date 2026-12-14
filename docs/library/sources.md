# Reading the three repositories

[Proposal](README.md) / Evidence and reuse

Survey of the local checkouts on 13 December 2026. I inventoried the tracked source trees, searched for recurring patterns across the demo entries, read selected implementations and design notes, and ran the numerical checks below. This is a source review. Visual comparison of the running demos belongs in the first build milestone.

The [extended review and runnable experiments](checks.md) cover eight additional projects and compare existing implementations of maps, solvers and geometry.

## Repository health

| Checkout | Revision | Observed |
| --- | --- | --- |
| `threejs-demos` | `f909116` | Full checkout, 253 commits across local refs, 10.32 MiB pack, about 11 MiB for `.git`, 30.41 MiB of tracked file content at HEAD |
| `World` | `345c495` | 146 tracked `worlds/**/main.js` files. Shared infrastructure, mathematical items, GPU computation and many hand-built teaching scenes |
| `math-lib` | `f865b37` | 61 TypeScript files in `src/math`, no Three.js imports there, separate Three adapters, 13 test files |

For the history estimate I compared all reachable object IDs with the current commit, its root tree and its recursive tree contents. Git's on-disk sizes sum to 9,848,571 bytes for the latter and 870,665 bytes for the rest. Pack deltas share storage, so this estimates where the space goes. A repack would change the numbers. The two largest uncompressed blobs, `volumeData.ts` and `lowerFieldData.ts`, are both still in the current tree.

**Conclusion** — keep the history. For future large datasets keep the generator, provenance and a small deterministic example in Git. Decide how to host a full dataset when its size becomes material.

## What the demos actually use

Literal matches in the 154 tracked `demos/*/main.ts` files at this revision. Counts overlap. An entry point can delegate work elsewhere or mention an API in a comment.

| Pattern | Files | Implication |
| --- | ---: | --- |
| `new App(` | 132 | Preserve the short path to a scene and access to the renderer and camera. |
| `@/math` | 112 | A public math vocabulary already has real users in this collection. |
| `createElement(` / `@/ui` | 102 / 3 | Inspect the handmade controls. Make small controls useful independently of a large panel. Some DOM creation also serves labels or textures. |
| `new THREE.BufferGeometry` | 73 | Prioritize packed samples and direct access to attributes. |
| `SurfaceMesh` / `LiveSurfaceMesh` | 41 / 2 | The interactive version is easy to miss. Bring its behavior to the regular drawing API. |
| `TubeGeometry` / `CurveTube` | 32 / 5 | A first-class way to draw a space curve deserves as much care as a surface. |
| `studio.hdr` / `enablePathTracing` or `WebGLPathTracer` | 11 / 7 | Support deliberate lighting and final renders without adding their cost to every sketch. |

## Follow one idea through the code

Paths beginning with `World/` and `math-lib/` refer to the sibling checkouts in `Code/`. Links point into this repository.

### 1. A map, its domain and its image

- `World/code/compute/parametric/ParametricSurface.js` separates equation, bounds, uniforms and color. In `World/worlds/vcalc/parametricSurfaceAnimation/src/ParametricSurfaceAnimation.js` one color function marks the same parameter lines on the rectangle and on the surface. This is a teaching technique worth making easy.
- `math-lib/src/math/maps/{curve,surface}.ts` already describes intervals, boxes, codomains and packed sampling. The output buffer can be reused. Its producer still constructs a point per sample in the usual case and allocates axis samples. The paired `pure` and `inPlace` forms in `maps/vector-field.ts` give us an existing pattern for improving this.
- [NumericSurface](../../src/math/surfaces/NumericSurface.ts) derives partials and the metric. [MetricSurface](../../src/math/surfaces/MetricSurface.ts) lets an intrinsic metric have an independent display. [LiveSurfaceMesh](../../src/math/surfaces/LiveSurfaceMesh.ts) keeps buffers, computes seam-aware normals and excises invalid cells. It rewrites the index buffer on every refresh. Separate a changing validity mask from an ordinary deformation.
- [Hopf Wander](../../demos/hopf-wander/main.ts) gives the same checks to a flat lattice and a moving torus. [FlatHopfTorus](../../src/math/hopf/FlatHopfTorus.ts) computes the lift while [HopfChart](../../src/math/hopf/HopfChart.ts) moves the projection window. Preserve that distinction when exposing projection and picking.

### 2. A line is often the explanation

- `World/code/items/basic-shapes/` has rods, ball trails, vectors and chains. `World/worlds/geometry/curvature-torsion/src/SpaceCurve.js` reconstructs a curve from curvature and torsion. `World/code/items/geometry/FrenetFrame.js` draws the moving frame. Keep the mathematical frame independent of the frame used to draw a smooth tube through an inflection.
- `World/code/items/geodesic-program/` and `World/code/packages/woodcuts/` both handle bounded trajectories. Preserve boundary events and the parameter-space path for plotting, relifting and export.
- [CurveOnSurface](../../src/math/patchcurves/CurveOnSurface.ts) and [dual view](../../demos/vector-field-dual-view/main.ts) show why an integration should be shared across drawings. [CurveTube](../../src/math/curves/CurveTube.ts) currently passes a mathematical curve to a builder expecting a Three.js curve. The type checker flags this. A packed polyline with documented interpolation is a clearer interchange format.
- [Embedding](../../src/math/mesh/Embedding.ts) keeps a stable position buffer while the mesh evolves. This is the model for streaming simulations and trails.

### 3. One equation may need several numerical methods

- `World/code/compute/cpu/RungeKutta.js` works with cloneable state. `World/code/compute/gpu/ComputeSystem.js` sequences texture passes. `World/worlds/compute/surfaceCurvature/src/SurfaceCurvature.js` is a useful test case for GPU derivatives, especially around edges.
- Read both decisions in `math-lib/docs/decisions/`. Its RK4 reuses stage buffers. Its implicit midpoint accepts a Hamiltonian and signals failed convergence. [The local steppers](../../src/math/ode/steppers.ts) include time explicitly, a general derivative-based midpoint and fourth-order Gauss–Legendre. Compare time dependence, mutation, convergence behavior and tolerances before replacing a method.
- `math-lib/src/math/linkages/linkage-2d.ts` generates a mass matrix and Hamiltonian for a tree of planar bodies. [Local linkages](../../src/math/linkages/README.md) model joint positions and constraints, including closed chains. Share rods, joints and trails while retaining both mathematical models.
- `math-lib/src/math/riemannian/gradient.ts` uses a positive-definite solve. [Relativity](../../src/math/relativity/README.md) needs indefinite metrics too. Preserve the mathematical hypotheses on each operation. The same packed coordinates can carry several structures.

### 4. A scene has a visual language and a lifetime

- `World/code/World/template/environment.js` separates background from reflections. [The shared theme](../../demos/_shared/theme.ts) already brings cream paper, matte materials, studio reflections and a soft key together. Start with those choices. The art demos also preserve palette and camera choices, e.g. [linkage lattice](../../demos/art-linkage-lattice/main.ts).
- [App](../../src/app/App.ts), [DragBehavior](../../src/interaction/DragBehavior.ts) and [fitView](../../src/scene/fitView.ts) carry experience with orbit controls, dragging, small embeds and capture. The current animation method schedules another frame on every call. Test sleep and unmount explicitly in its successor.
- [Params](../../src/Params.ts) already orders updates for a diamond from one root. Each setter runs its own traversal and carries the same method name downstream. Keep the ordering. Add batching across roots and let each consumer decide its work.
- [SurfaceShader](../../src/shaders/SurfaceShader.ts), [RenderManager](../../src/app/RenderManager.ts) and [TorusFarm](../../src/math/mesh/TorusFarm.ts) expose different render needs. The farm bakes edges and instances into meshes. This is an early example of preparing a separate, faithful representation for a still.

## Baseline before changes

- **Passed** — `node --test test/*.test.ts` in `math-lib`, 200 of 200 tests.
- **Passed** — all seven local `scripts/validate-*.ts` programs with `node --import ./scripts/reg-alias.mjs <file>`. Coverage includes Hopf conventions and isometry, relativity, linkage calculations, certification and Krawczyk tests.
- **Existing debt** — `./node_modules/.bin/tsc --noEmit --pretty false` produced 127 diagnostics, 95 in demos and 32 in source. Four `art-*` demos refer to the absent `../math-art/kit` through the [Vite alias](../../vite.config.ts). The full gallery build was not verified. The [browser math self-test](../../demos/math-selftest/main.ts) has useful checks to bring into automation.
- **Build constraints** — [run-demo](../../scripts/run-demo.mjs) rewrites tracked `index.html` for a named demo. The gallery mode serves virtual pages. [build-all](../../scripts/build-all.mjs) stages demo entries for Pages. Preserve both standalone and shared builds and test them in a clean checkout without sibling directories.
