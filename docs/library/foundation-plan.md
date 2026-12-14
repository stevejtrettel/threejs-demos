# First build · A surface, a curve and their samples

[Design index](README.md) · [Public types](core/math.d.ts) · [Full build sequence](roadmap.md)

**First slice implemented.** See the [working guide](../../kit/README.md) and [executable example](../../test/kit/saddle.ts). The plan below records the scope of this first change and how future demos can take it up.

```ts
import { surface, curve, lift, grid, sample } from 'kit/math'

const X = surface([-2, 2], [-1, 1], (u, v) => [u, v, u*v])
const c = curve([-1, 1], t => [t, t])
const path = lift(X, c)

const point = path.evaluate(0.5)
const data = sample(X, grid(X.domain, { samples: [3, 2] }))
```

`point` should be $(1/2,1/2,1/4)$. The six packed triples start at $(-2,-1,2)$ and finish at $(2,1,2)$. A person can change the equation without editing a class, registering a scene, or writing a shader. An independent test should also lift the waist of the existing catenoid–helicoid family. **That is the stopping point for the first foundation.**

## What stays in service

I checked the working tree based on `f909116`, including the three local studies. The first change should preserve those in-progress edits, including the pinned renderer in the root manifests. Keep a separate, recoverable checkpoint of that work before mixing in workspace changes.

| Existing surface | Observed here | Plan |
| --- | --- | --- |
| `src/` and `@/` | 226 tracked TypeScript files in `src/math`. The [public index](../../src/index.ts) also exports the app and scene. | Keep the paths and exports stable. New math never reaches through that index. |
| `demos/` | 154 tracked `main.ts` entries, 157 locally with the studies | Keep the gallery running. Choose replacements by subject, preserve the public name at handover. |
| [Validation scripts](../../scripts) | Seven tracked checks and the local associate-family check all passed. | Run the original seven with the existing alias hook. Run the associate validator directly. New tests use the public package without hooks. |
| [Root type check](../../tsconfig.json) | 127 diagnostics, 95 in demos and 32 in source. Four `art-*` entries import an absent sibling kit. | Report legacy results separately. Check new code strictly from its first file. Investigate new legacy errors by file and message, even if totals stay flat. |
| [Vite](../../vite.config.ts) | In-memory entry builds resolved only `three` for `torus-geodesics-compare` and only `three-study` for `associate-family` and `radiance-study`. `art-linkages` failed on the missing `math-art/kit/art3d` import. | Leave both renderer revisions in place for now. Validate the chosen entries independently of the full Pages build. |
| [Pages workflow](../../.github/workflows/pages.yml) and [builder](../../scripts/build-all.mjs) | [Copied into other repositories](../../scripts/add-pages.mjs). Discovery skips underscore directories. | Use a separate check for the kit. Avoid changing shared publishing behavior for a local migration. |

These were entry builds with `write: false`. Browser behavior, the full gallery build and a clean deployment remain separate checks. Decide what to do with `art-linkage-lattice`, `art-linkage-pair`, `art-linkages` and `art-sliced-glass` before claiming a standalone full-site build. A missing dependency alone provides no reason to drop a piece.

## File layout for the first change set

```text
package.json, package-lock.json      one private npm workspace and focused scripts
kit/
  package.json                       private ESM package named kit
  tsconfig.json                      strict, portable TypeScript
  math/
    index.ts                         explicit public exports
    values.ts                        Vec2, Vec3, views and copies
    domain.ts                        interval and rectangular chart
    maps.ts                          curve, surface and lift
    sampling.ts                      reusable grid and packed samples
test/kit/
  saddle.ts                          small author example using the real import
  *.test.mjs                         Node tests for the public API
  types/                             accepted and rejected calls against real exports
docs/library/core/                   proposal for the larger API, kept separate
```

Add `"workspaces": ["kit"]` to the existing root package. Start the private package with the single export `"./math": "./math/index.ts"`. Keep relative `.ts` imports inside the implementation. Avoid a wildcard that exposes every file. Preserve the old package name, entry points, `@/` resolution, root compiler settings and existing npm commands.

**Why a workspace.** I tested a disposable package with that layout, one typed export and no external dependencies. Offline npm install and `npm ci` linked it. Node 26.13.1 and TypeScript 5.9.3 resolved `kit/math` with no paths mapping. Vite 7.2.4 using this repository's config bundled the same value into a main entry and a module worker. This checks package resolution. The real root lockfile, the Pages Node 22 environment and execution in a browser still need verification. Use canonical filesystem paths when staging temporary Vite roots on macOS.

## Three reviewable changes

### 1 · Make the real import work

Add the workspace, one real `interval` export with tests, and two commands.

