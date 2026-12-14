# Behavior and numerical conventions

[Core overview](README.md) · [Declarations](math.d.ts) · [Examples](examples.ts) · [General numerical policy](../numerics.md)

These are proposed, testable rules for the first implementation. The two experiments below use the existing sibling checkout of `math-lib@f865b37`. Run each independently via `node --input-type=module` from the repository root. The proposed library will carry its own tests.

## Coordinates and ownership

Keep the two familiar ways of writing a map. `X.evaluate(u,v)` uses scalars and `F.evaluate(q)` takes a space value. `asMap(X)` adapts between them and preserves the chart membership test. `compose(g,f)` evaluates $g(f(x))$. A composed Jacobian uses the chain rule, $Dg_{f(x)}Df_x$, with output components indexing rows. `lift(X,c)` preserves the curve parameter, including physical time for a trajectory.

When `X` is a patch, `compose(F,X)` returns a patch on exactly `X.domain` with target `F.target`. This way projection preserves coordinate curves, picks and derivative information. For a first derivative apply $DF$ to each partial separately. For a mixed second derivative one also needs $D^2F[X_u,X_v]$ in addition to $DF\,X_{uv}$. If that information is missing, difference the composed map and report the numerical source.

| Operation | Storage and lifetime |
| --- | --- |
| `R3.create()` | Owned zero vector. In `math-lib`, `Space.create()` returns a buffer. Keep that difference inside a migration adapter. |
| `R3.view(buffer, offset)` | Borrows three consecutive doubles. Offset counts elements relative to this typed array. Check integer bounds even for a subarray. Never retarget a view handed to the author. |
| `R3.copy(v)`, `v.add(w)`, `v.scale(a)` | Independent values. Named component assignment changes only the target and its aliases. |
| `evaluate(…)` | Returns an independent result even if a callback returns a reused view. Tuple callbacks can allocate. No global scratch object escapes. |
| `evaluateInto(out, …)` | Overwrites every component on success. Validates shape before writing. Reject unsupported input/output aliasing, including overlapping views of one buffer. On evaluation failure treat `out` as unspecified. |
| `patchInto(D,R3,write)` | The writer receives borrowed storage. It must fill all components and retain none. Test full writes with a poisoned output buffer. |
| `product({position:R3, momentum:R3})` | The named fields are views into a single six-component record. Copying the record copies its values. Validate field names against reserved view members and record field order when serializing. |

The typed buffer remains writable even when its property is `readonly`. A const reference does not imply immutable contents. Keep private workspace per active run. Recursive calls to a map must use separate scratch or fail explicitly before corrupting the outer calculation.

**Tuple inference has a runtime limit.** A short `curve(I, t => [t,t])` infers `Curve<Vec2>` at compile time. JavaScript cannot recover that tuple length from a type parameter. Do not evaluate the callback while constructing the curve. A free curve can omit `codomain`. Check its arity on evaluation and reject changes. Use `curve(I,R2,fn)` or `chartCurve` when a consumer needs the target before the first sample. A `surface` always targets `R3`. Use `patch` for a different target.

## Chart identity and the endpoints of an interval

