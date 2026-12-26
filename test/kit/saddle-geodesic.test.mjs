import assert from 'node:assert/strict'
import test from 'node:test'
import {
  arcLength,
  chart,
  chartPath,
  EvaluationError,
  graphFrame,
  lift,
  metric,
  surfaceGeometry,
  transportAlong,
} from 'kit/math'
import { chartOn, space, tangent } from 'kit/math/functions'
import { dop853, geodesicProblem, requireComplete, solve } from 'kit/math/problems'
import {
  connection,
  curved,
  D,
  flat,
  flatConnection,
  lineLength,
  plane,
  saddle,
  study,
} from '../../demos/saddle-geodesic/model.ts'

const near = (a, b, tol = 2e-10) => assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b)
const method = dop853({ rtol: 1e-12, atol: 1e-13, hmax: 0.1 })
const analytic = metric(D, (u, v) => graphFrame(v, u, 0, 1, 0))

test('the diagonal agrees at equal length, but its chart parameter runs ahead', () => {
  const run = study(1, 'induced')
  for (let i = 0; i <= 32; i++) {
    const t = i / 32
    const { u, v, chartGap } = run.compare(t, 'distance')
    const exact = 0.5 * u * Math.sqrt(2 + 4 * u * u) + 0.5 * Math.asinh(Math.SQRT2 * u)
    near(u, v)
    near(exact, Math.SQRT2 * t)
    near(chartGap, 0)
  }
  assert.ok(run.compare(1, 'time').chartGap > 0.23)
  near(curved.arcLength(run.line), lineLength(1, 1))
  near(analytic.arcLength(run.curve), Math.SQRT2)
  near(run.geodesic.chart.evaluate(1)[2], 0)
  near(run.geodesic.surface.evaluate(1)[2], run.curve.at(1).point[0] ** 2)
})

test('handwritten connection, formula immersion and unit-speed frame agree under both metrics', () => {
  for (const b of [1, 2])
    for (const geometry of ['induced', 'flat']) {
      const run = study(b, geometry)
      const g = geometry === 'flat' ? flat : curved
      const ray = g.geodesic([0, 0], Math.atan2(b, 1), run.speed, {
        tolerance: 1e-12,
        maxStep: 0.08,
      })
      for (let i = 0; i <= 24; i++) {
        const t = i / 24
        const a = run.curve.at(t),
          q = ray.curve.at(run.speed * t)
        const [u, v] = a.point,
          [du, dv] = a.velocity
        near(Math.hypot(du, dv, geometry === 'flat' ? 0 : v * du + u * dv), run.speed)
        const observed = surfaceGeometry(saddle.partials(u, v)).christoffel
        const expected = connection.christoffel(u, v)
        for (const k of [0, 1]) {
          near(a.point[k], q.point[k])
          near(a.velocity[k], run.speed * q.velocity[k])
          for (const j of [0, 1, 2]) near(observed[j][k], expected[j][k])
        }
      }
    }
})

test('the (1,2) launch has cubic separation and a flat metric changes the path on the same surface', () => {
  const bent = study(2, 'induced'),
    straight = study(2, 'flat')
  for (const t of [0.04, 0.02, 0.01, 0.005, 0.0025, 0.001]) {
    const q = bent.compare(t, 'time').deviation / t ** 3
    assert.ok(Math.abs(q - 2) < 7 * t * t, 'cubic coefficient ' + q + ' at ' + t)
    near(straight.compare(t, 'time').deviation, 0)
  }
  assert.ok(bent.compare(1, 'distance').chartGap > 0.3)
  near(straight.compare(1, 'distance').chartGap, 0)
  near(straight.geodesic.surface.evaluate(1)[2], 2)
  near(curved.arcLength(straight.curve), lineLength(1, 2))
})