- `npm run check:kit` type-checks portable code and the real consumer fixtures with strict settings, checked indexed access, exact optional properties, erasable syntax, and no ambient Node, DOM or GPU types in the core. Check the dependency graph, including re-exports. Reject any path from `kit/math` outside its portable implementation.
- `npm run test:kit` runs `node --test test/kit/*.test.mjs`. JavaScript test drivers can use Node assertions without adding Node types to the core. Keep TypeScript author examples in the checker. Run from a clean install with no sibling directories and no legacy resolver.

Use [the design check](core/tsconfig.json) separately. Its paths map to declaration files, so it can pass even with no runtime. Confirm the real fixture imports the workspace and that a private deep import fails. Let a separate CI job run these commands without deploying. Verify Node 22 on the selected patch release and the local development version.

### 2 · Make the calculation pleasant

Implement only the values and maps needed by the saddle. Carry source provenance and tests beside each port. Adapt the smallest useful portions of `math-lib@f865b37`.

| Source under `math-lib/src/math/` | Bring forward | Check immediately |
| --- | --- | --- |
| `spaces/space.ts` and `spaces/real.ts` | Named coordinates, double storage, borrowed views, independent arithmetic | Nonzero offsets, invalid offsets, retained values and overlapping storage |
| `domains/interval.ts` and `domains/box.ts` | Closed intervals, membership, rectangular chart identity | Exact endpoints, including 12 samples on $[0,0.1]$. Reject a chart-bound path from a different chart. |
| `maps/curve.ts`, `maps/surface.ts` and `maps/vector-field.ts` | Scalar arguments, tuple callbacks, `evaluateInto` and the in-place writer pattern | No eager evaluation, no retained scratch, invalid tuple sizes, and the analytic lifted parabola |

Bring over the relevant cases from `test/{spaces,domains,maps}.test.ts`. Those suites also exercise products, matrix fields and unrelated spaces. Port each remaining group with the feature it covers. The original 200 tests remain a reference. This revises the earlier idea of importing the entire numerical core first.

The public surface for this step includes `chartCurve`, `R2`, `R3` and `patchInto` where needed. Keep the [larger declarations](core/math.d.ts) as design targets. Unsupported operations and options stay absent from the real public types. A call requiring a geodesic, periodic chart or parameter graph must not silently return an approximation.

### 3 · Give a drawing something it can use

Add `grid`, `sample` and `sampleInto` for unjoined rectangular axes. Test $u$ fastest, exact counts, reusable storage, validity and nonfinite values after float32 conversion. Reuse one grid plan for several maps on the same chart. Check that sample resolution has no effect on `path.evaluate(t)`.

Use [the existing model](../../demos/associate-family/model.ts) from a comparison test only. Wrap its `point` callback at $0,\pi/4,\pi/2$. Lift $u\mapsto(u,0)$ on $[-\pi,\pi]$. Check the independent formula $(\cos\theta\cos u,\cos\theta\sin u,u\sin\theta)$, endpoint distance $2\pi\sin\theta$ and chord-length convergence to $2\pi$. The straight case already has exact length up to rounding. Coincident endpoints at zero never imply a join.

Run the saddle through Node and a small Vite browser and worker fixture. Compare the returned numbers, including one off-grid value. Verify that neither bundle pulls in Three.js. Run the original validators again and compare the legacy report. Keep the scripts from changing tracked files. **Review the public example here before adding a renderer or solver.**

## How an old demo becomes a new one

1. **Keep a reference.** Record the name, revision, mathematical question, known links, representative parameters, images and checks for the chosen piece. Inventory only the next few candidates. Start with [associate-family](../../demos/associate-family/main.ts).
2. **Work alongside it.** For the first visual pass use `demos/_associate-next/main.ts`. The current dev middleware accepts a direct `/demos/_associate-next/` URL while the gallery list and Pages skip it. Verify both behaviors. Use gallery mode because [the named runner](../../scripts/run-demo.mjs) rewrites tracked `index.html`. Keep experiments reachable only through deliberate entry points.
3. **Change one layer at a time.** Start with the tested model and a static sheet and tube. Use WebGPURenderer and TSL on the pinned study revision. Then add the angle, probe and shared lift with [the cascade checks](parameters.md). Introduce the studio, light and dark palettes, controls and capture as the picture needs them. Keep legacy conversions local to the comparison. No shared compatibility framework.
4. **Compare and switch.** Check the three reference angles, interaction, mount/disposal, mobile framing, relative standalone output and the Pages subpath. Build the replacement under the existing public name in staging. Once accepted, replace that entry in a reversible change. Preserve its URL, useful presets, attribution and tests. Keep the previous implementation in Git.
5. **Retire by evidence.** Search imports, barrel exports, workers, scripts and published links before removing an old module. Rebuild its remaining consumers. Remove a renderer dependency or alias only when no supported entry needs it. Treat deletion of unrelated demos as a separate named decision.

The next two comparisons are [Hopf Wander](../../demos/hopf-wander/main.ts) for projection and periodicity, then [dual-view gradients](../../demos/vector-field-dual-view/main.ts) for field integration and shared work. Each should tell us which part of the larger design to implement next.
