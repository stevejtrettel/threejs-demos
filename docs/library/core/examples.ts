// Compile-only review examples. No kit runtime exists yet.
// From the repository root run ./node_modules/.bin/tsc -p docs/library/core
import {
  R2, R3, R4, Vec2, Vec3, Vec4, asMap, attempt, chart, chartCurve, compose,
  curve, differential, geodesic, gradient, grid, inducedMetric, jacobian,
  lift, lower, mapping, meanCurvature, metric, normal, partials, patch,
  patchInto, product, raise, realSpace, sample, sampleInto, scalarField,
  surface, traceGeodesic, withMetric,
  type Covector, type Pair, type Second, type Surface, type Triple
} from 'kit/math'
import * as live from 'kit/math/live'

// 1. No type arguments, tuple assertions or display dependencies.
const X = surface([-2, 2], [-2, 2], (u, v) => [u, v, u*v])
const diagonal = curve([-1, 1], t => [t, t])
const parabola = lift(X, diagonal)
const p: Vec3 = parabola.evaluate(0.5) // (1/2, 1/2, 1/4)
const g = inducedMetric(X)
const path = geodesic(g, { start: [0, 0], velocity: [1, 1], from: 0, to: 1 })
const onSaddle = lift(X, path)
const inChart: Vec2 = path.evaluate(0.5)
const inSpace: Vec3 = onSaddle.evaluate(0.5)
const diverging = traceGeodesic(g, {
  start: [0, 0], velocity: [1, 2], from: 0, to: 10, step: 1/256
})
if (diverging.status === 'stopped') {
  const last = diverging.partial?.evaluate(diverging.report.reached)
  const why = diverging.problem.kind
}

// 2. Replace the differentiation rule without changing the model's consumers.
const exact = surface(X.domain, (u, v) => [u, v, u*v], {
  first: (u, v) => ({ du: [1, 0, v], dv: [0, 1, u] }),
  second: () => ({ duu: [0, 0, 0], duv: [0, 0, 1], dvv: [0, 0, 0] })
})
const jet: Second<Vec3> = partials(exact, 1, 0, { order: 2 })
const stencil = { order: 2, step: [0.001, 0.001] } as const
const approximate: Second<Vec3> = partials(X, 1, 0, stencil)
const n: Vec3 = normal(exact, 1, 0)
const edge = attempt(() => partials(X, -2, 0, { boundary: 'reject' }))
if (!edge.ok) { const where = edge.problem.coordinates }

// 3. The same scalar and differential with two metrics.
const f = scalarField(X.domain, (u, v) => u + v, { differential: () => [1, 1] })
const scaled = metric(X.domain, [4, 0, 1])
const df: Covector = differential(f).evaluate(0, 0)
const value: number = df.apply([2, 3]) // 5
const grad: Vec2 = gradient(f, scaled).evaluate(0, 0) // (1/4, 1)
const raised = raise(scaled, [0, 0], df)
const recovered = lower(scaled, [0, 0], raised)
const h = scalarField(withMetric(scaled), (u, v) => u + v)
const shortForm = gradient(h)
const different = gradient(f, g)

// 4. Two views of the Clifford torus in R4. Draw a projection, solve upstairs.
const tau = 2*Math.PI
const D = chart([0, tau], [0, tau])
const T = patch(D, R4, (u, v) =>
  new Vec4(Math.cos(u), Math.sin(u), Math.cos(v), Math.sin(v)).scale(Math.SQRT1_2))
const intrinsic = inducedMetric(T)
const torusPath = geodesic(intrinsic, { start: [1, 1], velocity: [1, 2], from: 0, to: 1 })
const projection = mapping(R4, R3, q => new Vec3(q.x, q.y, q.z).scale(1/(1-q.w)))
const display: Surface = compose(projection, T)
const visible: Vec3 = lift(display, torusPath).evaluate(0.5)
const dDisplay: Float64Array = jacobian(asMap(display), new Vec2(1, 1))
const arc = chartCurve([0, 1], D, t => [1 + t, 1 + 2*t])
const upstairs: Vec4 = lift(T, arc).evaluate(0.5)
const downstairs: Vec3 = lift(display, arc).evaluate(0.5)

// 5. Reusable buffers, nonzero offsets and a periodic seam.
const fast: Surface = patchInto(X.domain, R3, (out, u, v) => {
  out.x = u
  out.y = v
  out.z = u*v
})
const scratch = new Float64Array(8)
fast.evaluateInto(Vec3.view(scratch, 2), 1, 2)
const plan = grid(X.domain, { samples: [3, 2] })
const reference: Float64Array = sample(X, plan).values
const upload: Float32Array = sampleInto(fast, plan, new Float32Array(18), new Uint8Array(6)).values
const joined = sample(T, grid(D, { samples: [24, 12], periodic: [true, true] }))

