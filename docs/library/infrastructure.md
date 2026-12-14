# One repository for sketches, figures and applications

[Design index](README.md) · [Architecture](architecture.md) · [Build sequence](roadmap.md)

**Proposal.** The success test is a small project that starts at a blackboard, becomes an interactive demonstration and produces a figure a year later. A new checkout should be able to reproduce the mathematics without running a browser or locating a sibling repository. The [first foundation](foundation-plan.md) builds only the portable calculation and its checks.

## Three sizes of project

| What the author needs | Smallest useful form | When to add structure |
| --- | --- | --- |
| Try an equation | `demos/saddle/main.ts` | Extract `model.ts` when a second use or a test appears |
| Publish a figure and an explorable version | A portable model, browser entry, figure script, numerical check and saved view | Add a second drawing or rendering mode by consuming the same model |
| Build an application | Several pages, views, data and workers around shared mathematics | Promote an operation when another project needs it with the same meaning |

Keep `demos/<name>/main.ts` as a public entry. A standalone page can own its DOM and renderer. A studio can supply both when convenient. The same imports should work regardless of project size.

For a publishable piece, prefer local files named by purpose.

```text
demos/saddle/
  model.ts          equation, named quantities and parameter defaults
  main.ts           composition, interactions and presentation
  figure.ts         optional figure recipe using the model
  views/paper.json  camera, display choices and chosen parameter values
  model.test.ts     invariants that explain the picture
  README.md         question, source, controls and reproduction instructions
```

The model is portable even when its folder also contains browser code. The figure recipe can export numeric samples or vector artwork in Node. A WebGPU still uses a browser host with an explicit resolution and readiness signal. Both read the same versioned inputs.

## Library boundaries to enforce

| Entry point | Allowed direct dependencies | Example |
| --- | --- | --- |
| `kit/math` | Portable mathematical modules | A static surface, solution or field |
| `kit/params` | Portable parameter code | A batch or an invalidation trace |
| `kit/math/live` | Math and params | A family exposing an independently changing immersion and metric |
| `kit/geometry` | Math and portable geometry | A sampled path, indexed mesh, cut or section |
| `kit/three` | Math, geometry, Three.js WebGPU and TSL, optional change subscriptions | A lit sheet accepting a static map or a live source |
| `kit/ui` | DOM, CSS and params | A scrubber with a numeric entry |
| `kit/studio` | Drawing, params, browser APIs and Three.js | Frame scheduling, camera, lighting and mount lifetime |
| `kit/trace` | Geometry, drawing, Three.js and optional tracer dependencies | A prepared snapshot and progressive render |

`kit/geometry` is a new proposed boundary prompted by the standalone projects. A cut or a section is useful without Three.js. Keep CPU algorithms there and GPU uploads under `kit/three`. A tiny drawing can still use a regular grid directly. The existence of a common mesh format should never force a round trip through it on every frame.

Use precise interfaces for optional capabilities. For example a drawing can accept an evaluable map with a subscription method. A static map does not have to import a graph. Keep UI and trace imports opt-in. The composition that mounts controls or requests tracing supplies those dependencies.

### Resolution and portability

