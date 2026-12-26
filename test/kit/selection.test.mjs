import test from 'node:test'
import assert from 'node:assert/strict'
import { EvaluationError } from 'kit/math'
import {
  compose,
  evaluate,
  flow,
  formula,
  jet,
  linearize,
  real,
  scalar,
  space,
} from 'kit/math/functions'
import { implicitFamily } from 'kit/math/continuation'

const near = (x, y, tol = 1e-9) => assert.ok(Math.abs(x - y) < tol, x + ' vs ' + y)
const plane = space('phase', 2)

test('one shot retains the trajectory of the crossing actually differentiated', () => {
  const field = formula(plane, plane, (x, y) => [1, y.mul(-30)])
  const section = scalar(plane, x => x.sub(0.3).mul(x.sub(0.4)).mul(x.sub(0.5)))
  for (const hmax of [Infinity, 0.005]) {
    const end = flow(field, { hmax }).atEvent(section, { to: 1, direction: 1 })
    const shot = end.shoot([0, 0], { record: true })
    const path = shot.trajectory
    assert.equal(path.dimension, 2)
    assert.equal(path.reached, shot.t)
    assert.deepEqual(path.evaluate(shot.t), shot.value)
    near(shot.value[0], shot.t)
    near(shot.jacobian.get(1, 1), Math.exp(-30 * shot.t), 1e-10)
    const { bracket, direction, occurrence, derivative } = shot.crossing
    assert.equal(direction, 1)
    assert.equal(occurrence, 1)
    assert.equal(derivative, 'local')
    assert.ok(bracket[0] <= shot.t && shot.t <= bracket[1])
    // State-only and augmented solvers can miss different roots at coarse steps.
    const independent = end.record([0, 0])
    if (hmax === 0.005) {
      near(independent.t, 0.3)
      near(shot.t, 0.3)
    }
    shot.value.fill(99)
    near(path.evaluate(shot.t)[0], shot.t)
    assert.throws(() => path.evaluate(shot.t + 1e-4), /outside/)
  }
})

test('transversality does not imply continuity of the first detected return', () => {
  const field = formula(plane, plane, () => [0, 1])
  const section = scalar(plane, (p, y) => y.sub(p).mul(y.sub(1)).mul(y.sub(2)))
  const end = flow(field, { hmax: 0.05 }).atEvent(section, { to: 3, direction: 1 })
  const shot = end.shoot([0, 0])
  near(shot.t, 2)
  near(shot.slope, 2)
  near(shot.timeGradient[0], 0)
  assert.equal(shot.crossing.startValue, 0)
  assert.equal(shot.crossing.derivative, 'local')
  assert.equal(shot.trajectory, undefined)
  near(end.shoot([-1e-6, 0]).t, 2)
  near(end.shoot([1e-6, 0]).t, 1e-6)
})

test('backward occurrence evidence is in travel order, with slope in increasing time', () => {
  const oscillator = formula(plane, plane, (x, v) => [v, x.mul(-1)])
  const stop = flow(oscillator, { hmax: 0.2 }).atEvent(
    scalar(plane, x => x),
    { to: -15, direction: -1, occurrence: 2 },
  )
  const shot = stop.shoot([0, 1], { record: true })
  const { bracket, direction, occurrence } = shot.crossing
  near(shot.t, -4 * Math.PI)
  near(shot.slope, 1)
  assert.equal(direction, -1)
  assert.equal(occurrence, 2)
  assert.ok(bracket[0] >= shot.t && shot.t >= bracket[1])
  near(shot.trajectory.evaluate(-Math.PI / 2)[0], -1)
})

