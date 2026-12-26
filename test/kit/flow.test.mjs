import test from 'node:test'
import assert from 'node:assert/strict'
import {
  compose,
  evaluate,
  flow,
  formula,
  linearize,
  numerical,
  systemFromFormula,
  real,
  scalar,
  series,
  space,
} from 'kit/math/functions'

const near = (a, b, tol = 2e-9) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`)
const plane = space('phase', 2)
const harmonic = formula(plane, plane, (x, v) => [v, x.mul(-1)])
const axis = scalar(plane, x => x)
const tau = 2 * Math.PI

test('forward and backward flows compose, replay and retain independent differentials', () => {
  const field = numerical(harmonic)
  const F = flow(field).atTime(1.2)
  const G = flow(field, { from: 1.2 }).atTime(0)
  const x = Float64Array.of(1, 0)
  const L = linearize(F, x)
  const back = linearize(compose(G, F), x)
  x.fill(99)
  near(L.value[0], Math.cos(1.2))
  near(L.value[1], -Math.sin(1.2))
  const v = [1, 2],
    w = [-1, 3]
  const a = L.push(v),
    b = L.pull(w)
  near(a[0] * w[0] + a[1] * w[1], v[0] * b[0] + v[1] * b[1], 1e-14)
  near(b[0], -Math.cos(1.2) - 3 * Math.sin(1.2))
  near(back.value[0], 1)
  near(back.push(v)[1], 2)
  near(series(F, [1, 0], v, 1).partial(1)[0], a[0])
  const record = F.record([1, 0])
  assert.equal(record.trajectory.dimension, 2)
  near(record.trajectory.evaluate(0.8)[0], Math.cos(0.8))
  const identity = flow(harmonic, { from: 2 }).atTime(2).shoot(v)
  assert.deepEqual([...identity.value], v)
  assert.deepEqual([...identity.jacobian.data], [1, 0, 0, 1])
  assert.deepEqual([...identity.timeGradient], [0, 0])
})

test('constant parameter and parameter-dependent initial value contribute to the same derivative', () => {
  // y' = p y, p' = 0, y(0) = p²
  const field = formula(plane, plane, (y, p) => [y.mul(p), 0])
  const initial = formula(real, plane, p => [p.square(), p])
  const end = flow(field, { initial }).atTime(2)
  const J = systemFromFormula(end)(Float64Array.of(0.5))
  near(J.residual[0], Math.E / 4)
  near(J.jacobian.get(0, 0), 1.5 * Math.E)
  near(J.jacobian.get(1, 0), 1)
  const atRest = flow(field).atTime(2).shoot([0, 1])
  near(atRest.jacobian.get(0, 0), Math.exp(2))
})

test('a moving section includes explicit time dependence in dg/dt', () => {
  // y' = t, g(t,y) = y + t - 4. At y(1) = 1/2 the crossing is t = 2.
  const input = space('t,y', 2)
  const field = scalar(input, t => t)
  const g = scalar(input, (t, y) => y.add(t).sub(4))
  const stop = flow(field, { from: 1, timeDependent: true }).atEvent(g, { to: 3 })
  const shot = stop.shoot([0.5])
  near(shot.t, 2)
  near(shot.slope, 3)
  near(shot.timeGradient[0], -1 / 3)
  near(shot.jacobian.get(0, 0), 1 / 3)
  near(evaluate(stop, [0.5])[0], 2)
})

test('crossing count filters direction, skips the start and respects travel order', () => {
  for (const sign of [-1, 1]) {
    const end = flow(harmonic, { hmax: 0.2 }).atEvent(axis, {
      to: sign * 15,
      direction: sign,
      occurrence: 2,
    })
    const run = end.record([0, 2])
    assert.equal(run.status, 'event')
    assert.equal(run.events.length, 1)
    near(run.t, sign * 2 * tau)
    near(run.trajectory.reached, run.t)
    const shot = end.shoot([0, 2])
    near(shot.t, run.t)
    near(shot.slope, 2)
    near(shot.timeGradient[1], 0)
    near(shot.jacobian.get(1, 1), 1)
    near(shot.jacobian.get(0, 1), 0)
  }
})

test('a localized near-grazing event can have a value and an unsafe derivative', () => {
  const g = scalar(plane, x => x.sub(1 - 1e-7))
  const end = flow(harmonic, { hmax: 0.05 }).atEvent(g, { to: 3, direction: 1, minSlope: 0.001 })
  near(evaluate(end, [0, 1])[0], 1 - 1e-7)
  assert.throws(() => end.shoot([0, 1]), /transverse/)
})

test('invalid maps, missed events and integration limits fail explicitly', () => {
  const other = space('wrong plane', 2)
  const F = flow(harmonic)
  assert.throws(() => flow(formula(other, plane, (x, v) => [v, x])), /state/)
  assert.throws(() => flow(harmonic, { initial: formula(real, other, x => [x, 0]) }), /space/)
  assert.throws(() => flow({ source: plane, target: plane, run() {} }), /differentiable/)
  assert.throws(
    () =>
      F.atEvent(
        scalar(other, x => x),
        { to: 1 },
      ),
    /section/,
  )
  assert.throws(() => F.atEvent(axis, { to: 1, occurrence: 0 }).shoot([1, 0]), /occurrence/)
  assert.throws(() => F.atEvent(axis, { to: 1 }).record([1, 0]), /not found/)
  assert.throws(() => F.atTime(1).shoot([1]), /dimension/)
  assert.throws(() => flow(harmonic, { maxSteps: 0 }).atTime(1).shoot([1, 0]), /tooManySteps/)
})

test('one direction pushes the launch once and the field once per RHS, with no replay work', () => {
  const inputs = space('four controls', 4)
  const launch = formula(inputs, plane, (a, b, c, d) => [a.mul(c), b.add(d)])
  let starts = 0,
    pushes = 0
  function counted(f, count) {
    const map = numerical(f)
    return {
      ...map,
      linearize(x) {
        const L = map.linearize(x)
        return {
          value: L.value,
          pull: L.pull,
          push(v, out) {
            count()
            L.push(v, out)
          },
        }
      },
    }
  }
  const end = flow(
    counted(harmonic, () => pushes++),
    { initial: counted(launch, () => starts++) },
  ).atTime(1)
  const x = [2, 1, 3, 4],
    seed = Float64Array.of(1, 2, -3, 5)
  const shot = end.shootDirection(x, seed, { record: true })
  assert.equal(shot.integratedDimension, 4)
  assert.equal('jacobian' in shot, false)
  assert.equal(starts, 1)
  assert.equal(pushes, shot.stats.evaluations)
  const full = end.shoot(x, { record: true })
  assert.equal(full.integratedDimension, 10)
  assert.equal(starts, 5)
  assert.equal(pushes, shot.stats.evaluations + 4 * full.stats.evaluations)
  assert.ok(shot.trajectory.byteLength < full.trajectory.byteLength)
  const before = pushes
  seed.fill(9)
  x.fill(9)
  assert.equal(shot.timeVariation, 0)
  assert.deepEqual(shot.fixedVariation, shot.endpointVariation)
  assert.equal(shot.variationTrajectory.byteLength, shot.trajectory.byteLength)
  for (const t of [1, 0.6, 0, 0.2]) {
    const c = Math.cos(t),
      s = Math.sin(t)
    const [q, v] = shot.trajectory.evaluate(t)
    const [dq, dv] = shot.variationTrajectory.evaluate(t)
    near(q, 6 * c + 5 * s)
    near(v, -6 * s + 5 * c)
    near(dq, -3 * c + 7 * s)
    near(dv, 3 * s + 7 * c)
  }
  assert.equal(pushes, before)
})

test('the event shift uses explicit time and leaves the recorded fixed-time variation intact', () => {
  const timed = space('time and position', 2)
  const end = flow(
    scalar(timed, t => t),
    { from: 1, timeDependent: true },
  ).atEvent(
    scalar(timed, (t, y) => y.add(t).sub(4)),
    { to: 3, subdivisions: 4 },
  )
  const shot = end.shootDirection([0.5], [3], { record: true })
  near(shot.t, 2)
  near(shot.timeVariation, -1)
  near(shot.endpointVariation[0], 1)
  near(shot.fixedVariation[0], 3)
  near(shot.endpointVariation[0] + shot.timeVariation, 0)
  shot.fixedVariation.fill(99)
  shot.endpointVariation.fill(99)
  shot.value.fill(99)
  end.shootDirection([0.6], [7])
  near(shot.trajectory.evaluate(shot.t)[0], 2)
  near(shot.variationTrajectory.evaluate(shot.t)[0], 3)
  assert.throws(() => shot.variationTrajectory.evaluate(shot.t + 0.001), /outside/)
})

test('backward directional returns keep travel order and increasing-time slope distinct', () => {
  const end = flow(harmonic, { hmax: 0.3 }).atEvent(axis, {
    to: -15,
    direction: -1,
    occurrence: 2,
    subdivisions: 3,
  })
  const shot = end.shootDirection([0, 2], [1, -3], { record: true })
  near(shot.t, -2 * tau)
  near(shot.slope, 2)
  near(shot.timeVariation, -0.5)
  near(shot.endpointVariation[0], 0)
  near(shot.endpointVariation[1], -3)
  near(shot.variationTrajectory.evaluate(-tau)[0], 1)
  assert.equal(shot.crossing.occurrence, 2)
  assert.equal(shot.crossing.direction, -1)
  assert.equal(shot.crossing.derivative, 'local')
  const [a, b] = shot.crossing.bracket
  assert.ok(b <= shot.t && shot.t <= a)
})

test('directional launches check seeds, duration, slope and horizon', () => {
  const orbit = flow(harmonic, { hmax: 0.05 }),
    end = orbit.atTime(0)
  const atStart = end.shootDirection([0, 1], [2, 3], { record: true })
  assert.deepEqual([...atStart.endpointVariation], [2, 3])
  assert.equal(atStart.trajectory, undefined)
  assert.equal(atStart.variationTrajectory, undefined)
  assert.throws(() => end.shootDirection([0, 1], [1]), /dimension/)
  assert.throws(() => end.shootDirection([0, 1], [NaN, 0]), /Nonfinite/)
  assert.throws(() => orbit.atEvent(axis, { to: 1 }).shootDirection([0, 1], [0, 1]), /not found/)
  const grazing = scalar(plane, x => x.sub(1 - 1e-7))
  assert.throws(
    () =>
      orbit
        .atEvent(grazing, { to: 3, minSlope: 0.001 })
        .shootDirection([0, 1], [0, 1], { record: true }),
    /transverse/,
  )
  const zero = orbit.atTime(0.5).shootDirection([0, 1], [0, 0])
  assert.deepEqual([...zero.endpointVariation], [0, 0])
  assert.equal(zero.variationTrajectory, undefined)
})