- Use normal TypeScript modules in this repository. Explicit relative `.ts` imports within portable modules allow Node’s type stripping. Keep the language subset erasable. The browser build continues to use Vite.
- Use a private npm workspace named `kit` with explicit subpath exports to source. The [isolated resolution test](foundation-plan.md#file-layout-for-the-first-change-set) passed in Node, TypeScript and a Vite entry and worker build. Verify the real imports from a clean checkout and execute the browser and worker cases. The old resolver hooks remain available for existing scripts. Package publication is outside the first milestone.
- A portable project config should omit DOM, Node and WebGPU ambient types. Use strict checking, checked indexed access and exact optional properties for new code. Give Node tests and browser code their own configs. Check import direction through re-exports, dynamic imports, aliases and worker entry points.
- Resolve one Three.js revision per running scene. Today’s `three-study` alias isolates the experiments. When the new code is the primary application, use ordinary `three/webgpu` and `three/tsl` imports. Keep old entries that require incompatible dependencies in a separate build during transition. Remove the alias once no supported entry needs it.
- Reject imports of another demo’s internals, local absolute checkout paths and undeclared sibling code in released pieces. Move a genuinely shared component into a named module. Keep experiments easy to create and outside release entry points.

The precedent is `choreographies/test/layers.test.ts`. Its current local check caught figure imports from experimental code. The smaller `three-body-brake-orbits/web` has a similar passing check. Enforce the rule on the new modules from the first change, with separate reporting for the older collection.

## Reproducing an illustration

A saved view is data. Name its schema and recipe version. Include the following according to the piece.

| Record | Why |
| --- | --- |
| Problem parameters, chart and units | Reconstruct the same question |
| Initial data, solver, tolerances, seed and physical time | Reproduce the computation |
| Sample policy, cut and projection choices | Explain the approximation and visible region |
| Camera transform, lens or orthographic extent, framing policy and aspect | Reproduce the composition without resizing the subject |
| Palette, field scale, light rig, environment identity and material choices | Keep mathematical colors interpretable |
| Output size, backend, render settings, source revision and input hashes | Compare a figure with a later run |

Store independent inputs. Recompute ordinary derived data. Preserve an expensive dataset when it is a published result or essential input. Give it a generator, provenance, units, schema and a small fixture. Use content identifiers for local panoramas that cannot be redistributed. Report a missing asset before a publication render. Keep generated frames and transient builds outside Git.

In `limit-sets/src/core/projector.ts`, the camera and mathematical projection can be reconstructed independently. Preserve that distinction. In `PathTracerWGPU/src/scene/changes.ts`, light edits are checked by name. Use the same practice on saved parameter keys. Keep full precision in reproducible records even when a compact UI preset rounds values.

### Frame contract

1. Load and validate the recipe and all referenced assets. Apply mathematical inputs in a batch.
2. Resolve the requested solution state. Await the requested generation of any worker result. Flush the necessary drawing updates.
3. Set output dimensions and camera policy. For an animation, sample presentation time at $i/fps$ and map to physical time explicitly.
4. Apply the declared settling or sampling policy. Reset temporal history when seeking to an unrelated frame. Record any omitted pass or approximation.
5. Capture, then restore the interactive state or release the isolated session. Test cancellation at each asynchronous boundary.

A browser screenshot taken after a fixed sleep is suitable for exploration. A publication recipe needs an observable ready state and a declared quality target.

## Commands and evidence

These are proposed commands. Today `npm run dev` serves the gallery and `node scripts/validate-associate.ts` checks the analytic study.

| Proposed command | Successful result |
| --- | --- |
| `npm run sketch -- saddle` | Creates one short entry, refuses name collisions and prints its local route |
| `npm run check:kit` | Checks types, public imports and allowed dependencies |
| `npm run test:kit` | Runs the portable numerical, geometry and graph tests with no browser |
| `npm run test:browser -- saddle` | Exercises a named piece, controls, resize and teardown, records backend and reference frames |
| `npm run build:piece -- saddle` | Produces a relative, standalone build without editing tracked files |
| `npm run figure -- saddle paper` | Resolves a named recipe and writes the result plus its reproducibility record |

The [current named runner](../../scripts/run-demo.mjs) rewrites `index.html`. Use an in-memory entry or isolated staging directory for new builds. Verify concurrent builds of two different pieces, a URL under a subpath, lazy loading of optional features and a clean source tree after failure.

## A catalog for a human or an agent

Index working examples by the question a person might ask. “How do I draw the same geodesic on two surfaces?” should lead to a minimal source file, the richer illustration, one invariant and its test. Put the formula high in the example. Record conventions beside the code that uses them. Compile the displayed examples from those files once the API exists.

For each candidate from the archive, record the source and revision, the mathematical question, the strongest existing calculation, the strongest existing presentation, published links and the proposed disposition. Compare the syzygy pages in `three-body-brake-orbits` with the parent work in `choreographies` before deciding what to import. Preserve attribution, input provenance and checks. Decide on named removals separately.

**First complete illustration.** Extend the foundation's portable calculation with a view. Save it, build it at a relative URL and recreate it. An author must be able to change the domain and the field without editing the infrastructure.
