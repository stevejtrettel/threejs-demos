# What the existing code tells us

[Design index](README.md) · [Original three repositories](sources.md) · [Numerics](numerics.md) · [Drawing](geometry.md)

**Local observations, 13 December 2026.** Each JavaScript block runs independently from the root of `threejs-demos` with `node --input-type=module` reading standard input. I used Node 26.13.1 and the existing checkouts in the same parent directory. The last block also uses the installed `esbuild`. These experiments read the archives. A future library test should carry its own fixtures and run in an isolated checkout.

## Metric and storage

What happens when a flat metric has a matrix other than the identity? In the same script, check the layout of a rectangular sample. A square grid would make a swapped stride harder to notice.

```js
import { vec2Space, vec3Space, Vec2, Vec3 } from '../math-lib/src/math/spaces/index.ts'
import { Matrix } from '../math-lib/src/math/linalg/index.ts'
import { Surface, ScalarField } from '../math-lib/src/math/maps/index.ts'
import { gradient, riemannianManifold } from '../math-lib/src/math/riemannian/index.ts'
import { box2d, interval } from '../math-lib/src/math/domains/index.ts'

const M = riemannianManifold(vec2Space(), Matrix.fromRows([[4,0],[0,1]]))
const f = new ScalarField(M, q => q.x + q.y)
const v = gradient(f).evaluate(new Vec2(0,0))
console.log('gradient', v.x, v.y)

const U = interval(-2,2), V = interval(-1,1)
const X = new Surface(box2d(U,V), vec3Space(), (u,v) => new Vec3(u,v,u*v))
console.log('sample', Array.from(X.sample(3,2)))
```

Observed gradient $(0.25,1)$. The first three triples were $(-2,-1,2),(0,-1,0),(2,-1,-2)$. The second row started at $(-2,1,-2)$. Keep $u$ fastest. The existing factory handles this metric correctly. Name the optimization in `math-lib/src/math/riemannian/gradient.ts` after the identity matrix in the specified coordinates. Flatness alone says too little.

For another kind of storage decision, `choreographies/docs/decisions/2026-10-30-raw-indexing.md` reports about 8.5, 14.4 and 26.2 ns per pair for flat indexing, reused views and allocated views in its three-body experiment. These are the author's measurements for one kernel. Keep named values at the authoring boundary and check costs again in each hot loop.

## Backward events

Both endpoint signs are positive. A detector checking sign changes only at the endpoints will miss both roots. Supply slopes as well. A single step with the trivial equation $y'=0$ isolates event location from integration error.

```js
for (const repo of ['choreographies','charged-blackholes']) {
  const { Rk4 } = await import('../' + repo + '/src/integrate/rk4.ts')
  const { EventLocator } = await import('../' + repo + '/src/integrate/events.ts')
  for (const direction of [1,-1]) {
    const stepper = new Rk4({ dimension: 1, rhs: (t,y,out) => { out[0] = 0 } })
    stepper.reset(direction === 1 ? 0 : 1, new Float64Array(1), direction, 1)
    const event = new EventLocator({ g: t => (t-.25)*(t-.75), slope: t => 2*t-1 }, 1)
    event.begin(stepper.t, stepper.y)
    stepper.step()
    console.log(repo, direction, event.scan(stepper).map(x => [x.t, x.direction]))
  }
}
```

| Source | Forward (time, sign along travel) | Backward (time, sign along travel) |
| --- | --- | --- |
| `choreographies` | (¼, −1), (¾, +1) | (¾, −1), (¼, +1) |
| `charged-blackholes` | (¼, −1), (¾, +1) | No events |

Times rounded to the indicated fractions. The two copies of `rk4.ts` and `types.ts` matched byte for byte. The code in `choreographies/src/integrate/events.ts` accounts for travel direction when testing endpoint slopes and orders the interval for the extremum search. Port this example with the detector. It tests this specific case, leaving tangencies and more complicated functions to separate tests.

## Precision

Use the [existing immersion](../../demos/associate-family/model.ts) at angle zero. Round only the sampled values. Compare the centered second differences with $x''(0)=1$.

```js
import { point } from './demos/associate-family/model.ts'
for (const h of [.01,.001,.0001]) {
  const values = [Number, Math.fround].map(q =>
    (q(point(0,h,0)[0]) - 2*q(point(0,0,0)[0]) + q(point(0,-h,0)[0])) / (h*h))
  console.log(h, values)
}
```

