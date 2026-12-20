# First adversarial review

**17 December 2026 · Read alongside the [revised plan](README.md)**

The reproductions below describe the pre-change study. The [selection tests](../../../test/kit/selection.test.mjs) record the current handling of R1–R3. In particular the R2 loop now stops with an unresolved correction at the first negative parameter.

Three agents independently reviewed the same first draft with the [review brief](handoff.md) and no prior discussion. Their perspectives were mathematical semantics and authoring, numerical analysis and evidence, and visualization and history. Each favored starting a small executable baseline. None recommended committing to a universal interface now. These are recommendations for the project owner to consider. Implementation remains paused.

The plan now distinguishes **what the author requested, what the algorithm located, and what an observation measures**. A small residual, a reliable local differential and a faithful display are separate accomplishments. Each can hold while the other two fail.

## Where the recommendations differ

| Question | Review positions | Editorial recommendation and test |
| --- | --- | --- |
| What should be shared first? | The mathematical review favors checked local linear actions. The numerical review centers the accepted calculation and its evidence. The visualization review needs a portable observation with no surviving calculation. | Keep all three independently usable. Compare a shared local-action protocol with the other designs in stage 2. Reject any design requiring a saved dataset to reconstruct a live solver, or a matrix-free action to allocate a full matrix. |
| How much should be checked? | The mathematical review wants explicit roles and based values. The numerical review notes the cost of checking every action. The visualization review shows that checking the latest revision alone misses a skipped predecessor. | Check semantic compatibility and lifetime at public boundaries. Keep fast kernels with named preconditions. Test a wrong role, a wrong base, a skipped edit and a loose iterative solve separately. Benchmark the cost before expanding wrappers. |
| What deserves early work? | The mathematical reviewer prioritizes local branch validity. The numerical reviewer challenges ordinal event selection even with perfect root detection. The visualization reviewer moves sample-only replay and interrupted work ahead of infrastructure. | Run these as small controls early. Defer shared implementations. The counterexamples below indicate which contracts can be settled independently. |

These emphases are compatible. The reviewers did not resolve how much safety the shortest call should buy, when to require an explicit branch assertion, or whether the added cost of general composition is worthwhile. The strongest objection to small specialized protocols is duplicated conversion, reporting and composition code. Measure that duplication in the two field examples before choosing.

## What changed the plan

The editor reran the following numerical and CPU geometry examples on Node 26.13.1 in the same working tree. These are small reproductions, not a general audit. The [original five probes](probes.md) remain independently runnable.

### R1 · A converged correction can land on a different regular branch

For $F(z,w)=(z-w^2)(z-w+1)$ the root through $(0,0)$ follows $z=w^2$. The other root is $z=w-1$. Their separation is $(w-1/2)^2+3/4$. No fold or collision occurs along the real segment.

```js
import { scalar, space, real, linearize } from 'kit/math/functions'
import { implicitFamily } from 'kit/math/continuation'
const F = scalar(space('z,w', 2), (z,w) => z.sub(w.square()).mul(z.sub(w).add(1)))
const A = implicitFamily(real, real, F).branch([0], [0])
const trip = A.transport([[0], [1]])
if (!trip.complete) throw Error('Incomplete path')
for (const map of [A.lift, trip.arrival.lift]) {
  const L = linearize(map, [1])
  console.log(L.value[0], L.push([1])[0])
}
```

Direct correction gave value 0 and slope 1. Transport gave value 1 and slope 2 to rounding. Both residuals are excellent. The [continuation guide](../../../kit/math/continuation/README.md) documents the limited scope of a local lift. Treat a local correction, an asserted chart evaluation and a prescribed continuation as distinct requests. Include an off-center query before promoting a branch adapter.

### R2 · An approximate Jacobian can be invertible where no real solution exists

```js
import { scalar, space, real, linearize } from 'kit/math/functions'
import { implicitFamily } from 'kit/math/continuation'
const F = scalar(space('z,w', 2), (z,w) => z.square().sub(w))
const A = implicitFamily(real, real, F).branch([1e-5], [1e-10])
for (const w of [-1e-12, 0, 1e-10]) {
  const L = linearize(A.lift, [w])
  console.log(w, L.value[0], L.push([1])[0], L.value[0]**2 - w)
}
```

