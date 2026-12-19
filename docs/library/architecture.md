# Architecture

The [recommended design](design.md) resolves the choices below and gives the current proposed build order. This earlier proposal preserves the original boundaries and rendering direction.

[Proposal](README.md) / How the pieces fit

**Proposed, subject to review.** Judge these boundaries by whether the same mathematical object works in a ten-line sketch, a multi-view application and a numerical test.

## One repository, small independent imports

Use a top-level `kit/` beside the existing `src/` and `demos/`. Keep the current npm project, lockfile and Vite workflow. Start with TypeScript source modules, explicit public entry points and strict checks. See [infrastructure](infrastructure.md) for import resolution and publication workflows.

| Proposed import | Owns | Can use |
| --- | --- | --- |
| `kit/math` | Domains, spaces, maps, sampling, fields, solvers and differential geometry | Plain TypeScript and typed arrays |
| `kit/params` | Typed values, dependency edges, batches, snapshots and disposal | Plain TypeScript |
| `kit/math/live` | Parameterized families and their mathematical dependencies | Math and params |
| `kit/geometry` | Discrete paths, meshes, topology, cuts and sections | Math and typed arrays |
| `kit/three` | GPU buffers, appearances, reusable Three objects, hit-to-coordinate mapping | Three.js, math, geometry, optional change subscriptions |
| `kit/studio` | Optional camera, controls, lighting, scheduling and resource lifetime | Three.js, drawing helpers, params |
| `kit/ui` | Controls, menus, layout and accessible interaction | DOM, CSS, params |
| `kit/trace` | Optional scene preparation and progressive stills | Geometry, Three.js, drawing helpers, dynamically loaded path tracer |

A demo composes the parts. Keep composition in the demo until another scene can reuse it. A dependency check guards the first four rows against browser and renderer dependencies, including indirect imports through index files. No module mounts DOM, starts a loop or creates a renderer on import.

Preserve `@/` for existing code. Verify `kit/*` in Node, Vite, a worker and the type checker. Use explicit relative `.ts` imports inside the portable core so Node tests can run directly. Keep one resolved Three.js instance. An adapter for a legacy type belongs at the boundary with `src/` and must stay out of the core dependency tree.

See the [first authoring API](foundations.md) for the proposed calls and the work triggered by each edit.

## The mathematical contract

**An evaluator answers a question. A sample records a choice of resolution. A drawing presents that sample.** Keep all three available.

