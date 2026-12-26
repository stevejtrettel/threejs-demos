# One motion, many pictures

[Design index](../README.md) · [Working ODEs](../ode.md) · [Type-checked examples](authoring.ts) · [Retention experiment](retention.mjs)

Suppose I click the third collinear configuration of the figure eight. I want to see all three bodies at that instant, the corresponding point on the shape sphere and the slope of the signed area graph. Then I want to zoom in, reverse the animation and export a frame. How many times should the equations be solved?

**Once.** Keep the motion as a function of time. Each curve, scalar measurement and drawing can then use its own projection of that function.

## Record an orbit

Use [`solve`](../../../kit/math/integrate/integrate.ts) for a final state, requested samples and events. Use `record` when you want to ask new questions between those times after integration has finished.

```ts
const problem = planarThreeBody([1/3, 1/3, 1/3])
const stepper = new Dop853(problem.system, { rtol: 1e-13, atol: 1e-13 })
const run = record(stepper, initial, {
  from: 0, to: period,
  events: [problem.syzygy],
})

const motion = run.trajectory
if (run.status !== 'ok' || !motion) throw new Error('Incomplete orbit at '+run.t)

const body = (i: 0 | 1 | 2) => curve(motion.domain, t => {
  const y = motion.evaluate(t)
  return [y[2*i]!, y[2*i+1]!, 0]
})

const first = body(0)
const instant = run.events[2]
if (instant) {
  const point = first.evaluate(instant.t)
  const triangle = motion.evaluate(instant.t)
}
```

Here the first six numbers are three planar positions and the remaining six are velocities. [The three-body module](../../../kit/subjects/three-body/planar.ts) provides the signed area and its time derivative. See [the figure eight](../figure-eight.md) for initial data and how to count the start of a periodic orbit.

At a single frame, read one state into working storage and derive all moving markers from it. For the three trails use separate curves. A close-up of the first body can request finer line work than the other two. A pinned time identifies the same configuration on all of them.

## What belongs to which object?

| Object | What it owns | Question it answers |
| --- | --- | --- |
| `Stepper` | Mutable state, proposed next step and interpolation on the last accepted step | How do I advance? |
| `Solution` | Status, final state, requested rows, events and statistics | What did the run return? |
| `Trajectory` | An owned history over the attained time interval | What was the state at this time? |
| `Curve<Vec2>` or `Curve<Vec3>` | A selected map from a parameter to a point, possibly bound to a chart | Where does this particular point go? |
| Trail or tube | Chosen samples, geometry, widths and material | How should this path look from here? |

`Trajectory` uses the kit's existing `domain`, `evaluate(t)` and `evaluateInto(out,t)` conventions. An owned result survives another query, reset or parameter edit. Evaluation in the retained interval makes zero new right-hand-side calls. Keep the full state out of the generic drawing API. A projected `curve` can already feed [`tube`](../../../kit/three/tube.ts), and `chartCurve` can feed [`lift`](../../../kit/math/maps.ts).

The earlier [core sketch](../core/math.d.ts) gave the name `Trajectory` to a curve on one two-dimensional chart. Call that narrower interface `ChartPath`. It can carry the chart and a velocity rule. A general history could have twelve components, cross charts or supply many such paths.

## The contract for asking about time

Ordinary DOP853 and [switching binary regularization](../pythagorean.md) implement this contract on intervals with finite Cartesian state.

- **One public parameter.** For dynamics use physical time unless the model explicitly advertises a different parameter. The solver may advance in a different variable on each leg. Playback maps presentation time to the public parameter. Both maps may be nonlinear.
- **Direction.** For a backward integration `from > reached`. The evaluation domain is the increasing interval between those endpoints. Events stay in traversal order. Scrubbing backward changes the order of queries. It leaves the physical velocity at a given time unchanged.
- **Stopping.** If a terminal event occurs inside a step, expose only the prefix that reaches it. Preserve the original polynomial's normalization internally. Use the reported event state exactly at the endpoint. On a failed run keep only the last valid prefix and retain the failure status. A zero-duration result has a state and no trajectory because the kit's intervals require two distinct endpoints.
- **Knots.** Store accepted physical endpoints explicitly. Adjacent pieces share one answer at each join, including a chart switch. Use the accepted physical state there even if converting the next chart back introduces roundoff. Reject extrapolation with `EvaluationError('outside', …)`. Binary search the physical endpoints for arbitrary access. A forward scan can reuse its interval index.
- **Ownership.** Commit a step only after event processing, while its dense output is still available. Capture the chart used for that step, even when the next chart has already been selected. Never retain a borrowed solver buffer or a mutable chart object. Report actual retained bytes and dense evaluations. Refuse unsupported recording before starting. DOP853 raises an `EvaluationError` if a dense stage corrupts the interpolation coefficients, even when the two endpoint states are finite.
- **Limits.** A full Cartesian state can be undefined at a binary collision while the position is finite. A model that continues through such an instant must offer a position evaluator from its regularized coordinates. A projection that first asks for every Cartesian velocity cannot provide this guarantee. The pair projection has a separate position evaluator. The general trajectory API still requires finite state.

## What we learned by trying to store a motion

A tempting implementation is to sample every accepted step at eight times and reconstruct a polynomial of degree seven. DOP853 uses a seventh-order dense interpolant. Does this work for any stepper that uses DOP853 internally?

The [experiment](retention.mjs) evaluates 15 interior times per accepted step and reports the maximum absolute difference in any position coordinate relative to the live interpolator. The eight-point fit uses Chebyshev–Lobatto nodes. The cubic uses positions and physical velocities at the two endpoints. Both integration tolerances are $10^{-13}$.

