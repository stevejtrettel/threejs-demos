# Writing mathematics in TypeScript

[Design index](README.md) · [Numerical methods](numerics.md) · [Drawings](geometry.md) · [Evidence](checks.md)

**Proposal.** Judge the language by how easily someone can change the mathematical question in a working example. The [mathematical core](core/README.md) turns the first set of sketches into checked declarations. Broader operations such as residual stacking and general pullbacks remain future work. The [source checks](checks.md) run against the existing repositories.

## One question, three experiments

How does a straight line in a parameter rectangle look on a saddle? Is it a geodesic? What happens if we change the metric and leave the picture of the saddle alone?

```ts
import { surface, curve, lift, inducedMetric, euclideanMetric, geodesic } from 'kit/math'

const U = [-2, 2] as const
const X = surface(U, U, (u, v) => [u, v, u * v])
const diagonal = curve([-1, 1], t => [t, t])
const parabola = lift(X, diagonal)

parabola.evaluate(0.5)    // (0.5, 0.5, 0.25)
```

```ts
const g = inducedMetric(X)
const path = geodesic(g, { start: [0, 0], velocity: [1, 1], from: 0, to: 1 })
const onSaddle = lift(X, path)
```

There is a trap here. The diagonal lies in the fixed set of the symmetry interchanging $u$ and $v$. Its image **is** a geodesic as an unparameterized curve. But the speed of $(t,t,t^2)$ is $\sqrt{2+4t^2}$. The affinely parameterized geodesic with those initial data has constant speed $\sqrt 2$. Comparing points at equal parameter values would suggest the two curves disagree.

```ts
const flat = euclideanMetric(X.domain)
const straight = geodesic(flat, { start: [0, 0], velocity: [1, 1], from: 0, to: 1 })
const shownOnSaddle = lift(X, straight)
```

With the flat metric the original parameter is affine. Now change the direction to $[1,2]$. The two metrics give visibly different paths. The same `lift` and the same drawing should work for all three experiments. A useful coordinate readout can report the curve parameter, arc length in the chosen metric and length in the display separately.

**Design consequence.** Keep the parameter domain, metric, map into space, solution and drawing individually accessible. The [existing MetricSurface](../../src/math/surfaces/MetricSurface.ts) already allows a metric and an unrelated display. Make that independence easy to express without constructing a special surface class.

### A check someone could do at the blackboard

Write $r$ for the diagonal coordinate and $t$ for the geodesic time. For the induced metric the arc length from the origin to $(r,r,r^2)$ along the positive diagonal is

$$
s(r)=\int_0^r\sqrt{2+4x^2}\,dx
=\tfrac12 r\sqrt{2+4r^2}+\tfrac12\operatorname{arsinh}(\sqrt2 r).
$$

On $0\le t\le1$ the numerical path should satisfy $u(t)=v(t)$ and $s(u(t))=\sqrt2\,t$. Test both. A solver that simply returns the straight chart line would pass the first check.

For initial velocity $(1,2)$ the equations are

$$
(\ddot u,\ddot v)=-\frac{2\dot u\dot v}{1+u^2+v^2}(v,u).
$$

Both accelerations vanish at the origin. Differentiating once gives $(u'''(0),v'''(0))=(-8,-4)$. Hence $v(t)-2u(t)=2t^3+O(t^4)$, while the flat path has $v-2u=0$ throughout. Plot that difference next to the scene. A small plot shows the departure even when the curves overlap at screen resolution.

## The nouns we need

| Object | Meaning | Author’s operation |
| --- | --- | --- |
| Domain | Admissible inputs and boundary conventions | `interval(a,b)`, `box(U,V)`, membership |
| Space | Dimension and the interpretation of stored components | Create a value or a borrowed view |
| Map | Domain, codomain and evaluation rule | Evaluate, compose, differentiate, sample |
| Scalar field | A real-valued map on a specified domain | Take a differential, restrict, measure along a path |
| Metric | A smoothly varying bilinear form with a stated signature | Pair vectors, lower an index, solve for a raised index |
| Curve | A map with one real parameter, possibly a numerical solution | Evaluate at the parameter, sample, reparameterize |
| Surface patch | A two-parameter map with a chosen chart | Evaluate partials, induce a metric, lift a chart curve |
| Path or mesh | A finite geometric approximation with connectivity | Measure, cut, draw, export |

These are capabilities. A sampled trajectory can offer interpolation over completed time intervals without claiming an analytic derivative. A triangle mesh can support a plane section without offering a global chart. A path can be drawn without an inverse arc-length function.

### How much TypeScript should the author see?

Accept ordinary tuples in formulas. Infer `Vec2`, `Vec3` or `Vec4` for fixed-length coordinate results. Provide contextual tuple types so the common callback needs no `as const`. Require an explicit output space for a runtime-sized vector or a product. Return a JavaScript number for a real scalar. Keep higher-dimensional maps useful on their own.