At $w=-10^{-12}$ the returned slope is about 210616 with residual $6.64\times10^{-12}$. There is no real root. At zero the returned slope is about 200000, though the projection is singular. Both pass the [absolute residual threshold](../../../kit/math/continuation/implicit.ts#L59). The regular point at $10^{-10}$ gives slope 50000. The forward parametrization $w=z^2$ remains regular as a graph and has derivative zero at the origin.

Expose the point actually linearized, selection assumptions, residual and evidence of regularity. Permit an unresolved derivative. A supplied domain can settle some cases cheaply. No single numerical rank threshold can settle existence or branch identity.

### R3 · The requested first crossing can be discontinuous with every root detected

```js
import { space, scalar, formula, flow } from 'kit/math/functions'
const S = space('p,y', 2)
const f = formula(S, S, () => [0,1])
const g = scalar(S, (p,y) => y.sub(p).mul(y.sub(1)).mul(y.sub(2)))
for (const hmax of [.1, .01, .001]) {
  const P = flow(f, { hmax }).atEvent(g, { to: 3, direction: 1, minSlope: .1 })
  for (const p of [-1e-6, 0, 1e-6]) {
    const q = P.shoot([p,0])
    console.log(hmax, p, P.record([p,0]).t, q.t, q.slope, q.timeGradient[0])
  }
}
```

The launch is at $y=0$ and starting zeros are excluded. Both runs gave times $2,2,10^{-6}$ for the three parameters at every cap. At zero the selected crossing has slope 2. Its continued time is locally constant, so the reported derivative 0 is correct for that root. The first rising return jumps as a different crossing enters through the start. Its derivative does not exist there.

This differs from [P1](probes.md#P1), where different search steps miss different zeros. In P1 I also multiplied the section by $e^{-x}$, preserving the zeros and their directions. The default state-only result changed from 0.5 to 0.3. An agreed numerical history addresses consistency. Local stability of the selection, including both ends of the horizon, needs its own hypothesis.

### R4 · A differential action can fail its own pairing test

Use [the square operator](../../../experiments/math/operators/elliptic.ts) with 16 intervals, $\kappa=1+10x$, unit source, unit sensor at $(0.33,0.72)$, $\delta f=1$ and $\delta\kappa=0$.

```js
import { square, one, zero, medium } from './experiments/math/operators/elliptic.ts'
for (const tolerance of [.1, 1e-11]) {
  const U = square(16, { tolerance })
  const L = U.response([{x:.33,y:.72,weight:1}]).linearize({k:x=>1+10*x,f:one})
  const direction = { k:zero, f:one }
  const a = L.push(direction), b = medium.pair(L.pull(1), direction)
  console.log(a, b, Math.abs((a-b)/a))
}
```

At tolerance 0.1 all solves pass and the two rates differ by 9.0% relative to the forward rate. At $10^{-11}$ the relative gap is below $6\times10^{-13}$. A tolerance-stopped iterative algorithm can depend nonlinearly on its input. Check additivity, pairing and the residual of each action against an independent small reference. State which exact linear map the computation approximates.

### R5 · Three false inferences from successful stopping tests

The first two observations below describe the reviewed implementation. The [shared solver](../../../kit/math/discrete/kernels.ts) now covers them with [regression tests](../../../test/kit/laplacian.test.mjs). The eigenvalue ordering issue remains distinct.

* **Arithmetic.** In [the Laplacian study](../../../demos/laplacian/solve.ts), use the complete 16-interval square and Sine CG at tolerance $10^{-12}$. Set each interior load to $10^{-160}/256$ and the rim to zero. Squaring underflows. The reported residual is zero after zero iterations. A scaled norm using `Math.hypot` gives relative residual 1.
* **Lifetime.** On the same plan use a regular interior load of $1/256$, then pass the previous `x.subarray(0)` as the next right-hand side. The identity test misses the alias and clearing the workspace destroys the input. Against a saved copy, the relative residual is again 1. Test byte ranges and preserve the original right-hand side during verification.
* **Ordering.** Give [the block eigensolver](../../../demos/spectrum/block.ts#L116) $A=\mathrm{diag}(1,2,3,4)$, identity correction, starting block $e_2,e_3,e_4$ and request one mode. It converges at iteration zero to 2 with zero residual. The smallest eigenvalue is 1. The [spectrum notes](../spectrum.md) already warn about incomplete subspaces. Preserve that distinction in result names.

### R6 · Roles and partial differentiability constrain composition

The target of [a formula pullback](../../../kit/math/functions/formula.ts#L276) can be the very same space as the primal input. For $F(x,y)=x^2+y$, seed 1 at $(3,2)$ gives covector components $(6,1)$. The point observable $G(x,y)=xy$ composes directly and returns 6. Coefficient arithmetic is useful. A checked mathematical boundary should make the reinterpretation visible even when space identities match.

On `square(2).project(() => 1)`, at $(1/2,1/4)$ the value is $1/2$. The horizontal one-sided slopes are $+1,-1$, the vertical slope is 2 and the second derivative along $x=1/2+t^2$ at fixed height is $-2$. There is no full spatial differential. A useful observation along a path can survive. Do not infer a linear pushforward and pullback from that observation.

### R7 · A picture can agree at every vertex and give a different reading

```js
import { square } from './experiments/math/operators/elliptic.ts'
import { surface } from 'kit/math'
import { sheet } from 'kit/three'
import { Raycaster, Vector3 } from 'three-study/webgpu'
const u = square(4).project((x,y) => Number(x===.5 && y===.5))
const s = sheet(surface([0,1],[0,1],(x,y) => [x,y,u(x,y)]), {samples:[5,5]})
const ray = new Raycaster(new Vector3(.35,.35,4), new Vector3(0,0,-1))
console.log(u(.35,.35), ray.intersectObject(s)[0].point.z)
s.dispose()
```

The bilinear field gives 0.16. The piecewise affine triangle gives 0. Both readings are correct. Store the reconstruction rule and support with a portable field. A view that receives triangles alone can report the hit and decline the original field query. In a separate check, `structuredClone` of a kit `Samples` object failed on its domain callback. The [existing worker fixture](../../../test/kit/browser/worker.js) transfers numbers. A portable observation needs an explicit data representation.

### R8 · A fresh mesh revision can have stale fields or bounds

* On [half-edge example 2](../../../demos/half-edge/examples.ts), label corners by their tail vertex. Flip 0 then 20 and apply only the second [corner update](../../../demos/half-edge/changes.ts#L100). It accepts the current edit, leaving two wrong labels. An old borrowed edge-length view also changed from 0.54653 to 1 at slot zero after the first edit. Each field owner needs to know its predecessor revision or rebuild.
* On [Unwind](../../../demos/unwind/drawing.ts#L15), compute a bounding box before bending to $\pi/2$. Cast a horizontal ray inward from radius 4 at azimuth and height 2.64 using a double-sided material. I saw no hit until recomputing the box, then a hit. The reviewer saw two hits in their setup. The regression criterion is agreement with fresh bounds for the same ray and mesh. Test host-created caches as well as position buffers.

## Risks established by inspection only

[The orbit worker client](../../../demos/falling-triangles/main.ts#L169) clears its busy flag on a message. Its error handler only updates the note. Simulate A failing while B waits, then deliver a late A completion and dispose one view. Require B to complete once for the remaining view. A replacement worker needs a fresh start or checkpoint for its [resumable generator](../../../demos/falling-triangles/orbit.worker.ts).

[GPU field storage](../../../demos/torus-pde/gpu.ts#L42) can change while an observation is pending. Cancel capture during readback and advance a second view. Require no late output, no rollback of subsequent edits, an explicit incomplete sequence and successful retry. Compare copying, pinning and briefly pausing the producer. No browser, GPU or capture timing claim was verified in these reviews.

**Mathematical control still to try.** On a flat strip with $(1,v)\sim(0,-v)$, zero local frame turn around the centerline coexists with reversal of the transverse vector. Apply the seam transition or decline the global comparison. This tests the limits of an oriented local frame without requiring an atlas framework.