1. **Domain and value.** Keep `Interval`, `Box`, `Space`, `Vec2/3/4`, product views and named coordinates from `math-lib`. A short `surface(U, V, f)` factory constructs the ordinary typed map into 3-space. A tuple is convenient input. The map returns a math value. Higher-dimensional maps retain an explicit codomain.
2. **Evaluation and ownership.** `evaluate` returns an independent value. `evaluateInto(out, …)` writes into caller-owned storage. Support both the pleasant formula and an in-place construction for dense sampling. Document borrowed views and test nonzero offsets. Keep numerical work in double precision by default. Convert at a deliberate boundary for GPU buffers.
3. **Sampling.** Use distinct sample counts with $u$ fastest. An unjoined axis includes both ends and has $n-1$ cells. A periodic axis omits the repeated endpoint and has $n$ cells. Retain domain coordinates separately from normalized texture UVs. Convert old segment counts once at the adapter. Cache plans by domain, [seam policy](geometry.md#counts-orientation-and-seams) and resolution.
4. **Geometry.** A chart, a metric, an immersion and a display projection can vary independently. Derive a metric from an immersion when requested. Accept an independent metric for intrinsic work. A projection from $S^3$ can change without rerunning a horizontal lift. Keep the domains of validity for gradients, metric solves and transport explicit.
5. **Numerics.** Prefer analytic derivatives when supplied. Make numerical schemes, steps, error checks and boundary policy inspectable. Respect the existing integrator families in `math-lib`. Compare to analytic cases and refinement before moving a local solver. Keep uncertified estimates distinct from interval enclosures.
6. **Exceptional points.** Record validity per sample. Clip a curve into runs and omit invalid surface cells. Keep positions sent to the GPU finite. Distinguish a chart pole, a removable degeneracy, an intentional cut and a failed computation. Return diagnostics for unexpected failure. Never bridge a projection singularity with a chord.

### Mathematical drawing vocabulary

| Author wants | Compose | Guard against |
| --- | --- | --- |
| A point, arrow, segment or frame | Positions, directions, basis, optional labels | Zero vector, wrong tangent space, screen versus world units |
| A space curve or orbit | Map or samples → polyline, ribbon or tube | Repeated points, inflections, frame flips, accumulated twist on a closed loop |
| A surface | Patch → indexed triangles, grid, boundary, scalar field | Reversed winding, singular rows, seams, shading across a cut |
| A geodesic and transported arrows | Intrinsic solution → chart samples → one or more lifts | Accidentally integrating on the display projection |
| A cloud, field or trail | Packed samples → instances or a sliding buffer | One object per sample, unbounded memory, missing geometry in exports |
| A mesh or mechanism | Topology + state → faces, edges and joints | Duplicating the simulation to drive a second view |

Begin with a surface, a curve on it and a normal. Add other constructors with the [studies](roadmap.md). A mathematical Frenet frame and a rotation-minimizing tube frame deserve distinct names.

## Updates and time

The [cascading parameters design](parameters.md) builds on the object-based decision in `math-lib` and the dependency order in [Params](../../src/Params.ts). A static map needs no graph. An interactive composition declares its sources explicitly. Controls, a script and a timeline can all edit the same values.

```mermaid
flowchart LR
  A[Angle] --> S[Immersion]
  S --> M[Surface mesh]
  S --> L[Lifted curve]
  C[Chart curve] --> L
  L --> T[Tube]
  S --> P[Probe]
  U[Selected u and v] --> P
  M --> F[Frame]
  T --> F
  P --> F
```

- A batch coalesces changes from multiple roots. Mark affected results stale together, then refresh demanded results in dependency order. Consumers decide what changed. Reject cycles with a useful path. Expose recompute counts for tests and debugging. Support a synchronous flush for tests and export.
- During dragging, apply the latest input before the next draw. A color edit changes a uniform or texture. A shape edit updates positions, normals and bounds. A changed mask can alter indices. A resolution edit can replace buffers. Camera motion leaves mathematical samples alone.
- Sleep when the scene is still. Wake for input, resize, asset completion, camera damping, active animation or a requested sample. Cancel work on disposal. Ignore stale asynchronous results after a newer revision.
- Separate presentation time from integration time. A seekable formula evaluates at a requested time. A stateful simulation advances in fixed steps with a bounded catch-up budget and a documented reset or checkpoint policy. Offline frame $i$ asks for time $i/fps$. Record parameters, camera, seed, timeline and sampling settings for reproducible output.

## Appearance and interaction

Build complete light and dark variants of every palette and look. See the [working lighting studies](rendering.md). **Paper** builds on [the shared theme](../../demos/_shared/theme.ts), with warm off-white, matte surfaces and legible ink. **Studio** uses a darker backdrop, broad reflections and restrained rim light. Each choice covers backdrop, environment, key and fill, exposure, shadow policy, palette, label contrast and controls. Allow independent overrides.

Separate reflected light from the visible background as `World` did. Fit shadow bounds to the subject. Use contact shadows only when a ground plane contributes meaning. Environment lighting and contact shading give a fast preview. Reserve multi-bounce global illumination for a path-traced still. Make clipping, color-space conversion, output transforms and transparency testable on a small material reference scene.

Keep the primary gesture near the picture. Offer a compact transport, precise slider with numeric entry, toggle, segmented choice, disclosure and reset. Use semantic controls, visible focus, keyboard operation, reduced motion and touch targets. Use a foldable panel for secondary settings. Style through scoped CSS variables. UI observes values and invokes actions. It can be replaced by a page's own controls.

A mounted scene observes its container, including a narrow article embed. Reserve composition space for visible controls. Preserve the user's orbit on resize. Route a pointer to a handle or to orbit using [DragBehavior](../../src/interaction/DragBehavior.ts) as precedent. Map a surface hit back to its original parameters and evaluate there. Keyboard users can move the same probe numerically.

## Renderer policy

**One live renderer.** Use `WebGPURenderer` from `three/webgpu` and TSL from `three/tsl` for every new piece and rewrite. Use physical node materials where lighting matters. Keep the numerical core independent. CPU evaluation remains useful for tests, picking, export and any geometry that is already fast enough.

**One browser entry point.** Await renderer initialization and check the backend. Prefer native WebGPU. Let the same renderer use its built-in WebGL 2 backend for compatible scenes. Identify native-only features explicitly and leave the interactive raster view available when optional tracing is unavailable. No separate GLSL implementation is planned. The r187 [Hopf study](../../demos/radiance-study/main.ts) is the first reference. The two WebGL studies and the older gallery remain source material during the transition.

**Path tracing.** Load `WebGPUPathTracer` from `three-gpu-pathtracer/webgpu` on demand, sharing the initialized WebGPU renderer. The installed 0.0.23 is the legacy WebGL package. For the new stack, test and pin a compatible Three.js, tracer and `three-mesh-bvh` combination. Start from the [r187 example](https://github.com/mrdoob/three.js/blob/r187/examples/webgpu_renderer_pathtracer.html) and check [upstream compatibility notes](https://github.com/gkjohnson/three-gpu-pathtracer). First verify a plain physical mesh, then check which custom fields survive. Preserve the source environment alongside its filtered preview. Freeze a consistent state and finish pending assets before capture.

| Live representation | Prepared still |
| --- | --- |
| Colored physical mesh | Mesh with matching attributes, texture, normals and material |
| GPU displacement, discard or fragment color | Evaluate into geometry, trim triangles or bake a texture as appropriate. Flag effects with no faithful equivalent. |
| Lines, instanced rods or markers | Real tubes or expanded meshes, with an explicit triangle budget |
| Labels and controls | Clean image by default, optional annotation pass at output resolution |

Return to interactive preview immediately on edit. Camera, light, material and geometry changes need different synchronization. A reset alone cannot refresh old geometry. Test repeated switching, cancellation, resource disposal and mismatched effects.

**First shader rewrite.** Recreate the associate family’s coordinate grid, marked curve and two-sided visibility in TSL. Use the WebGL study as a visual reference. Keep the formula and numerical checks identical. [Compare CPU and vertex blends](computation.md) on grazing angles, camera motion, parameter edits, shader startup, steady frame cost, picking and still preparation.

## Resource ownership

The creator owns a resource unless ownership is explicitly transferred. A drawing owns its geometry and its default material. Caller-supplied materials and textures are borrowed. A studio releases controls, observers, scheduled work, owned assets, render targets and its own renderer. Removing a borrowed object detaches it. A trace session owns its prepared copies. Repeated teardown is safe. A failed load, canceled export or hot reload should leave the next scene usable.
