# Five small probes of the original contracts

**Implementation update.** These are the pre-change observations. See the [build record](../design.md#build). For P1, [record a joint shot](../../../kit/math/functions/README.md#which-crossing) to share the detected crossing across a trajectory and its derivative. Independent solves can still disagree. P2 now converges on both backends. P3 and P4 now throw on overlap and incompatible coordinate spaces respectively. P5 deliberately violates the [stable capture requirement](../../../kit/README.md#supply-a-metric-independently-of-the-drawing) and still illustrates why it matters.

[Plan](README.md) · [Decisions](decisions.md) · [Review brief](handoff.md)

These are observations from the working tree on Node 26.13.1. They test boundaries between modules. P1 concerns detection limits, P2 a backend discrepancy, P3 an ambiguous buffer precondition, P4 an author assertion and P5 a mutable capture. The appropriate responses can differ.

The blocks below are independent. Run each from the repository root with `node --input-type=module` on standard input. They use the local kit, change no source files and depend on no sibling projects. P2 imports module text emitted from a fixed local formula in memory.

<a id="P1"></a>
## P1 · A value and its linearization select different crossings

```js
import { formula, scalar, space, flow, evaluate, linearize } from 'kit/math/functions'
const S = space('x,y', 2)
const f = formula(S, S, (x, y) => [1, y.mul(-30)])
const g = scalar(S, x => x.sub(.3).mul(x.sub(.4)).mul(x.sub(.5)))
for (const hmax of [Infinity, .005]) {
  const P = flow(f, { hmax }).atEvent(g, { to: 1, direction: 1 })
  console.log(hmax, evaluate(P, [0,0])[0], linearize(P, [0,0]).value[0],
              P.record([0,0]).t)
}
```

The exact solution is $(t,0)$. The increasing crossings are 0.3 and 0.5. Both slopes are 0.02. At the default step cap I observed 0.5, 0.3, 0.5 to rounding. At 0.005 all three gave 0.3. Consequently the derivative of the returned second component with respect to initial $y$ would be $e^{-9}$ or $e^{-15}$ depending on which event is selected.

The [augmented solve](../../../kit/math/functions/flow.ts#L159) and state-only solve can choose different steps. The [detector](../../../kit/math/integrate/events.ts) can miss several roots in one step. The [working guide](../../../kit/math/functions/README.md) already limits occurrence to detected matches. Refinement repairs this example. It supplies no general proof of completeness. Decide when a return map can safely expose ordinary function composition.

<a id="P2"></a>
## P2 · Backend selection changes Newton backtracking

```js
import { scalar, real, prepare, emit } from 'kit/math/functions'
import { newton, Matrix } from 'kit/math'
const f = scalar(real, x => x.log())
const generated = await import('data:text/javascript,' + encodeURIComponent(emit(f)))
for (const run of [prepare(f), generated.default]) {
  try {
    const result = newton(x => {
      const residual = new Float64Array(1)
      run(x, residual)
      return { residual, jacobian: new Matrix(1,1).set(0,0,1/x[0]) }
    }, [3], { backtracking: true })
    console.log(result.status, result.x.data[0], result.invalidTrials)
  } catch (e) { console.log(e.name, e.message) }
}
```

The first full step $3-3\log 3$ is negative. I observed convergence to 1 with one invalid trial for the interpreter, and `RangeError: Nonfinite expression` for emitted code. [The two kernels](../../../kit/math/functions/execute.ts) classify the same error differently. [Trial handling](../../../kit/math/linear/system.ts#L34) only recovers from classified errors. Preserve the distinction between an invalid trial and a programmer error when comparing remedies.

<a id="P3"></a>
## P3 · Output overwrites a seed

```js
import { linearize, real, scalar, numerical, partial } from 'kit/math/functions'
const f = scalar(real, x => x.square())
for (const map of [f, numerical(f)]) {
  const L = linearize(partial(map, 0), [3])
  const v = Float64Array.of(1)
  console.log(L.push(v)[0], L.push(v, v)[0])
}
```

I observed 2 and 2 through the symbolic route, 2 and 0 through the numerical route. [The numerical partial](../../../kit/math/functions/partial.ts#L71) clears the output. Separate storage is already recommended for custom rules. Decide whether to support or reject aliases at the checked boundary. Also test partially overlapping subarrays, disjoint subarrays on a shared buffer and offsets.

<a id="P4"></a>
## P4 · Binding coordinates can bypass a composition check

```js
import { chart, lift } from 'kit/math'
import { formula, space, real, chartPathFromFormula, surfaceFromFormula, compose }
  from 'kit/math/functions'
const D = chart([-2,2], [-2,2])
const a = space('longitude, latitude', 2), b = space('latitude, longitude', 2)
const X = formula(a, space('ambient', 3), (x,y) => [x,y,x.mul(y)])
const c = formula(real, b, t => [t,0])
try { compose(X, c) } catch (e) { console.log(e.message) }
const path = chartPathFromFormula([0,1], D, c)
console.log(lift(surfaceFromFormula(D, X), path).evaluate(.5).buffer)
```

Direct composition rejected the intermediate spaces. The adapters gave $(0.5,0,0)$. An intentional coordinate swap would give $(0,0.5,0)$. Decide whether attaching to the domain already constitutes a sufficiently clear assertion. A type checker cannot infer a convention from arithmetic.

<a id="P5"></a>
## P5 · What survives a mutable capture?

```js
import { chart, metric } from 'kit/math'
let A = 1
const g = metric(chart([-2,2],[-2,2]),
  () => ({ A, B: 0, C: 1, omegaU: 0, omegaV: 0, K: 0 }))
const path = g.geodesic([0,0], 0, 1).curve
console.log(path.at(.5))
A = 2
console.log(path.at(.5))
```

The point stayed near $(0.5,0)$ and the velocity changed from $(1,0)$ to $(0.5,0)$. [The path](../../../kit/math/metric.ts#L64) retains coordinates and angle, then reconstructs the velocity from the supplied frame. This example deliberately violates a stable-capture assumption. Decide which static callbacks require that assumption and which live constructions promise independent retained answers.
