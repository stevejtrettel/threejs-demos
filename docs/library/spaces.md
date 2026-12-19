# Differentiation on a curved space

The [working kit guide](../../kit/math/functions/README.md#points-tangents-and-covectors) and [typed example](../../test/kit/types/based.ts) show the implemented subset. The experiment below uses equality of local coordinates within one chart. The kit requires the same point handle. It keeps the existing formula and numerical map APIs for the underlying calculation.

[Authoring examples](../../experiments/math/spaces/examples.ts) · [Checks](../../experiments/math/spaces/spaces.test.mjs) · [Functions as values](operators.md) · [Coordinate AD](function-design.md)

[Follow-up on implicitly defined spaces](linkages.md) tests constrained linkages and a second-order obstruction.

**Keep linearization, add the base point, make the geometry a separate choice.** The same push and pull that work for a PDE solution work in a local chart. A metric can then convert a differential into a gradient. It can also supply a Levi-Civita connection when an author asks for a Hessian or geodesic. The coordinate formula compiler can generate the equations of motion from this geometry.

This is a runnable study with two-dimensional charts. The public kit API is unchanged.

## A second derivative that changes sign

Take height on the unit sphere. Write longitude and latitude as (u,v), and introduce another chart by (u,v) = (a,b+a²). At (0,π/6) the Jacobian of this change of coordinates is the identity. Launch in the direction (1,1). What is the second derivative of height?

| Curve with that initial velocity | Height along it | Second derivative at zero |
| --- | --- | ---: |
| Straight in (u,v) | sin(π/6 + t) | −0.5 |
| Straight in (a,b) | sin(π/6 + t + t²) | √3 − 0.5 ≈ +1.232 |
| Great circle in either chart | ½ cos(st) + √3 sin(st)/(2s), with s² = 7/4 | −0.875 |

All three have the same initial height and first derivative. The coordinate lines have different accelerations. The geodesic uses the same affine parameter and initial velocity in both charts. The tests compare the Taylor expansions in both charts to the exact great circle, including the ambient position, through order six.

The complete 2-jet contains both first and second partials. Under a change of variables ψ, the second partials acquire the term df · D²ψ. At a critical point this term vanishes. Away from one, extracting a bilinear Hessian requires a connection. A direction alone does not specify the acceleration of a path.

## What the author writes

From the [sphere example](../../experiments/math/spaces/examples.ts), using the [chart adapter](../../experiments/math/spaces/chart.ts) and [metric operations](../../experiments/math/spaces/metric.ts)

```ts
const { U, W, transition, height, bentHeight, round, bentRound } = sphere()
const p = W.point(0, Math.PI / 6)
const v = p.tangent(1, 1)
const L = transition.linearize(p)
const q = L.value
const w = L.push(v)

const dh = field(U, height).linearize(q).pull(1)
const rate = pairing(dh, w)
const sameRate = pairing(L.pull(dh), v)
const gradient = bentRound.at(p).raise(L.pull(dh))

const H = round.hessian(height)(q)
const second = pairing(H(w), w)        // -0.875
const path = bentRound.series(6)(v)
const j = path.observe(bentHeight)
j.partial(2)                          // [-0.875] up to rounding
j.atOffset([0.1])                     // Taylor approximation along this path
```

- **Point and chart.** A tangent or covector carries its point. TypeScript distinguishes the two. Runtime checks require the same chart instance and exactly equal local coordinates. Independently evaluating the same map can produce a usable seed. Distinct local sheets can share display coordinates. Approximate equality and periodic equivalence would require an explicit identification.
- **Map and field.** A change of coordinates is an ordinary map. Its linearization takes tangents forward and covectors back. The checked adapters compose using the [existing operator experiment](../../experiments/math/operators/operator.ts). Inside a valid coordinate patch, composing formulas directly lets the compiler fuse them. A fused arithmetic formula does not test intermediate chart membership.
- **Metric.** For the field u+v at latitude π/3, df has components (1,1). On the same parameter patch the Euclidean gradient is (1,1) and the round gradient is (4,1). Either can be drawn on the same sphere. Even where an induced metric loses rank, a scalar function of chart coordinates may still be differentiable.
- **Hessian.** The result H(w) is a covector. Its pairing with z is symmetric in w and z. Raising the output gives a tangent-valued operator. Internally the calculation subtracts Γᵏᵢⱼ ∂ₖf from the raw second partials. The sphere identity Hess(height) = −height · g checks mixed terms away from the origin of the bent chart.
- **Taylor expansion.** The usual kit jet gives mixed derivatives in a chart. The series above gives one ordinary jet of a measurement along a specified curve. It can be reused for more observations. It does not recover all mixed terms or give a truncation error bound.

The distinction between velocity and acceleration also affects simulation. To transform an entire evolving state, form the tangent map (q,v) ↦ (ψ(q),Dψ(q)v) with `action(change,'push',true)`, then push the right-hand side through its linearization. Applying just Dψ to acceleration misses 2(da/dt)² in the latitude component. The tests verify both the discrepancy and the corrected equation.

## From geometry to the double pendulum

The [existing demo](../../demos/double-pendulum/flow.ts) uses two unit rods, unit masses, unit gravity and absolute angles from the downward vertical. Take the two bob positions, multiply each by the square root of its mass, and concatenate them into a map X to four-dimensional Euclidean space. Its induced metric is the mass matrix. With potential energy V the last two lines of the model are

```ts
const kinetic = induced(U, positions)
const dynamics = kinetic.flow(potential)
```

Omit the potential to obtain the geodesic equation. The same AD machinery differentiates the metric, builds the connection coefficients, and generates the formula for the first-order system. In coordinates it solves

$$
g_{ij} \ddot q^j = -\Gamma_{i,jk}\dot q^j\dot q^k - \partial_i V,
\qquad
\Gamma_{i,jk} = (\partial_j g_{ik}+\partial_k g_{ij}-\partial_i g_{jk})/2.
$$

The scalar field, its differential and the mass matrix remain separately accessible. A changed potential leaves the kinetic metric alone. For the series, each known acceleration coefficient of degree j determines the position coefficient of degree j+2 by division by (j+1)(j+2). The prototype replays the path arithmetic at each degree. This is useful for low orders.

The generated formula and emitted JavaScript agree with an independent CPU transcription of the shader at 128 states. For three mass choices the energy differential applied to the vector field vanishes to numerical precision at the tested states. This checks the continuous dynamics. A time stepper can still drift in energy.

### Cost in a tight CPU loop

One run on Darwin arm64, Node 26.13.1. Medians of seven runs of 50,000 calls after two warmups, varying the first angle, consuming output and reusing buffers. Construction and module import are excluded.

| Work per call | Handwritten JS | Formula interpreter | Emitted JS |
| --- | ---: | ---: | ---: |
| Pendulum right-hand side | 14.8 ns | 627 ns | 32.0 ns |
| Right-hand side and one variation | — | 1,477 ns | 51.7 ns |

The handwritten implementation uses a short trigonometric identity and skips finite checks. The derived field has 108 nodes and emits about 10 KB. The augmented field has 250 nodes and emits about 24 KB. The direct formula wins here. Compilation removed most of the interpreter cost and left the dynamics available for further differentiation. These timings do not measure the GPU shader, an integration step or browser performance.

## What to carry forward

1. Keep points and tangent and cotangent values distinct at the authoring boundary. Preserve flat buffers for repeated evaluation. Keep the same composition and pairing laws as the operator study.
2. Let an author choose the metric independently of the display. Provide an explicit induced metric as a convenient construction. Keep a coordinate jet and an expansion along a geodesic as separate requests.
3. Treat a chart transition as a map with a stated overlap. The experiment checks membership at evaluation and rejects singular, indefinite or poorly scaled local metrics with a pivot heuristic. The raw flow formula assumes regular coordinates. It has no automatic chart switching, global atlas, general constrained solver or indefinite metric support.
4. A useful next test is a constrained linkage represented directly by equations. At a failing coordinate minor, compare the same observable in another valid chart. At a genuinely singular configuration ask which derivatives still exist on each branch.

[ManifoldsBase's tangent and cotangent spaces](https://juliamanifolds.github.io/ManifoldsBase.jl/dev/metamanifolds/) informed the base-point checks. [Manopt's derivative checks](https://www.manopt.org/tools.html) and the [discussion of second-order retractions in Manopt.jl](https://manoptjl.org/dev/helpers/checks/) motivated the independent geodesic comparison.

Run from the repository root

```sh
node_modules/.bin/tsc -p experiments/math/spaces
node --test experiments/math/spaces/*.test.mjs
node experiments/math/spaces/measure.mjs
```