| Run and chart | Steps | Linear in $t$ | Cubic Hermite in $t$ | Degree seven in $t$ |
| --- | ---: | ---: | ---: | ---: |
| Figure eight, Cartesian | 163 | $1.31\times10^{-4}$ | $1.08\times10^{-7}$ | $1.67\times10^{-16}$ |
| Burrau, Cartesian legs | 723 | $1.47\times10^{-3}$ | $3.95\times10^{-7}$ | $1.78\times10^{-15}$ |
| Burrau, regularized legs | 107 | $3.45\times10^{-3}$ | $1.41\times10^{-3}$ | $2.85\times10^{-5}$ |

During a close approach, the solver interpolates $z(s)$ and $t(s)$ in an internal parameter $s$. Recovering the pair position requires solving $t(s)=t_\ast$ and evaluating $q=z(s)^2$. This composition generally has no degree-seven representation in $t$.

I repeated those 107 steps with the kit's DOP853 in the native coordinates. I stored the eight-point polynomial in $s$, reset the switching solver, then queried all 1,605 interior times in reverse order using the original safeguarded clock inversion. The maximum position discrepancy fell to **$2.57\times10^{-13}$**. This measures reproduction of the live interpolator. It gives no independent bound on the true physical orbit.

Burrau here runs directly from 0 to 20. The [earlier comparison](../generative.md#a-baseline-we-can-reproduce) also required a landing at 10, which explains its different step count. The experiment uses Node 26.13.1 and the TypeScript sources of `choreographies@c93885a` next to this repository. Only this optional comparison needs that checkout.

### Storage decision

**Let the method retain its native interpolation.** [DOP853](../../../kit/math/integrate/dop853.ts) copies eight dense coefficient vectors and the exact accepted end into one buffer per step. The first coefficient is the exact start. The step size is already incorporated into the coefficients. The [trajectory](../../../kit/math/integrate/trajectory.ts) keeps one additional vector for the reported end, which may be an event. For the figure eight, `byteLength` is $(9 \cdot 163 + 1) \cdot 12 \cdot 8 = 140{,}928$ bytes of numeric buffers. JavaScript object overhead is excluded.

For regularized motion also retain the clock and immutable information needed to recover physical coordinates, including the active pair, masses, frame motion and any energy-dependent parameters. The clock inversion belongs to the retained piece. A plain last-step interpolator alone cannot promise this capability.

| Example | Numeric payload before indexing, endpoints and metadata | Recommendation |
| --- | ---: | --- |
| Figure eight, 163 steps × 8 vectors × 12 components × 8 bytes | 125,184 bytes | Retain a period for reversible playback. |
| Burrau, 723 twelve-component and 107 nine-component steps | 616,896 bytes | Retain all legs for this example. |
| Binary light cone, 3,268 rays × 193 rows × 3 doubles | 15,137,376 bytes of sampled data | Keep the existing rows for the moving front. Record a selected ray on demand for a detailed inspector. |

The cone row count says nothing about how many integrator steps each ray took. Measure that separately before deciding to retain an entire family. Long-running systems may need a bounded moving window or checkpoint replay. A checkpoint that stores only $(t,y)$ omits the adaptive controller, compensation and active chart. Measure replay differences before offering a deterministic replay guarantee.

## Operations mathematicians should be able to trust

**Differentiate.** In a mechanical state $(q,v)$, display the physical velocity $v(t)$. For $p(t)=F(t,y(t))$ the model derivative is $\partial_t F + D_y F\,f(t,y(t))$. The derivative of a fitted curve is a separate numerical quantity. A rotating frame is a good test because omitting the explicit time derivative gives an appealing but incorrect arrow. State which derivative supports a curvature or speed measurement.

**Measure.** Ask for the length of a selected path in a chosen metric. Integrate $\sqrt{g_q(\dot q,\dot q)}$ over increasing time, split at chart changes and return a quadrature error estimate separately from the solver tolerance. For a close encounter, integrating in the regularized parameter may remain well conditioned. A paused interval has no unique inverse by length. Require a choice of endpoint there. For the light cone, distinguish coordinate time, affine length and the visually scaled height of the diagram.

**Intersect.** For a known section, pass its signed function to `solve` or `record` at integration time. A later search can scan retained pieces, preserving the same crossing conventions and [detection limits](../ode.md#which-events-can-we-find). A self-intersection of a projection instead asks for two times with equal displayed positions. Preserve both times so selecting one branch stays meaningful.

**Draw and animate.** Pin event times before subdividing a trail. Score midpoint deviation and tangent turns in addition to chord length. A complete orbit can have a zero endpoint chord. The existing [`refine`](../../../kit/math/refine.ts) scores endpoints, so midpoint probes need explicit caching or a separate drawing sampler. A finished trail retains its source times. Render the moving point from the trajectory, independently of the trail vertices. Map a relative periodic orbit through its rotation on each repeat. Verify closure and count a seam event once.

## Verification and next steps

[Recording tests](../../../test/kit/trajectory.test.mjs) compare both directions with live interpolation after solver reuse. They cover exact joins, partial results, cutoff inside a step, event order and the cost of dense output. The [figure eight](../../../demos/figure-eight/model.ts) uses one recording for all three bodies and the shape sphere. The [symmetry tests](../../../test/kit/figure-eight.test.mjs) check the geometry and mechanics independently of the drawing.

[Switching tests](../../../test/kit/pythagorean.test.mjs) compare physical replay with a moving center of mass, check positions at a binary collision and exercise early termination inside a regularized leg.

Defer a general derivative API, arc-length inversion and checkpointing until an illustration exercises them. The last command below needs the sibling checkout.

```sh
npm run test:kit
./node_modules/.bin/tsc -p docs/library/trajectory
node docs/library/trajectory/retention.mjs
```
