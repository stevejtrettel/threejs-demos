# Cascading parameters

[Library plan](README.md) · [Authoring examples](foundations.md) · [Architecture](architecture.md)

**Design for review · 13 December 2026.** The examples describe proposed APIs. The existing implementation is [src/Params.ts](../../src/Params.ts).

## The promise to an author

Change one mathematical object. Everything that depends on it should be correct the next time you ask for it. You should never have to know which objects are listening.

```ts
import { geodesic, lift } from 'kit/math/live'

const X = new AssociateFamily({ angle: 0 })
const path = geodesic(X.metric, { start: [0, 0], velocity: [1, 0], from: 0, to: 1 })
const line = lift(X, path)
const drawing = tube(line, { radius: 0.035 })
view.add(drawing)

X.params.set('angle', Math.PI / 4)
const point = line.evaluate(1)
```

Here `AssociateFamily` is a proposed example-specific owner that also provides its invariant metric. The [core example](core/README.md#what-a-live-object-promises) uses the general family factory and keeps the metric beside it. The point is already on the new surface. A studio updates the tube before its next render. In a custom application, call `drawing.update()` before rendering. In a numerical script, omit the two drawing lines. The same edit and read still work.

Three decisions make this work.

1. **Objects own parameters.** A slider, animation and script all edit the same value. Constructors and helpers declare the dependencies.
2. **Changes propagate immediately. Work happens on demand.** A change marks affected results stale. A read refreshes just the branch it needs, in dependency order.
3. **The dependency graph expresses the mathematics.** A solver can depend on a metric. A drawing can depend on an immersion. These may change independently.

## The example that decides the design

In the [catenoid–helicoid family](first-study.md), the angle changes the map into space. In the fixed cut chart the metric is always $g=\cosh^2(v)(du^2+dv^2)$. A geodesic with fixed chart initial conditions, domain and solver settings has the same chart coordinates throughout. Its image in space moves.

```mermaid
flowchart LR
  A[Angle] --> X[Immersion]
  G[Metric] --> P[Chart geodesic]
  I[Initial data and solver settings] --> P
  X --> L[Lift]
  P --> L
  X --> S[Sheet positions]
  L --> T[Tube positions]
  S --> V[View]
  T --> V
  P --> C[Chart view]
  K[Palette] --> M[Material]
  M --> V
```

There is deliberately no edge from angle to metric. The family supplies an independent analytic metric and a normal field in chart coordinates. The general `inducedMetric(X)` must depend on the immersion. It is safe to recompute it. Skipping that work requires an explicit mathematical reason. Fixing a velocity in world space instead of chart coordinates can also introduce a dependency on the immersion.

The [current illustration](../../demos/associate-family/model.ts) uses the known formula for the waist. Keep that shortcut in the illustration. Use a numerical geodesic in the test so an unnecessary solve is observable.

| With both views current, edit only… | First read or draw should do… | Work that must stay at zero |
| --- | --- | --- |
| Angle | Refresh the immersion, lift, sheet positions, bounds and tube | Chart solves, chart redraws, index allocations |
| Initial chart velocity | Solve once, then share the result between the chart and lift | Sheet sampling |
| Selected probe coordinates | Evaluate one point and normal | Surface resampling and geodesic solves |
| Palette | Update pigments, ink and controls | Solver calls, position writes |
| Camera | Refresh that view’s camera-dependent passes | Mathematical evaluations |
| Sheet resolution | Rebuild the sampling plan and mesh buffers | Curve solves and changes to the selected coordinates |

If angle and velocity change together, the lift must see **both** new inputs on its first evaluation. The two views may render in either order.

## What comes forward from the existing code

[Params](../../src/Params.ts) already walks the reachable graph in topological order. Its `dependOn` edges survive intermediates with no update method. A shared dependent is visited once per cascade. Preserve those guarantees and the object-based authoring decision from `math-lib/docs/decisions/2026-04-22-object-graph-parameters.md`.

Today a parameter chooses `rebuild` or `update` for the whole reachable graph. Two writes can cause two full cascades. [FlowCurve](../../src/math/patchcurves/FlowCurve.ts) integrates in `rebuild`, [CurveOnSurface](../../src/math/patchcurves/CurveOnSurface.ts) remaps points, and [SurfaceMesh](../../src/math/surfaces/SurfaceMesh.ts) replaces geometry. Those are three different decisions. Move each one to the consumer that knows what changed.

## Public surface

Keep the ordinary authoring API small. These are the proposed signatures for an owner with parameter record `P`.

```ts
interface Params<P extends object> {
  get<K extends keyof P>(key: K): P[K]
  set<K extends keyof P>(key: K, value: P[K]): void
  patch(values: Partial<P>): void
  snapshot(): Readonly<P>
}
```

```ts
import { batch } from 'kit/params'

batch(() => {
  X.params.set('angle', Math.PI / 3)
  path.params.patch({ start: [0, 0.25], velocity: [1, 0] })
})
```

- Each owner defines initial values, validation and an optional label, unit and suggested control range. Store angles in radians. The scrubber can display degrees. A suggested UI range is distinct from a mathematical constraint.
- Check keys and types at compile time. Validate runtime inputs from saved scenes and UI as well. Reject unexpected keys and invalid values with the owner and key in the error. Never silently clamp mathematical data.
- Use `Object.is` for scalars. Use copied, immutable tuples with component equality for coordinates. A snapshot contains independent parameter data. Large buffers, resources and references to other live objects belong outside this record.
- Expose one write path. A convenience property setter, if added later, must delegate to `set`. A control binds to the owner and key and reflects committed changes regardless of who made them.
- Plain maps have no parameter machinery. `kit/params` knows nothing about geometry, Three.js, the DOM or animation frames. `kit/math/live` builds the optional object relationships.

### Batch semantics

A lone `set` is a one-write batch. A `patch` commits all supplied keys together. A synchronous `batch` can include several owners. Nested calls join the outer batch.

1. Stage writes. Parameter getters see staged values. Defer coupled constraints, such as ordered interval endpoints, until all final values are known.
2. At the outer boundary, validate the proposed records and discard keys equal to their original values. If validation fails or an exception escapes the batch, discard all staged writes. No dependent sees a partial commit.
3. Publish the remaining values together, mark all affected results stale, then notify controls and views. A batch with no net change produces no notifications.

Keep batches short and synchronous. A derived read, flush, disposal or graph edit during a batch is an error. Read the result immediately after the closing brace. This prevents a solver from observing half of a coupled change. Finish asynchronous work before entering a batch. Rollback covers staged parameters only, so keep external side effects outside it.

## How library authors declare dependencies

Use small, explicit dependencies inside the implementation. An owner may expose several independently changing results. A result is a value and its revision, such as a metric, a map, a solved trajectory or a sample buffer. A parameter key is the simplest source. No automatic dependency tracking through arbitrary JavaScript property reads.

The following is implementation pseudocode. A scene author only calls `lift(X, path)`.

```ts
const lifted = derive('lift', [X.immersion, path.solution],
  (map, trajectory) => compose(map, trajectory))

const positions = derive('tube positions', [lifted, radius, samplePlan],
  (curve, r, plan) => sweep(curve, r, plan))

const tint = derive('tube pigment', [palette, colorRole],
  (colors, role) => colors[role])
```

A drawing consumes positions and tint separately. It compares their revisions with the ones it last applied. It can write a position attribute in place, replace a buffer after a count change, or update a TSL uniform. A position-only edit also updates bounds and any dependent normals. Topology, validity masks and seam policy are explicit inputs to indexing.

Start coarse. One output per owner is usually enough. Split a result when a real dependency differs, as with the metric above. Avoid graph nodes for individual samples, vertices or numerical integration steps.

### Scheduling algorithm

Store direct inputs, reverse edges, a dirty flag, a monotonically increasing output revision and the last consumed input revisions per derived result. Preserve stable object identity across changes. Keep only the current cached result.

**Commit.** Publish all changed roots and advance their revisions. Walk the union of their reverse edges with one visited set. Mark derived results dirty and collect affected observers once. Complete this walk before running any observer. Marking does no numerical work. A walk over affected vertices and edges costs $O(V+E)$.

Why two passes? If a slider fires while the chart view is closed, the chart should learn that it is stale without doing any work. Conversely, a test should be able to ask for a point immediately without waiting for a browser frame. The write walk identifies affected consumers. The read walk establishes computation order.

**Read.** A clean result returns immediately. For a dirty result, process its dirty ancestors before it. Use an explicit stack for deep graphs and a visiting marker to report a cycle path. A shared ancestor becomes clean after the first successful evaluation, so the next branch can reuse it.

```text
refresh(result)
  if clean, return cached value
  refresh each declared input first
  if first use or any consumed revision changed
    compute using the current input values
    publish the result and advance its revision
    remember input revisions
  mark clean and return the value
```

An in-place buffer update advances its revision even though its identity is unchanged. For a mutable source such as [StreamPoints](../../src/math/patchcurves/StreamPoints.ts), let its owner publish a revision once after a group of appends. A derived result may explicitly report an unchanged output when it can establish equality cheaply. Default to changed after recomputation. Never infer unchanged data from a reused buffer reference.

**Flush.** A drawing’s `update()` refreshes its inputs and applies pending changes. A studio’s `flush()` synchronizes its mounted drawings without advancing time or rendering a frame. At frame time the studio applies timeline edits together, flushes, then renders. An offline exporter can choose a time and do the same. Hidden or detached views need no flush until requested.

**Exactly once** means at most one successful recomputation of a demanded result for a given set of input revisions. Twenty slider events between frames can cause twenty cheap invalidations and one solve. A script that explicitly reads after every change is asking for twenty answers. Two views share the solve and own separate drawing buffers.

### A concrete diamond test

Start with an already evaluated test graph. Let $B=2A$, $C=A+D$ and $E=B+C$. Count calls to each computation. An implementation that walks one branch eagerly can expose an old value of $C$ while reading $E$.

| Action | Expected result | Extra computations |
| --- | --- | --- |
| Initial state $A=1$, $D=3$ | $B=2$, $C=4$, $E=6$ | Reset counters here |
| Batch $A=2$, $D=5$ | No derived reads yet | None |
| Read $B$ | 4 | $B$ once |
| Read $E$ | 11 | $C$ and $E$ once each |
| Flush two consumers of $E$ | Both see 11 | None in the math graph |
| Batch $A=9$, then $A=2$ | Still 11 | No notifications or computations |

The existing [Params](../../src/Params.ts) produced 9 and then 11 for those two writes in a local check. Both are correct for sequential edits. A batch lets the author declare that only 11 represents a state worth showing or solving.

Repeat with reversed input declaration order and a pass-through object on one branch. The answer and counts must agree.

## Boundaries and failures

- **Cycles.** Reject an edge that would close a cycle before installing it. Report the path by owner and output name. A time integrator advances state explicitly. Its previous state is data, never a circular dependency.
- **Reentrancy.** A computation cannot write parameters. Observers may read committed values and schedule work. Reject synchronous writes during notification so observer order cannot change the result. An intentional follow-up edit begins after notification ends.
- **Failed computation.** Leave the failed result and its consumers dirty. Report the failing dependency path. Never publish partially written data or draw it as current. Validate before overwriting a buffer, or use scratch storage when a calculation can fail partway. A later valid edit can recover. The parameter commit itself remains valid.
- **Async work.** Keep the first evaluator synchronous. An optional worker or tracing adapter captures an input snapshot and an invalidation generation. Discard a completion after any relevant invalidation or disposal, even if the result has not been reread. Output revision alone cannot detect that case.
- **Lifetime.** An owner detaches its own edges and observers on disposal. Dispose consumers before sources. Reject disposal of a source with live consumers and list them. Disposal is idempotent. Removing one view must leave a second view functional. Studio teardown releases its drawings and subscriptions while caller-owned mathematical objects survive.
- **Diagnostics.** An opt-in inspector should report inputs, dependents, dirty state, last invalidating keys, revision, recomputation count and timing without refreshing anything. A useful trace is “angle changed → immersion → lift → tube positions”. It should also explain why the chart solver stayed clean.

## Implementation sequence and acceptance

1. **Core in Node.** Typed keys, scalar and tuple values, validation, atomic batches, explicit edges and demand-driven reads. Test the diamond above, unused branches, invalid writes, nested batches, unchanged outputs, cycle rejection and failure recovery.
2. **Mathematical objects.** Connect the associate family, independent metric, numerical chart geodesic and lift. Check the [existing invariants](../../scripts/validate-associate.ts) and the work counts in the edit table. Add a generic induced metric case where changing the surface really must rerun the solver.
3. **Two views.** Draw the same solution in a chart and on a sheet. Test edits from controls, code and a timeline. Verify one solve across views, stable GPU buffers for fixed topology, zero sampling on a palette change and immediate correctness in an unmounted script.
4. **Lifetime and diagnostics.** Mount and release views repeatedly. Check edge counts return to baseline. Force a late worker completion, a failed compute and an attempted cycle. A developer should be able to identify the affected owner from the error.

## Review decisions

| Proposed default | Why | When to reconsider |
| --- | --- | --- |
| Synchronous invalidation and lazy computation | A script can read immediately and a hidden view can stay idle | A real workload spends more time walking the graph than computing |
| Read derived values after a batch commits | Every result sees one consistent set of inputs | An author needs intermediate solves inside a coupled numerical method. First try local solver state and publish only its result |
| Drawings borrow their models | One model can drive multiple views without copying or premature disposal | Repeated one-off sketches make ownership cumbersome. A studio could offer an explicit ownership scope |