const zw = space('root and parameter', 2)
test('a correction and a transported root can be regular on different sheets', () => {
  const F = scalar(zw, (z, w) => z.sub(w.square()).mul(z.sub(w).add(1)))
  const family = implicitFamily(real, real, F)
  const A = family.branch([0], [0])
  const candidate = A.correct([1])
  near(candidate.value[0], 0)
  near(candidate.parameter[0], 1)
  near(candidate.residual, 0)
  near(candidate.push([1])[0], 1)
  const trip = A.transport([[0], [1]])
  assert.ok(trip.complete)
  const continued = trip.arrival.correct([1])
  near(continued.value[0], 1)
  near(continued.pull([1])[0], 2)
  const guarded = family.branch([0], [0], { accepts: ([z], [w]) => z > (w * w + w - 1) / 2 })
  for (const query of [evaluate, linearize, (f, p) => jet(f, p, 2)])
    assert.throws(() => query(guarded.lift, [1]), /branch/)
  assert.throws(() => guarded.correct([1]), /branch/)
  near(guarded.correct([0.1]).value[0], 0.01)
})

test('a small absolute residual near a fold is insufficient for an implicit differential', () => {
  const F = scalar(zw, (z, w) => z.square().sub(w))
  const family = implicitFamily(real, real, F)
  const A = family.branch([1e-5], [1e-10])
  for (const w of [-1e-12, 0]) {
    assert.throws(() => linearize(A.lift, [w]), /Unresolved|Singular/)
    assert.throws(() => jet(A.lift, [w], 2), /Unresolved|Singular/)
  }
  const positive = family.branch([1e-5], [1e-10], { domain: ([w]) => w > 0 })
  assert.throws(() => evaluate(positive.lift, [-1e-12]), EvaluationError)
  const L = positive.correct([1e-10])
  near(L.push([1])[0], 50000, 1e-5)
  assert.ok(L.correction <= L.tolerance)
  const nearby = positive.correct([1.04e-10])
  near(nearby.parameter[0], 1.04e-10, 1e-18)
  near(nearby.value[0], Math.sqrt(1.04e-10), 1e-11)
  const graph = scalar(real, z => z.square())
  near(linearize(graph, [0]).push([1])[0], 0)
  near(linearize(compose(graph, positive.lift), [1e-10]).push([1])[0], 1)
})

test('a retained correction owns its center and applies a rectangular derivative in both directions', () => {
  const F = scalar(space('z,a,b', 3), (z, a, b) => z.sub(a.mul(b)))
  const A = implicitFamily(real, plane, F).branch([6], [2, 3])
  const parameter = Float64Array.of(4, 5)
  const L = A.correct(parameter)
  parameter.fill(0)
  A.correct([1, 1])
  assert.deepEqual([...L.requested], [4, 5])
  near(L.value[0], 20)
  near(L.push([2, -1])[0], 6)
  const dual = L.pull([3])
  near(dual[0], 15)
  near(dual[1], 12)
  assert.throws(() => L.push([1]), /dimension/)
})

test('P1: refine the detector on the same state steps independently of ODE tolerance', () => {
  const field = formula(plane, plane, (x, y) => [1, y.mul(-30)])
  const g = scalar(plane, x => x.sub(0.3).mul(x.sub(0.4)).mul(x.sub(0.5)))
  const F = flow(field)
  const end = subdivisions => F.atEvent(g, { to: 1, direction: 1, subdivisions })
  const coarse = end(1).record([0, 0]),
    fine = end(16).record([0, 0])
  near(coarse.t, 0.5)
  near(fine.t, 0.3)
  assert.equal(coarse.stats.accepted, fine.stats.accepted)
  for (const subdivisions of [1, 16]) {
    const shot = end(subdivisions).shootDirection([0, 0], [0, 1], { record: true })
    near(shot.t, 0.3)
    near(shot.crossing.startValue, -0.06)
    near(shot.trajectory.evaluate(shot.t)[0], shot.t)
    near(shot.variationTrajectory.evaluate(shot.t)[1], Math.exp(-30 * shot.t), 1e-10)
    near(shot.endpointVariation[1], Math.exp(-9), 1e-10)
  }
})
