# Two clocks on a saddle

[Study model](../../demos/saddle-geodesic/model.ts) · [Diagrams](../../demos/saddle-geodesic/main.ts) · [Numerical comparison](../../demos/saddle-geodesic/check.mjs) · [Regression tests](../../test/kit/saddle-geodesic.test.mjs)

Run `npm run dev` and choose **saddle-geodesic**. Leave the initial velocity at $(1,1)$. Switch from equal time to equal arc length. Now launch with $(1,2)$ and repeat. Finally change the metric to flat, keeping the same surface for display.

The teal dot follows an affinely parametrized geodesic. The orange ring follows a straight chart line with the same initial velocity. Both start at the origin. The left diagram displays their coordinates and the right diagram projects their lifts to $X(u,v)=(u,v,uv)$. The table measures length in the selected metric. A distance read off the screen depends on the projection.

## Authoring a geodesic

The numerical question requires a connection. Here the chart is named and the initial tangent carries its point. Constructing the problem takes no integration steps.

```ts
import { lift, surface } from 'kit/math'
import { chartOn, space, tangent } from 'kit/math/functions'
import { dop853, geodesicProblem, requireComplete, solve, type Connection } from 'kit/math/problems'

const D = chartOn(space('u,v',2), [-3,3], [-3,3])
const connection: Connection = {
  chart: D,
  christoffel(u,v) {
    const d = 1 + u*u + v*v
    return [[0,0], [v/d,u/d], [0,0]]
  },
}
const initial = tangent(D.point([0,0]), [1,2])
const problem = geodesicProblem(connection, { initial, time:[0,1] })
const run = solve(problem, dop853({ rtol:1e-12, atol:1e-13, hmax:.1 }))
const { curve } = requireComplete(run)

const plane = surface(D,(u,v) => [u,v,0])
const saddle = surface(D,(u,v) => [u,v,u*v])
const inChart = lift(plane,curve)
const inSpace = lift(saddle,curve)
const midpoint = inSpace.evaluate(.5)
```

The callbacks above only supply values. The [working model](../../demos/saddle-geodesic/model.ts) also defines an immersion by formula so the independent frame calculation can use its derivatives. It supplies the flat metric separately. Switching the clock or scrubbing the slider queries the retained trajectory. Changing the launch or metric integrates once for both views. The chart line is known analytically.

## Which path is straight?

The first fundamental form is $du^2+dv^2+(v\,du+u\,dv)^2$. Projecting $X_{uv}=(0,0,1)$ onto the tangent plane gives coefficients $(v,u)/(1+u^2+v^2)$. The pure second derivatives vanish. The returned Christoffel vectors use the order $uu,uv,vv$, so the mixed term contributes twice.

$$
(\ddot u,\ddot v)=-\frac{2\dot u\dot v}{1+u^2+v^2}(v,u).
$$

For launch $(1,b)$ the constant speed is $c=\sqrt{1+b^2}$. Along the lifted chart line $(r,br,br^2)$ the accumulated length is

$$
S_b(r)=\int_0^r\sqrt{c^2+4b^2x^2}\,dx
=\frac r2\sqrt{c^2+4b^2r^2}
+\frac{c^2}{4b}\operatorname{arsinh}(2br/c).
$$

For equal time use $r=t$. For equal distance solve $S_b(r)=ct$ by bisection on $[0,t]$. Reflection across $u=v$ fixes the diagonal and preserves the induced metric. Uniqueness keeps the $(1,1)$ geodesic on that diagonal, giving the independent clock $S_1(u(t))=\sqrt2\,t$.

For $(1,2)$ the equation gives $u'''(0)=-8$ and $v'''(0)=-4$. Central symmetry makes the solution odd. Hence $v-2u=2t^3+O(t^5)$. A straight chart line would give zero, even after reparametrization. The flat control has zero Christoffel symbols, so both clocks coincide for either launch while the lift stays on the saddle.

## Reproducing the measurements

Run `node demos/saddle-geodesic/check.mjs` for the table and `node --test test/kit/saddle-geodesic.test.mjs` for the assertions. These measurements use Float64 in Node 26.13.1. The frame method uses unit speed and a transported angle on the formula immersion. It shares DOP853 with the affine calculation, so the exact clock and cubic coefficient provide separate checks on the integrator.

| Metric | Launch | Accepted steps | Retained numeric bytes | Chart gap at equal time | Chart gap at equal length |
| --- | --- | ---: | ---: | ---: | ---: |
| Induced | (1,1) | 16 | 4640 | 0.234159 | 9.1 × 10⁻¹⁴ |
| Induced | (1,2) | 22 | 6368 | 0.452410 | 0.310833 |
| Flat | (1,1) | 12 | 3488 | < 10⁻¹⁴ | < 10⁻¹⁴ |
| Flat | (1,2) | 12 | 3488 | < 10⁻¹⁴ | < 10⁻¹⁴ |

Gaps are Euclidean separations in chart coordinates at the final comparison, $t=1$. Across 101 times the largest disagreement in position between the two integrations was below $1.3\times10^{-12}$ and the diagonal clock residual was below $1.5\times10^{-12}$. These are observed errors. The regression tolerance of $2\times10^{-10}$ allows for step variations and dense interpolation. For $0.001\le t\le0.04$ the sampled cubic coefficient differs from 2 by less than $7t^2$. At $t=0.001$ the signal is approximately $2\times10^{-9}$. Continuing to smaller times eventually amplifies subtraction and integration errors.

## What a run promises

* The first release of `kit/math/problems` handles two-dimensional symmetric chart connections. The connection callback must stay stable throughout a calculation. Supply either a tangent in the bound coordinate space or raw `point` and `velocity` pairs in the connection's own coordinates. The trajectory stores $(u,v,\dot u,\dot v)$ in the supplied time variable. Its evaluations never call the connection again.
* `time` lists launch and final time in travel order. For an expected edge crossing, provide a smaller `bounds` rectangle inside the integration chart. Internal stages, including dense interpolation stages, need coverage beyond the edge. A detected early exit yields `kind: 'partial'` with `prefix.curve`, `coverage` and `report.edge`. A step budget can also stop the run. A classified stage failure returns `kind: 'failed'` without a usable path. Programming errors propagate. `requireComplete` throws with the run as its cause for either incomplete outcome.
* The metric factor alone suffices for `arcLength`. With an oriented frame connection, `transportAlong` records length and parallel turn in the original parameter, even across stationary intervals. The older `parallelGuide` and `g.transport` also invert length and require regular guides. A zero-speed interval makes that inverse ambiguous. Numerical stage checks cannot certify regularity everywhere.
