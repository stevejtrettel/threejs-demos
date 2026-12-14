# The mathematical core

[Design index](../README.md) · [Behavior and numerical conventions](contracts.md) · [Worked TypeScript](examples.ts)

**Draft for review.** The [static declarations](math.d.ts) and [live declarations](live.d.ts) describe the larger proposal. The examples here compile against them in an isolated TypeScript project. [The working subset](../../../kit/README.md) has its own [real consumer tests](../../../test/kit/types/author.ts).

The [authoring review](authoring.md) tests these choices against three existing illustrations. Its [companion file](authoring.ts) contains the mathematical parts of the examples in one place.

## Start with a question

*When is a straight line in the coordinates a geodesic on the surface?*

```ts
import { curve, geodesic, inducedMetric, lift, surface } from 'kit/math'

const X = surface([-2, 2], [-2, 2], (u, v) => [u, v, u*v])
const diagonal = curve([-1, 1], t => [t, t])
const path = geodesic(inducedMetric(X), {
  start: [0, 0], velocity: [1, 1], from: 0, to: 1
})

const a = lift(X, diagonal)
const b = lift(X, path)
```

The positive part of `a` and `b` follow the same parabola where their images overlap. At time $1/2$ they give different points. One moves at constant speed, the other speeds up. The [arc length calculation](../language.md#a-check-someone-could-do-at-the-blackboard) tells us exactly how to compare them.

A useful library lets the author stay here, at the level of the question. Change `[1, 1]` to `[1, 2]` to separate the curves. Change `inducedMetric(X)` to `euclideanMetric(X.domain)` to put straight lines back. Read `path.velocity(t)`, plot $v-2u$, or draw both lifts. The same computed path can serve every view.

## The public vocabulary

| I want to… | Start with | Reach for when needed |
| --- | --- | --- |
| Give a formula | `curve(I, t => …)`, `surface(U, V, (u,v) => …)` | `chart`, `chartCurve`, `patch(D, R4, …)`, `patchInto` |
| Bring a path into space | `lift(X, path)` | `mapping`, `asMap`, `compose`, `jacobian` |
| Ask a local question | `normal(X,u,v)`, `partials(X,u,v)` | `{ order: 2 }`, supplied partials, step and boundary policy |
| Choose a geometry | `inducedMetric(X)`, `metric(D, rule)` | `lower`, `raise`, `withMetric` |
| Measure a field | `scalarField(D, f)`, `differential(f)`, `gradient(f,g)` | `gaussianCurvature(g)`, `meanCurvature(X)` |
| Follow a trajectory | `geodesic(g, initial)` or `integralCurve(field, initial)` | `traceGeodesic` or `traceIntegralCurve`, terminal reason and partial solution |
| Get data for a plot or mesh | `sample(X, grid(D, options))` | `sampleInto` with reusable buffers, validity and diagnostics |
| Give an object an editable parameter | `live.surfaceFamily(D, initial, build)` | `live.geodesic`, `live.lift`, `current()`, [batches](../parameters.md#batch-semantics) |

Only the names used by an example need to appear in that example. The two-dimensional differential geometry API is the first detailed specialization. The storage, map and sampling contracts also serve higher dimensions. Existing solvers and linear algebra in `math-lib` are candidates for internal reuse. This proposal deliberately leaves most of those modules outside the initial public interface.

## Three decisions that matter in daily work

### 1. Keep a chart when replacing a formula

```ts
const D = X.domain
const floor = surface(D, (u, v) => [u, v, 0])
const topView = lift(floor, path)
const sideView = lift(X, path)
```

The two lifts use the same solution. `surface(U,V,fn)` creates a fresh rectangular chart, while `surface(D,fn)` reuses one. Two rectangles with identical bounds can represent different coordinates. Explicitly sharing `D` lets us catch a mislabeled geodesic, field or pick before drawing it.

The short `curve(I,t => [t,t])` is a free coordinate rule. It can be used with any chart that accepts its values. Use `chartCurve(I,D,fn)` for a known chart. A solved path always carries its chart. Crossing from one named chart to another requires an explicit coordinate change. Compatible dimensions alone cannot establish that change.

### 2. Make the difference between a differential and a gradient easy to see

```ts
const f = scalarField(D, (u,v) => u + v, { differential: () => [1, 1] })
const g = metric(D, [4, 0, 1])
const df = differential(f).evaluate(0, 0)
const w = gradient(f, g).evaluate(0, 0)
```

`df.apply([2,3])` is 5. The vector `w` is $(1/4,1)$. Pairing it with $(2,3)$ using $g$ also gives 5. The covector has `du,dv,apply` and the vector has `x,y`. Their roles are visible when reading the code. Passing the covector to `lower` fails at compile time.

An author who always works on the same Riemannian domain can write `scalarField(withMetric(g), rule)` and then `gradient(f)`. A field on an ordinary chart requires an explicit metric. This retains the useful constraint in `math-lib/src/math/maps/scalar-field.ts` while allowing one scalar to be studied under many metrics.

### 3. Distinguish a change to the problem from a change to its picture

The [Clifford torus example](examples.ts) makes this concrete. In $\mathbb R^4$ put

$$
T(u,v)=2^{-1/2}(\cos u,\sin u,\cos v,\sin v).
$$

Both partials have squared length $1/2$ and are perpendicular. Its induced metric is constant, so $t\mapsto (1+t,1+2t)$ gives a geodesic. Stereographic projection $P(q)=(q_1,q_2,q_3)/(1-q_4)$ changes lengths. The two metrics you could ask the library for are

$$
T^*g_{\mathbb R^4}=\tfrac12(du^2+dv^2),\qquad
(P\circ T)^*g_{\mathbb R^3}=\frac{du^2+dv^2}{2(1-\sin(v)/\sqrt2)^2}.
$$

At $v=\pi/2$ the first coefficient is $1/2$ upstairs and $3+2\sqrt2$ in the picture. At $v=-\pi/2$ the latter becomes $3-2\sqrt2$. At $v=0$ they agree, so a test at the origin alone misses the mistake.

```ts
const intrinsic = inducedMetric(T)
const display = compose(projection, T)
const path = geodesic(intrinsic, { start: [1, 1], velocity: [1, 2], from: 0, to: 1 })
const visible = lift(display, path)
```

`compose(projection, T)` retains the patch's chart and two-argument evaluation. The chain rule is available through `partials(display,u,v)`. Use `jacobian(asMap(display), p)` when a general algorithm takes one `Vec2`. The [existing flat Hopf torus](../../../src/math/hopf/FlatHopfTorus.ts) extends this problem to an oblique lattice.

## What a live object promises

Bend a plane into a cylinder with curvature parameter $k$. The following example has a useful limiting case at zero.

```ts
import * as live from 'kit/math/live'

const D = chart([-1, 1], [-1, 1])
const bend = live.surfaceFamily(D, { k: 0 }, ({ k }, domain) =>
  surface(domain, (u, v) => k === 0
    ? [u, v, 0]
    : [Math.sin(k*u)/k, v, 2*Math.sin(k*u/2)**2/k]))

const ray = live.geodesic(metric(D, [1, 0, 1]), {
  start: [0, 0], velocity: [1, 0], from: 0, to: 1
})
const line = live.lift(bend, ray)
const before = line.current()
bend.params.set('k', 1)
```

Here $X_u=(\cos ku,0,\sin ku)$ and $X_v=(0,1,0)$ for every $k$, including zero by continuity. The metric is always the identity. The half-angle formula avoids subtracting nearly equal cosines close to zero.

| After the edit | Expected |
| --- | --- |
| `before.evaluate(0.5)` | $(0.5,0,0)$, the old curve |
| `line.evaluate(0.5)` | $(\sin(0.5),0,1-\cos(0.5))$, the new curve |
| Additional solves of `ray` | Zero |
| Change `ray.params` to velocity `[0,1]` | One new solve on demand. Both views show the same straight generator |

The chart stays fixed across a family. This refines the earlier sketch which recreated the domain on each edit. A live owner exposes evaluation directly. Use `current()` to retain a specific static result. The builder receives a snapshot of its inputs. Closing over mutable controls would break that guarantee.

`live.inducedMetric(bend)` is also correct. It has to invalidate whenever the immersion changes. Supply the independent metric when the invariance is known. The [associate family](../first-study.md) will exercise the same design with a nonconstant metric.

## How to review the proposal

1. Read [the examples](examples.ts) as a mathematician. Are the operations you reach for short and recognizable?
2. Read the [contracts](contracts.md) as a numerical programmer. Check the orientation, error behavior, endpoint policy and workspace lifetime.
3. Inspect [math.d.ts](math.d.ts) and [live.d.ts](live.d.ts) only where a signature is in doubt.

From the repository root, check the examples with the installed compiler.

```sh
./node_modules/.bin/tsc -p docs/library/core
```

The [configuration](tsconfig.json) resolves the proposed imports to declarations only. It excludes ambient browser and Node types and emits nothing. Each `@ts-expect-error` in the examples must correspond to a rejected usage. This checks whether the proposed calls can type-check. The [numerical acceptance cases](contracts.md#acceptance-cases) still need a runtime.

Example 8 uses the exported signatures of [the associate-family formulas](../../../demos/associate-family/model.ts). They return readonly triples. Importing that whole file under the proposed stricter settings also flags the two indexed reads in `blend` on line 28. Before moving it, check that all three buffers have the same length, test the mismatched case and make the access guarantee explicit to TypeScript. The existing demo is outside this declaration check.

**Implementation order after review.** Start with [a surface, a curve and their samples](../foundation-plan.md). Stop for review after the grid and validity mask. Then use the associate family to introduce a live parameter and shared lift. Add derivatives, metrics, fields and solvers with examples that need them. Check each implemented example against real exports in a separate consumer project. Keep the larger design check independent until all its imports exist.