The rounded result falls from 0.99897 to 0.95367 to zero. The double result at the last step is about 0.999999994. This CPU experiment isolates the cost of rounding before taking differences. [Where an equation runs](computation.md#precision-can-change-the-mathematics) uses it to distinguish a display buffer from a source of mathematical measurements.

## Connectivity and cuts

Import the geometry entry point in memory. Start with a skew chart to check conventions, then count boundaries and try two ways of defining the same disk.

```js
import { build } from 'esbuild'
const { outputFiles } = await build({
  entryPoints: ['../PathTracerWGPU/src/scene/geometry.ts'],
  bundle: true, platform: 'node', write: false, format: 'esm'
})
const g = await import('data:text/javascript;base64,' +
  Buffer.from(outputFiles[0].contents).toString('base64'))
const X = g.parametric((u,v) => [2*u+v, v, u*v])
console.log(X.at(0,0).metric, g.curvature(X.at(0,0)))
for (const wrapU of [false,true]) {
  const s = g.patch((u,v) => [Math.cos(u),Math.sin(u),v], {
    u: [0,Math.PI*2], v: [0,1], nu: 8, nv: 3, wrapU, uv: (u,v) => [u,v]
  })
  console.log(wrapU, s.positions.length/3, s.indices.length/3,
    g.boundaryPaths(s).map(p => [p.points.length,p.closed]))
}
const flat = g.patch((x,y) => [x,y,0], { u: [-1,1], v: [-1,1], nu: 1, nv: 1 })
for (const cut of [g.ball(.1,[.4,0,0]), g.sublevel(([x,y]) => (x-.4)**2+y*y-.01)]) {
  const result = g.cut(flat,cut)
  console.log(cut.kind, result.sheet.indices.length/3, result.boundary.map(p => p.points.length))
}
```

- **Basis.** At the origin $(E,F,G)=(4,2,2)$. In chart coordinates $(e,f,g)=(0,1,0)$ with upward normal. Hence $K=-1/4$ and $H=-1/2$, in agreement with the evaluator. The differential code expresses its second form in an orthonormal frame. Dividing its determinant by the chart metric determinant again would give a wrong answer.
- **Seam.** The cut cylinder has 36 vertices, 48 triangles and one closed boundary with 22 points. Joining the seam gives 32 vertices, 48 triangles and two closed boundaries with eight points each.
- **Hidden component.** The ball cut finds a disk with one boundary. The sampled sublevel cut returns zero triangles and zero boundary paths. All four vertex values are positive. The disk is wholly inside one triangle. Refining the zero on an edge would never find it.

## Source trail

This is a targeted review of working trees. Revisions identify the local HEAD during review. Some trees contain local edits. The [first survey](sources.md) covers `World@345c495`, `math-lib@f865b37` and `threejs-demos@f909116`.

| Additional checkout | Start reading here | What to reuse or test |
| --- | --- | --- |
| `low-vertex-flat-tori@68d6628` | `src/core/functions/compose.ts`, `src/core/topology/README.md`, `src/display/mesh/README.md` | Chain rule, workspace lifetime, separation of topology and realization |
| `choreographies@c93885a` | `src/integrate`, `src/regularize/physical-time.ts`, `docs/decisions` | Traversal order, physical time, checks with independent references |
| `charged-blackholes@e933523` | `src/integrate/events.ts` | Compare forked algorithms before choosing a source |
| `three-body-brake-orbits@91f12b6` | `web/README.md`, `web/test/layers.test.ts` | A publication with its own presentation and numerical core |
| `geometric-lens@a93e89f` | `src/coordinates/types.ts`, `src/manifold/types.ts` | Coordinate parameters, derivative overrides, chart transitions |
| `limit-sets@28a505b` | `src/core/chart.ts`, `src/core/projector.ts` | Mathematical projection independent of camera |
| `ariadne@b2d09a7` | `docs/design/06-cpu-gpu-twin.md` | Different agreement criteria for discrete and continuous calculations |
| `PathTracerWGPU@8441901` | `docs/surface-tools.md`, `src/scene/kernels`, `tests/scene` | Differential geometry, fitted borders, fields, sections, tube frames |

### Checks run during review

Run from the directory in the first column. The commands use zsh expansion.

| Directory | Command | Observed |
| --- | --- | --- |
| `threejs-demos` | `node scripts/validate-associate.ts` | Passed |
| `math-lib` | `node --test test/*.test.ts` | 200 passed |
| `choreographies` | `node --test test/{events,physical-time,dop853,rk4}.test.ts` | 52 passed |
| `three-body-brake-orbits/web` | `node --test test/layers.test.ts` | 2 passed |
| `choreographies` | `node --test test/layers.test.ts` | Failed on imports from experimental code, including `figures/cylinder-discs.ts` importing `../slop/refine-store.ts` |

The last result concerns the local source tree and its import rules. Keep the numerical and dependency checks independent so a failure of either stays visible. No sibling project was changed.