- `X.evaluate(u,v)` and `c.evaluate(t)` use scalar arguments. A general map takes a single value of its domain space. Internally a patch can expose the same rule to composition through a two-coordinate adapter.
- `evaluate` returns an independent value. Arithmetic such as `p.add(q)` and `p.scale(a)` leaves both inputs intact, as in `math-lib`. A drawing must copy into a Three.js vector at the boundary. Calling `add` on a Three.js vector has different ownership semantics.
- `evaluateInto(out, …)` writes to caller storage. A simple callback that returns a tuple may still allocate. Offer an in-place constructor for an author who needs to eliminate those allocations. Keep the results equivalent.
- `Vec3.view(buffer, offset)` borrows three components. A view into a live trajectory can change on the next step. An author who retains a point must get an owned copy. Test nonzero offsets and explicitly reject overlapping input/output ranges where unsupported.
- Use raw arrays in measured inner loops. The [storage comparison](checks.md) explains why both named views and flat indexing earn a place.

**Type checks worth paying for.** Reject lifting a space curve as a chart curve, passing an unstructured space to a metric operation, or treating an arbitrary vector field as a separable Hamiltonian. At runtime validate dynamic dimensions, chart identity and domain membership. Two points with two components can belong to different charts. Keep a convenient coordinate literal for one chart. Require a chart or a seed carrying it at a transition or when interpreting a pick.

## Differentiation should survive composition

The constraint algebra in `low-vertex-flat-tori/src/core/functions` is particularly valuable. A map can serve as a measurement, a coordinate change or the residual of an equation. Give all three the same composition rule.

```ts
const measured = compose(deficits, realization)
const residual = stack(measured, pinnedLengths)
const energy = leastSquares(residual)
```

Here both residual blocks take the same input and already subtract their respective targets. Keep target values outside the underlying measurements. Provide a way to scale residuals explicitly when they have different units. For $F:\mathbb R^n\to\mathbb R^k$, store a dense Jacobian by rows, with output coordinate first. Then

$$
D(g\circ f)_x=Dg_{f(x)}Df_x,\qquad
d\left(\tfrac12\|F\|^2\right)_x=F(x)^T DF_x.
$$

Allow an implementation to provide `push(x,v)` for $Df_x v$ and `pull(x,α)` for $α Df_x$ without materializing a giant matrix. Start with dense derivatives and chain rules. A chart change pushes a tangent and pulls a covector. An inverse map is separate data. A projection can lose information.

For a parameterized patch, request first derivatives to form tangents and the metric. Request second derivatives only for a measurement that needs them. A supplied normal field alone cannot recover the metric. Let a local evaluation share the partials between the normal, area and metric without keeping a global cache keyed by floating-point coordinates.

### Differential and gradient

```ts
const f = scalarField(X.domain, (u, v) => u + v)
const df = differential(f)
const grad = gradient(f, g)
```

The differential acts on a velocity. The gradient is the vector satisfying $g(\operatorname{grad} f,w)=df(w)$. For $g=\mathrm{diag}(4,1)$ these coordinates are $(1,1)$ and $(1/4,1)$. This metric is flat. An identity-matrix shortcut is valid only when the matrix really is the identity in the working coordinates. Narrow the meaning of `math-lib`’s `isFlat` optimization accordingly.

Use the explicit metric form for a field on a plain domain. Preserve `gradient(f)` as shorthand when the field’s domain already specifies a Riemannian metric. Keep `d` for the exterior derivative of forms, with `d(f)` agreeing with `differential(f)`. The [existing FromGradient](../../src/math/forms/FromGradient.ts) actually computes partials. Name the result after the covector it returns.

## Conventions an author should be able to look up

| Question | Default |
| --- | --- |
| Which normal? | $X_u\times X_v$ normalized. Reversal flips the signed mean curvature and normal curvature. |
| Which sign of curvature? | Shape operator $-dN$. An outward sphere of radius $R$ has $H=-1/R$ and $K=1/R^2$. At an umbilic report curvature and leave the distinguished directions undefined. |
| Which basis? | Record the basis of each form. Use chart coordinates for both fundamental forms by default. Label components in an orthonormal frame explicitly. |
| Which units? | Radians and the author’s own problem units. Display scaling, vertical axis, camera and formatting belong to the drawing or view. |
| Which time? | Curves retain their supplied parameter. A trajectory records the time used by its solution. A playback clock maps presentation time to that parameter. |

A point in a chart carries more information than its displayed position. On a self-intersection, two seeds can share one position. Follow the selected sheet through a deformation by retaining its chart coordinates. The [drawing design](geometry.md) spells out how to do this.

## Decisions to defer

Use ordinary TypeScript functions first. A symbolic expression system, a general tensor package, arbitrary precision and automatic differentiation can each be useful. None is required to compose analytic derivatives with numerical ones. Give a new method a place when a concrete example wins on clarity, accuracy or execution cost.

**First review test.** Give another mathematician the saddle script. Ask them to change the metric, color by $K$, and compare two paths by arc length. If the solution requires studying the renderer, buffer layout or parameter scheduler, revise the interface.