- `interval(a,b)` requires finite, increasing endpoints. Membership is closed. An ordinary chart adds two intervals and an optional predicate. Check rectangle membership before calling the predicate. A point where the predicate fails is outside.
- A chart has stable identity within a model. `withMetric(g)` retains the identity of `g.domain`. A human label has no role in equality. Rebuild shared chart references when restoring a recipe.
- Check identity when combining a metric with a field, a path carrying chart information with a patch, or a grid plan with a patch. Reject mismatches before iterating. Raw pairs and unbound coordinate curves are interpreted in the supplied chart. At a chart transition push velocities by the transition Jacobian.
- Use the [sampling convention](../geometry.md#counts-orientation-and-seams) with $u$ fastest. A joined grid axis controls connectivity. Mathematical permission to evaluate through a seam needs a chart identification. Keep these choices independent.

**Periodic coordinates.** A chart with `periodic: [true, false]` represents a translation by the first interval's length in the coordinate cover. Both flags default to false. On periodic axes `contains` accepts any finite coordinate subject to the optional predicate. `representative` reduces it to $[a,b)$, including negative inputs and the exact upper endpoint. Check ordinary axes, then apply the predicate on the representative. Evaluating a chart function uses this representative. The author asserts that the function and its needed derivatives match across identified edges. Shifted or twisted joins need separate transition data.

Keep a trajectory's positions unwrapped at RK stages, in stored states, during interpolation and in `path.evaluate(t)`. Evaluate metric and field callbacks at representatives. Centered differences across periodic seams use neighbors on the cover and the original step. At a cut in the square drawing, split the path into runs using the unwrapped coordinates. Grid joining defaults to false independently, so the same problem can feed a cut and a closed drawing. The [torus example](authoring.md#one-torus-three-pictures) tests the distinction.

```js
import { interval } from '../math-lib/src/math/domains/index.ts'
const I = interval(0, 0.1)
const last = I.sample(12).at(-1)
console.log(last, I.contains(last)) // 0.10000000000000002 false
```

The existing interval sampler computes the final point by multiplication. Set the first and last samples directly to `a` and `b` on an unjoined axis. On a joined axis use `n` distinct points and omit `b`. Reject a resolution if distinct coordinates cannot be represented. Do not loosen the membership test for the whole domain.

For `nu` by `nv` samples of dimension `d`, `k = i + nu*j` and the first output component is `values[d*k]`. Validate exact buffer lengths `nu*nv*d` and `nu*nv` and nonoverlap before use. Store one validity byte per point, 1 for valid and 0 otherwise. Keep issues by point index. Write finite zero placeholders at invalid points. A float32 cast can overflow even when the double is finite, so check after conversion too. Exclude affected cells downstream. Rerunning `sampleInto` replaces the previous buffer contents. Keep a copy for a retained comparison.

## Metrics, derivatives and orientation

On a two-dimensional chart store symmetric forms as `[uu, uv, vv]`. The middle entry is the matrix coefficient $F$ in $E\,du^2+2F\,du\,dv+G\,dv^2$. Check positive definiteness for a Riemannian metric. Indefinite metrics used in relativity need a separate contract for signature, causal class and raising indices.

```js
import { Matrix } from '../math-lib/src/math/linalg/index.ts'
import { vec2Space, Vec2 } from '../math-lib/src/math/spaces/index.ts'
import { constantMetric } from '../math-lib/src/math/riemannian/index.ts'
const A = Matrix.fromRows([[4,0],[0,1]])
const g = constantMetric(vec2Space(), A)
const p = new Vec2(0,0), e = new Vec2(1,0)
const alpha = new Vec2(0,0), v = new Vec2(0,0)
for (const x of [4,9]) {
  A.set(0,0,x)
  g.lower(alpha,p,e)
  g.raise(v,p,alpha)
  console.log(x,alpha.x,v.x) // 4 4 1, then 9 9 2.25
}
```

The existing constant metric reads the original matrix for lowering and a cached Cholesky factor for raising. Mutating the matrix puts them out of sync. **Copy constant coefficients once before factorization.** Keep both private. The new result should be 1 in both trials. For a genuinely changing metric publish a fresh metric and factorization at the same revision.

### Derivative policy for the first build

1. Accept supplied first and second partials independently. Differentiate a composed map by the chain rule when possible. For the first release, difference the original map directly for missing orders. Keep steps and stencils with the result. A supplied normal can orient a drawing at a pole but cannot justify inverting a singular first form.
2. For smooth interior points use centered second-order stencils. With double precision $\epsilon$, start at $h_i=\epsilon^{1/3}s_i$ for first derivatives and $\epsilon^{1/4}s_i$ for second derivatives. For a bounded axis start with $s_i=b_i-a_i$. Use the requested steps when supplied. These are starting guesses. Check representability, validity of the entire stencil and refinement. Report a failed stencil if unsupported.
3. At an endpoint use the forward first derivative with coefficients $(-3,4,-1)/(2h)$ and forward second derivative $(2,-5,4,-1)/h^2$, mirrored with the appropriate sign at the other end. For the mixed derivative take the tensor product of the two first-derivative stencils. With `boundary: 'reject'` require centered stencils. Never sample outside a chart to complete a stencil. Known internal cuts need explicit side information or rejection.
4. Use $N=(X_u\times X_v)/\|X_u\times X_v\|$. The signed shape operator is $-dN$. Form the metric $I=J^TJ$ and the chart second form $II_{ij}=\langle X_{ij},N\rangle$. Compute $K=\det(II)/\det(I)$ and $H=\tfrac12\operatorname{tr}(I^{-1}II)$. A supplied normal must agree with the chart orientation on regular points. Swapping the chart axes reverses $H$.
5. For induced metrics retain access to the immersion. Compute the geodesic coefficients by solving $g_{k\ell}\Gamma^\ell_{ij}=\langle X_k,X_{ij}\rangle$. This also works in $\mathbb R^4$. For a standalone metric use the Levi-Civita formula with derivatives of the metric. Keep `gaussianCurvature(g)` intrinsic. In dimension three an induced metric can use the Gauss equation above. For a general metric use the metric and its first and second derivatives. Avoid blindly nesting finite differences of finite differences.

## A successful trace has a precise meaning

This section describes a `ChartPath` on one chart. The [trajectory proposal](../trajectory/README.md) separates a general retained state history from its projections. The RK4 and Hermite convention below belongs to this particular chart prototype. DOP853 retains its own interpolation in the proposed recorder.

`integralCurve(V, options)` solves $q'=V(q)$ for a static autonomous field. `geodesic(g, options)` solves a second-order initial value problem. They share the trajectory and report types. An integral curve takes its initial derivative from the field and rejects an explicit velocity. At accepted endpoints retain the field value for interpolation and count the extra evaluations. `traceIntegralCurve` has the same early-stop behavior as `traceGeodesic`.

`graph(f)` constructs $(u,v,f(u,v))$ on the original chart. Use a supplied differential for its first partials, preserving provenance. `gradient(f,g).scale(-1)` gives the negative gradient on that chart. Scaling returns a new field. Scaling a rendered object leaves the integration unchanged.

Initial data are specified at `from`. Velocity is $dq/dt$ and keeps its magnitude. To integrate backward, choose `to < from` and keep the initial derivative with respect to increasing time. A retained path has an increasing interval even on a backward run. Its report preserves traversal order.

For the first geodesic example use classical RK4 on $(q,\dot q)$ with a positive step magnitude and signed time increments. Propose 256 equal steps across the requested interval when a step is omitted. Record the actual choice. Permit a short last step for this method. Reject zero duration, invalid options and unrepresentable progress. Count accepted steps and right-hand-side evaluations separately. Use cubic Hermite interpolation of positions with the stored velocities as derivatives. `velocity(t)` differentiates that same interpolant. A trajectory is defined only across its accepted interval.

- `geodesic` requires completion. It raises a mathematical error on early termination. Use `traceGeodesic` to inspect a stop. An invalid stage stops the prototype at the last accepted state. A partial curve requires at least one accepted step. Record the attempted coordinates and last accepted time separately. An exact boundary intersection needs a dedicated event calculation.
- `attempt` captures classified mathematical problems. Invalid constructor options, wrong shapes, mismatched charts and unexpected exceptions in user callbacks propagate. During sampling, catch only classified problems. On failure of a whole update, never publish a partly refreshed buffer as current.
- A rectangular membership test at RK stages cannot prove a path avoided a narrow hole between them. Check queried points too. Where crossing matters use the [event policy](../numerics.md#time-stops-and-events). Keep the integration step independent of drawing resolution and frame rate.

## Acceptance cases

| Check | Reference and deliberate failure |
| --- | --- |
| Saddle | Compare the two paths by [arc length](../language.md#a-check-someone-could-do-at-the-blackboard). A straight chart line alone passes the symmetry check. |
| Skew coordinates | $X=(2u+v,v,uv)$ at zero gives $I=(4,2,2)$, $K=-1/4$, $H=-1/2$. Reverse the axes and check both curvatures. |
| Clifford torus | $E=G=1/2$ upstairs. At $v=\pm\pi/2$ the projected values are $3\pm 2\sqrt2$. Using the projected metric must fail the upstairs test. |
| Cylinder family | Check `k = 0, 1e-10, 1`. Verify old snapshots, one shared solve, and zero new solves on a bend with the independent metric. |
| Storage | Sentinel values before and after an offset view survive. Mutation of a retained result leaves the next evaluation unchanged. Repeat both guard experiments above. |
| Grid | Check the [asymmetric sample](../checks.md#metric-and-storage), invalid samples, float32 overflow, and [open and joined cylinders](../checks.md#connectivity-and-cuts). |
| Solver | Verify signed time, a stopped first step, reversal, and endpoint refinement. Halve the step on a smooth nontrivial case. Look for fourth-order endpoint convergence before derivative or roundoff errors dominate. |

Test analytic and numerical derivatives separately. Start the regular unit-scale checks with absolute error $10^{-12}$ for analytic substitutions and $10^{-7}$ for first differences. Justify tolerances for each new case by conditioning and a step study. Keep narrow diagnostics for invalid and ill-conditioned cases. The [wider numerical design](../numerics.md) covers independent references, adaptive methods and physical time.