// 6. A phase space can keep names even when the integrator sees six numbers.
const phase = product({ position: R3, momentum: R3 })
const state = phase.view(new Float64Array(10), 2)
state.momentum.y = 4 // buffer[6]
const saved = phase.copy(state)
const many = realSpace(9)
const manyCurve = curve([0, 1], many, t => many.create().set(8, t))

// 7. An explicit metric survives a bend from plane to cylinder.
const strip = chart([-1, 1], [-1, 1])
const bend = live.surfaceFamily(strip, { k: 0 }, ({ k }, domain) =>
  surface(domain, (u, v) => k === 0
    ? [u, v, 0]
    : [Math.sin(k*u)/k, v, 2*Math.sin(k*u/2)**2/k]))
const flat = metric(strip, [1, 0, 1])
const ray = live.geodesic(flat, { start: [0, 0], velocity: [1, 0], from: 0, to: 1 })
const lifted = live.lift(bend, ray)
const earlier = lifted.current()
bend.params.set('k', 1)
const moved: Vec3 = lifted.evaluate(0.5)
const initial: Vec3 = earlier.evaluate(0.5)
ray.params.patch({ velocity: [0, 1] })
const conservative = live.inducedMetric(bend)
const plain = live.lift(bend, diagonal)

// 8. Signatures emitted from demos/associate-family/model.ts, with normal renamed.
declare function point(u: number, v: number, angle: number): Triple
declare function familyNormal(u: number, v: number): Triple
const U = [-Math.PI, Math.PI] as const
const sheet = chart(U, [-1.5, 1.5])
const family = live.surfaceFamily(sheet, { angle: 0 }, ({ angle }, domain) =>
  surface(domain, (u, v) => point(u, v, angle), { normal: familyNormal }))
const waist = chartCurve(U, sheet, u => [u, 0])
const helix = live.lift(family, waist)
family.params.set('angle', Math.PI/4)
const end: Vec3 = helix.evaluate(Math.PI)

// 9. Additional inference checks for predeclared tuples and spaces.
const callback = (u: number, v: number): Triple => [u, v, u*v]
const other = surface(X.domain, callback)
const c3 = curve([0, 1], t => [t, t*t, 1])
const c4 = curve([0, 1], t => [t, t*t, 1, 0])
const v4: Vec4 = c4.evaluate(0)
const embedded = curve([0, 1], R2, t => new Vec2(t, t*t))
const span: Pair = [-1, 1]
const a = curve(span, t => [t, t] as const)

// Each following line must fail for the stated reason.
// @ts-expect-error A chart path needs two components.
lift(X, c3)
// @ts-expect-error A space curve cannot be used as a live chart path either.
live.lift(bend, c3)
// @ts-expect-error A surface in R3 requires three coordinates.
surface(D, (u, v) => [u, v])
// @ts-expect-error An unrestricted array has lost its length.
curve([0, 1], t => Array.of(t, t))
// @ts-expect-error A covector is not a vector.
lower(scaled, [0, 0], df)
// @ts-expect-error A scalar on a bare chart needs a metric for gradient.
gradient(f)
// @ts-expect-error The hypersurface normal convention is specific to R3.
normal(T, 0, 0)
// @ts-expect-error A scalar signed mean curvature here requires a surface in R3.
meanCurvature(T)
// @ts-expect-error An R3 output cannot feed the R4 projection.
compose(projection, asMap(X))
// @ts-expect-error The same dimension check applies directly to patches.
compose(projection, X)
// @ts-expect-error The in-place output must have the right dimension.
X.evaluateInto(new Vec2(0, 0), 0, 0)
// @ts-expect-error First partials alone provide no mixed derivative.
partials(X, 0, 0).duv
// @ts-expect-error No implicit conversion from an owner to a static map.
inducedMetric(bend)
// @ts-expect-error Owners expose only their own parameter names.
bend.params.set('radius', 3)
// @ts-expect-error The family parameter stays numeric.
bend.params.set('k', '1')
// @ts-expect-error A velocity has two coordinates.
ray.params.patch({ velocity: [1, 0, 0] })
// @ts-expect-error Stopped runs may lack a positive-length path.
diverging.path.evaluate(0.1)