test('an affine solve owns launch data and both views replay without evaluating the connection', () => {
  let calls = 0
  const source = {
    chart: D,
    christoffel(u, v) {
      calls++
      return connection.christoffel(u, v)
    },
  }
  const velocity = [1, 2]
  const problem = geodesicProblem(source, { point: [0, 0], velocity, time: [0, 1] })
  velocity.fill(0)
  assert.equal(calls, 0)
  const { curve } = requireComplete(solve(problem, method))
  const before = calls
  assert.ok(before > 0)
  const endpoint = curve.at(1)
  const inChart = lift(plane, curve),
    inSpace = lift(saddle, curve)
  for (let i = 0; i <= 100; i++) {
    const p = inChart.evaluate(i / 100)
    near(inSpace.evaluate(i / 100)[2], p[0] * p[1])
  }
  assert.equal(calls, before)
  near(endpoint.point[1], 1.81342781124)
  const back = geodesicProblem(source, { ...endpoint, time: [1, 0] })
  const arrived = requireComplete(solve(back, method)).curve.at(0)
  near(arrived.point[0], 0)
  near(arrived.point[1], 0)
  near(arrived.velocity[1], 2)
  assert.deepEqual(curve.at(1), endpoint)
  const foreign = chartOn(space('other', 2), D.u, D.v)
  assert.throws(
    () =>
      geodesicProblem(source, { initial: tangent(foreign.point([0, 0]), [1, 2]), time: [0, 1] }),
    /space/,
  )
})

test('an inner exit, insufficient chart coverage and a step budget have distinct outcomes', () => {
  const launch = { point: [0, 0], velocity: [1, 0], time: [0, 1] }
  const bounds = chart([-0.25, 0.35], [-1, 1])
  const exit = solve(geodesicProblem(flatConnection, { ...launch, bounds }), method)
  assert.equal(exit.kind, 'partial')
  assert.equal(exit.report.edge, 'uMax')
  near(exit.coverage[1], 0.35)
  near(exit.prefix.curve.evaluate(exit.coverage[1])[0], 0.35)
  assert.throws(() => exit.prefix.curve.at(0.4), EvaluationError)
  assert.throws(
    () => requireComplete(exit),
    e => e.cause === exit,
  )
  const short = solve(geodesicProblem({ ...flatConnection, chart: bounds }, launch), method)
  assert.equal(short.kind, 'failed')
  assert.ok(short.reason instanceof EvaluationError)
  const problem = geodesicProblem(flatConnection, launch)
  const budget = maxSteps =>
    solve(problem, dop853({ rtol: 1e-10, atol: 1e-11, hmax: 0.1, maxSteps }))
  assert.equal(budget(0).kind, 'failed')
  assert.equal(budget(1).kind, 'partial')
  assert.equal(budget(1).reason, 'tooManySteps')
  const broken = {
    ...flatConnection,
    christoffel() {
      throw new TypeError('callback bug')
    },
  }
  assert.throws(() => solve(geodesicProblem(broken, launch), method), /callback bug/)
})

test('length and transport require no curvature evaluation', () => {
  const path = t => ({ point: [t, 0], velocity: [1, 0] })
  const factor = () => ({ A: 2, B: 0, C: 1 })
  near(arcLength(factor, [0, 1], path), 2)
  const frame = () => ({ ...factor(), omegaU: 0, omegaV: 0 })
  near(transportAlong(frame, [0, 1], path).turn, 0)
})

test('stopping for an interval preserves length and transport but breaks the inverse clock', () => {
  const stopped = chartPath([0, 1], D, t => {
    const a = Math.max(0, t - 0.5)
    return { point: [a * a, a * a], velocity: [2 * a, 2 * a] }
  })
  const moving = chartPath([0, 0.25], D, t => ({ point: [t, t], velocity: [1, 1] }))
  const transport = curved.transportAlong(stopped, { maxStep: 0.025 })
  near(transport.length, curved.arcLength(moving))
  near(transport.turn, curved.transport(moving).turn)
  near(transport.trajectory.evaluate(0.25)[0], 0)
  assert.throws(() => curved.transport(stopped), /regular/)
  const rest = requireComplete(
    solve(
      geodesicProblem(connection, { point: [0.25, 0.25], velocity: [0, 0], time: [0, 1] }),
      method,
    ),
  )
  near(curved.arcLength(rest.curve), 0)
})
