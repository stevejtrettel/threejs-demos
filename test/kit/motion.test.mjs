import assert from 'node:assert/strict'
import test from 'node:test'
import { Dop853, chart, inducedMetric, record, integrate } from 'kit/math'
import { mpLightCone } from 'kit/subjects/light-cone'
import {
  compose,
  evaluate,
  flow,
  formula,
  linearize,
  scalar,
  space,
  surfaceFromFormula,
} from 'kit/math/functions'
import {
  diagonal,
  gauss4,
  hamiltonianSystem,
  mechanicalSystem,
  metricOn,
  midpoint,
  pullback,
  staticSpacetime,
  verlet,
} from 'kit/math/motion'

function near(actual, expected, tolerance, message = '') {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message} ${actual} vs ${expected}`)
}
function close(actual, expected, tolerance, message = '') {
  assert.equal(actual.length, expected.length)
  expected.forEach((x, i) => near(actual[i], x, tolerance, `${message} [${i}]`))
}
const dot = (u, v) => u.reduce((sum, x, i) => sum + x * v[i], 0)

// --- Spaces with known geodesics ---------------------------------------------

const hopf = space('Hopf angles', 3)
const R4 = space('ambient', 4)
const sphere = formula(hopf, R4, (eta, a, b) => [
  eta.cos().mul(a.cos()),
  eta.cos().mul(a.sin()),
  eta.sin().mul(b.cos()),
  eta.sin().mul(b.sin()),
])

const half = space('upper half space', 3)
const hyperbolic = metricOn(half, (_x, _y, z) => {
  const scale = z.square().reciprocal()
  return diagonal(scale, scale, scale)
})

// Schwarzschild with mass M = 1, signature (−, +, +, +).
const events = space('t, r, theta, phi', 4)
const schwarzschild = metricOn(events, (_t, r, theta, _phi) => {
  const f = r.reciprocal().mul(-2).add(1)
  return diagonal(f.mul(-1), f.reciprocal(), r.square(), r.mul(theta.sin()).square())
})

function equatorialLight(r, impact) {
  // Energy 1 and angular momentum b at the equator, moving inward.
  const f = 1 - 2 / r
  return [1 / f, -Math.sqrt(Math.max(0, 1 - (f * impact * impact) / (r * r))), 0, impact / (r * r)]
}

// --- Metrics -----------------------------------------------------------------

test('the metric of the 3-sphere is induced from R⁴ and converts covectors to vectors', () => {
  const g = pullback(sphere).at([0.7, 0.2, 1.1])
  close(g.matrix.data, [1, 0, 0, 0, Math.cos(0.7) ** 2, 0, 0, 0, Math.sin(0.7) ** 2], 1e-15)
  const v = [0.3, -1, 2]
  close(g.raise(g.lower(v)), v, 1e-15)
  near(g.inner(v, v), dot(g.lower(v), v), 1e-15)
})

test('the gradient pairs with any vector to give the derivative', () => {
  const g = pullback(sphere)
  const height = compose(
    scalar(R4, (x, y, z) => x.add(y.mul(2)).sub(z)),
    sphere,
  )
  const q = [0.7, 0.2, 1.1]
  const v = [0.3, -1, 2]
  near(g.at(q).inner(g.gradient(height)(q), v), linearize(height, q).push(v)[0], 1e-14)
})

test('mistakes in a metric are reported', () => {
  const plane = space('plane', 2)
  assert.throws(() => metricOn(plane, () => [[1, 0]]), /2 × 2/)
  assert.throws(
    () =>
      metricOn(plane, (x, y) => [
        [1, x],
        [y, 1],
      ]).at([1, 2]),
    /not symmetric/,
  )
  assert.throws(() => pullback(sphere, hyperbolic), /target of the map/)
  assert.throws(() => pullback(sphere).at([1, 2]), /3 finite coordinates/)
  assert.throws(() => pullback(sphere).geodesic([0, 0, 0], [1, 0, 0], 1), /inverse metric/)
  assert.throws(() => pullback(sphere).gradient(scalar(half, x => x)), /scalar formula/)
})

test('a missing off-diagonal entry is reported beside a large diagonal one', () => {
  // Eddington–Finkelstein far from the hole, with one of the two dv dr terms forgotten.
  const g = metricOn(space('v, r, phi', 3), (_v, r) => [
    [r.reciprocal().mul(2).sub(1), 1, 0],
    [0, 0, 0],
    [0, 0, r.square()],
  ])
  assert.throws(() => g.at([0, 1e6, 0]), /not symmetric/)
})

test('a metric that rounding makes invertible is still degenerate', () => {
  // The pullback by a map to a line has rank one everywhere.
  const plane = space('plane', 2)
  const g = pullback(formula(plane, space('line', 1), (x, y) => [x.sin().mul(y.exp())]))
  for (let i = 1; i < 50; i++) {
    const q = [0.02 * i, 0.7 - 0.01 * i]
    assert.throws(() => g.at(q).raise([1, 0]), /inverse metric/)
    assert.throws(() => g.geodesic(q, [1, 0], 1), /inverse metric/)
  }
  // Uneven scales alone are not degenerate.
  close(
    metricOn(plane, () => diagonal(1, 1e-40))
      .at([0, 0])
      .raise([1, 1e-40]),
    [1, 1],
    1e-15,
  )
})

// --- Geodesics ---------------------------------------------------------------

test('geodesics of the 3-sphere are great circles', () => {
  const g = pullback(sphere)
  const q = [0.7, 0.2, 1.1]
  const v = [0.5, 0.6, -0.4]
  const speed = Math.sqrt(g.at(q).inner(v, v))
  const start = linearize(sphere, q)
  const ray = g.geodesic(
    q,
    v.map(x => x / speed),
    6,
  )
  assert.equal(ray.kind, 'complete')
  for (let s = 0; s <= 6; s += 0.25) {
    const exact = start.value.map(
      (x, i) => Math.cos(s) * x + (Math.sin(s) * start.push(v)[i]) / speed,
    )
    close(evaluate(sphere, ray.at(s).point), [...exact], 2e-9, `s=${s}`)
  }
})

test('geodesics of hyperbolic space are semicircles', () => {
  // Radius 1 about the origin, in the vertical plane at angle 0.6.
  const direction = [Math.cos(0.6), Math.sin(0.6)]
  for (const to of [3, -3]) {
    const ray = hyperbolic.geodesic([0, 0, 1], [...direction, 0], to)
    const { point } = ray.at(to)
    const x = Math.tanh(to)
    close(point, [x * direction[0], x * direction[1], 1 / Math.cosh(to)], 1e-9)
  }
})

test('a torus agrees with the surface geometry of the kit', () => {
  const angles = space('angles', 2)
  const X = formula(angles, space('position', 3), (u, v) => {
    const r = v.cos().add(2)
    return [r.mul(u.cos()), r.mul(u.sin()), v.sin()]
  })
  const surface = inducedMetric(surfaceFromFormula(chart([-20, 20], [-20, 20]), X))
  const reference = surface.launch([0, 0.4], 1.1, 10, { tolerance: 1e-12 })
  const { velocity } = reference.at(0)
  const ray = pullback(X).geodesic([0, 0.4], velocity, 10, { tolerance: 1e-12 })
  for (const s of [2.5, 5, 10]) close(ray.at(s).point, reference.at(s).point, 2e-10)
})

test('light bends around a black hole by the known amount', () => {
  // Darwin's series for deflection with impact parameter b ≫ M.
  const series = b =>
    4 / b + (15 * Math.PI) / 4 / b ** 2 + 128 / 3 / b ** 3 + (3465 * Math.PI) / 64 / b ** 4
  const b = 1000
  const far = 1e8
  const hits = { name: 'escaped', g: (_s, y) => y[1] - far, direction: 1, terminal: true }
  const light = schwarzschild.geodesic([0, far, Math.PI / 2, 0], equatorialLight(far, b), 3 * far, {
    events: [hits],
    tolerance: 1e-13,
  })
  assert.ok(light.endedBy)
  // A straight line at distance b would sweep the angle π − 2 asin(b/far).
  const deflection = light.y[3] - (Math.PI - 2 * Math.asin(b / far))
  near(deflection, series(b), 1e-9)
})

test('a null geodesic stays null, and light can orbit at r = 3M', () => {
  const q = [0, 20, Math.PI / 2, 0]
  const light = schwarzschild.geodesic(q, equatorialLight(20, 5.3), 40)
  for (const s of [10, 20, 30, 40]) {
    const { point, velocity } = light.at(s)
    near(schwarzschild.at(point).inner(velocity, velocity), 0, 1e-8, `s=${s}`)
  }
  const orbit = schwarzschild.geodesic([0, 3, Math.PI / 2, 0], equatorialLight(3, Math.sqrt(27)), 3)
  near(orbit.at(3).point[1], 3, 1e-10)
})

test('a change of coordinates carries light through the horizon', () => {
  // Ingoing Eddington–Finkelstein: v = t + r + 2 log(r/2 − 1).
  const ingoing = space('v, r, theta, phi', 4)
  const known = metricOn(ingoing, (_v, r, theta, _phi) => [
    [r.reciprocal().mul(2).sub(1), 1, 0, 0],
    [1, 0, 0, 0],
    [0, 0, r.square(), 0],
    [0, 0, 0, r.mul(theta.sin()).square()],
  ])
  const toStatic = formula(ingoing, events, (v, r, theta, phi) => [
    v.sub(r).sub(r.mul(0.5).sub(1).log().mul(2)),
    r,
    theta,
    phi,
  ])
  const q = [1, 5, 1.2, 0]
  close(pullback(toStatic, schwarzschild).at(q).matrix.data, known.at(q).matrix.data, 1e-13)

  // A particle dropped from rest at r = 6 reaches r = 1 at this proper time.
  const cycloid = eta => 3 * Math.sqrt(3) * (eta + Math.sin(eta))
  const from = [0, 6, Math.PI / 2, 0]
  const fall = known.geodesic(from, [Math.sqrt(1.5), 0, 0, 0], 20, {
    events: [{ name: 'inside', g: (_s, y) => y[1] - 1, terminal: true }],
  })
  assert.ok(fall.endedBy)
  near(fall.t, cycloid(Math.acos(2 / 6 - 1)), 1e-8)
})

test('a geodesic that leaves its coordinates stops with a reason', () => {
  // The vertical line x = 0 of the half plane, with z replaced by z = √w.
  const chartOfHalf = space('x, w', 2)
  const g = metricOn(chartOfHalf, (_x, w) => diagonal(1, w.sqrt().reciprocal().square().mul(0.25)))
  const ray = g.geodesic([0, 1], [0, -2], 2)
  assert.notEqual(ray.kind, 'complete')
  near(ray.t, 1, 1e-4)
  near(ray.at(0.5).point[1], 0.25, 1e-9)
})

test('a velocity too large for a number ends a run with a reason', () => {
  // At r = 1e-155 the angular velocity p/r² overflows.
  const polar = metricOn(space('r, phi', 2), r => diagonal(1, r.square()))
  const system = mechanicalSystem(polar)
  for (const stepper of [
    gauss4(system, { step: 0.1 }),
    new Dop853(system, { rtol: 1e-8, atol: 1e-8 }),
  ]) {
    const { kind, t } = record(stepper, [1e-155, 0, 1, 0.1], { from: 0, to: 1 })
    assert.notEqual(kind, 'complete')
    assert.equal(t, 0)
  }
})

// --- Hamiltonian systems -----------------------------------------------------

const angles = space('angles from vertical', 2)
const bobs = formula(angles, R4, (a, b) => {
  const x = a.sin()
  const y = a.cos().mul(-1)
  return [x, y, x.add(b.sin()), y.sub(b.cos())]
})
const height = scalar(angles, (a, b) => a.cos().mul(-2).sub(b.cos()))
const pendulum = mechanicalSystem(pullback(bobs), height)

// The same Hamiltonian with the 2 × 2 mass matrix inverted by hand.
const pendulumPhase = space('angles and momenta', 4)
const explicitPendulum = hamiltonianSystem(
  scalar(pendulumPhase, (a, b, p, q) => {
    const c = a.sub(b).cos()
    const kinetic = p
      .square()
      .add(q.square().mul(2))
      .sub(c.mul(p).mul(q).mul(2))
      .div(c.square().mul(-1).add(2))
      .mul(0.5)
    return kinetic.sub(a.cos().mul(2)).sub(b.cos())
  }),
)

test('a double pendulum from its positions matches the Hamiltonian written by hand', () => {
  const state = [2.1, -0.5, 0.7, 1.3]
  near(pendulum.energy(state), explicitPendulum.energy(state), 1e-14)
  const a = linearize(pendulum.field, state)
  const b = linearize(explicitPendulum.field, state)
  close(a.value, b.value, 1e-14)
  for (const seed of [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0.3, -2, 1, 0.7],
  ]) {
    close(a.push(seed), b.push(seed), 1e-13)
    close(a.pull(seed), b.pull(seed), 1e-13)
  }
})

test('a state can be given by its velocity', () => {
  const state = pendulum.state([0.4, 1], [0.3, -0.2])
  close(linearize(pendulum.field, state).value.slice(0, 2), [0.3, -0.2], 1e-15)
})

test('the potential must live on the coordinates of the metric', () => {
  assert.throws(() => mechanicalSystem(hyperbolic, height), /potential/)
  assert.throws(() => hamiltonianSystem(bobs), /scalar/)
  assert.throws(() => hamiltonianSystem(scalar(half, x => x)), /momenta/)
})

test('a system knows whether its Hamiltonian separates', () => {
  const phase = space('x, p', 2)
  assert.equal(
    hamiltonianSystem(scalar(phase, (x, p) => p.square().mul(0.5).sub(x.cos()))).separable,
    true,
  )
  assert.equal(hamiltonianSystem(scalar(phase, (x, p) => p.mul(x).square())).separable, false)
  assert.equal(pendulum.separable, false)
  assert.equal(
    mechanicalSystem(
      metricOn(angles, () => [
        [2, 1],
        [1, 1],
      ]),
      height,
    ).separable,
    true,
  )
})

test('variations of a geodesic on the unit 3-sphere grow like sin(s)', () => {
  const g = pullback(sphere)
  const start = [Math.PI / 4, 0, 0]
  const geodesics = mechanicalSystem(g)
  const initial = formula(space('launch', 1), geodesics.field.source, turn => [
    ...start,
    turn.sin(),
    turn.cos().mul(Math.SQRT1_2),
    0,
  ])
  for (const s of [0.5, 1.5, 3]) {
    const shot = flow(geodesics.field, { initial }).atTime(s).shoot([0.3])
    const at = g.at(shot.value.slice(0, 3))
    const variation = shot.jacobian.transpose().data.slice(0, 3)
    near(Math.sqrt(at.inner(variation, variation)), Math.sin(s), 1e-8, `s=${s}`)
  }
})

// --- Fixed steps -------------------------------------------------------------

// An eccentric Kepler orbit, starting at its nearest point. The period is 2π.
const plane = space('x, y, and momenta', 4)
const kepler = hamiltonianSystem(
  scalar(plane, (x, y, px, py) =>
    px.square().add(py.square()).mul(0.5).sub(x.square().add(y.square()).sqrt().reciprocal()),
  ),
)
const eccentricity = 0.5
const perihelion = [1 - eccentricity, 0, 0, Math.sqrt((1 + eccentricity) / (1 - eccentricity))]

const methods = { verlet, midpoint, gauss4 }
const order = { verlet: 2, midpoint: 2, gauss4: 4 }

function run(stepper, initial, to, more = {}) {
  const result = record(stepper, initial, { from: 0, to, maxSteps: 1e7, ...more })
  assert.equal(result.kind, 'complete')
  return result
}

for (const [name, method] of Object.entries(methods)) {
  test(`${name} has its stated order on a Kepler orbit`, () => {
    const error = steps => {
      const { y } = run(method(kepler, { step: (2 * Math.PI) / steps }), perihelion, 2 * Math.PI)
      return Math.hypot(...y.map((x, i) => x - perihelion[i]))
    }
    near(Math.log2(error(800) / error(1600)), order[name], 0.1)
  })

  test(`${name} retraces its steps backward`, () => {
    const stepper = method(kepler, { step: 0.02 })
    const forward = run(stepper, perihelion, 20)
    const back = record(stepper, forward.y, { from: 20, to: 0 })
    close(back.y, perihelion, 1e-11)
  })

  test(`${name} samples between steps without changing them`, () => {
    const options = { from: 0, to: 6 }
    const stepper = method(kepler, { step: 0.01 })
    const plain = integrate(stepper, perihelion, options)
    const sampled = record(stepper, perihelion, { ...options, sampleAt: [0.01, 1.234, 6] })
    assert.deepEqual(sampled.y, plain.y)
    close(sampled.trajectory.evaluate(1.234), [...sampled.values.slice(4, 8)], 0)
    // A finer run supplies the reference for the interpolant.
    const fine = run(method(kepler, { step: 0.0025 }), perihelion, 6).trajectory
    close(sampled.trajectory.evaluate(1.234), [...fine.evaluate(1.234)], 1e-3)
  })
}

test('steps stay on their lattice, and rewinding repeats one', () => {
  const stepper = verlet(kepler, { step: 0.1 })
  stepper.reset(0, Float64Array.from(perihelion))
  for (let i = 0; i < 1000; i++) assert.equal(stepper.step(), 'ok')
  assert.equal(stepper.t, 1000 * 0.1)
  const after = stepper.y.slice()
  stepper.rewind()
  assert.equal(stepper.step(), 'ok')
  assert.deepEqual(stepper.y, after)
  assert.equal(stepper.t, 1000 * 0.1)

  assert.equal(stepper.step(100.05), 'ok')
  assert.equal(stepper.t, 100.05)
  // Undo the shortened step, then take a full one from where it began.
  stepper.rewind()
  assert.equal(stepper.step(), 'ok')
  near(stepper.t, 100.1, 1e-12)
  stepper.rewind()
  assert.equal(stepper.step(100.05), 'ok')
  assert.equal(stepper.t, 100.05)
  assert.equal(stepper.step(100.05), 'reachedLimit')
  assert.equal(stepper.step(), 'ok')
  near(stepper.t, 100.15, 1e-12)
})

test('a step too small to change the time is reported', () => {
  for (const method of [verlet, gauss4]) {
    const { reason } = integrate(method(kepler, { step: 0.5 }), perihelion, {
      from: 1e17,
      to: 1e17 + 1000,
    })
    assert.equal(reason, 'stepTooSmall')
  }
})

test('events work on fixed steps', () => {
  const stepper = gauss4(kepler, { step: 0.01 })
  const crossing = { name: 'axis', g: (_t, y) => y[1], direction: -1 }
  const { events } = run(stepper, perihelion, 8, { events: [crossing] })
  assert.equal(events.length, 1)
  near(events[0].t, Math.PI, 1e-6)
  near(events[0].y[0], -1.5, 1e-6)
})

test('verlet refuses a Hamiltonian that does not separate', () => {
  assert.throws(() => verlet(pendulum, { step: 0.01 }), /midpoint/)
  assert.throws(() => midpoint(pendulum, { step: 0 }), /positive/)
})

test('an implicit step that cannot be solved is reported', () => {
  const stiff = hamiltonianSystem(
    scalar(space('x, p', 2), (x, p) => x.square().mul(5000).add(p.square().mul(0.5))),
  )
  for (const method of [midpoint, gauss4]) {
    const result = integrate(method(stiff, { step: 1 }), [1, 0], { from: 0, to: 10 })
    assert.equal(result.reason, 'nonFinite')
    assert.equal(result.t, 0)
  }
})

test('implicit steps are solved to rounding for states of any size', () => {
  // Position and momentum have different scales, so corrections shrink only
  // every second iteration. Both methods conserve this quadratic energy.
  const uneven = hamiltonianSystem(
    scalar(space('x, p', 2), (x, p) => x.square().mul(0.005).add(p.square().mul(50))),
  )
  for (const method of [midpoint, gauss4]) {
    for (const size of [1, 1e-6, 1e-12]) {
      const start = [size, 0.005 * size]
      const { kind, y } = integrate(method(uneven, { step: 0.1 }), start, { from: 0, to: 100 })
      assert.equal(kind, 'complete')
      near(uneven.energy(y) / uneven.energy(start), 1, 1e-12, `${method.name}, size ${size}`)
    }
  }
})

test('an implicit step that diverges is reported for a small state too', () => {
  const oscillator = hamiltonianSystem(
    scalar(space('x, p', 2), (x, p) => x.square().add(p.square()).mul(0.5)),
  )
  for (const method of [midpoint, gauss4]) {
    const result = integrate(method(oscillator, { step: 4 }), [1e-13, 0], { from: 0, to: 40 })
    assert.equal(result.reason, 'nonFinite')
    assert.equal(result.t, 0)
  }
})

// Largest energy error in the first and in the last tenth of a run.
function energyErrors(system, stepper, start, to) {
  const initial = system.energy(start)
  let early = 0
  let late = 0
  stepper.reset(0, Float64Array.from(start))
  while (stepper.t < to) {
    assert.equal(stepper.step(to), 'ok')
    const error = Math.abs(system.energy(stepper.y) - initial)
    if (stepper.t < 0.1 * to) early = Math.max(early, error)
    if (stepper.t > 0.9 * to) late = Math.max(late, error)
  }
  return { early, late }
}

test('the energy of a chaotic double pendulum stays bounded', () => {
  const { late } = energyErrors(pendulum, gauss4(pendulum, { step: 0.05 }), [2, -0.5, 0, 0], 500)
  assert.ok(late < 1e-4, `${late}`)
})

test('on a Kepler orbit the adaptive energy error grows and the Verlet error does not', () => {
  const to = 400 * Math.PI
  const symplectic = energyErrors(kepler, verlet(kepler, { step: 0.02 }), perihelion, to)
  const adaptive = energyErrors(
    kepler,
    new Dop853(kepler, { rtol: 1e-6, atol: 1e-6 }),
    perihelion,
    to,
  )
  assert.ok(
    symplectic.late < 1.05 * symplectic.early,
    `Verlet ${symplectic.early} then ${symplectic.late}`,
  )
  assert.ok(symplectic.late < 1e-3)
  assert.ok(adaptive.late > 5 * adaptive.early, `adaptive ${adaptive.early} then ${adaptive.late}`)
})

// --- Static spacetimes -------------------------------------------------------

const position = space('x, y, z', 3)

// Schwarzschild again, with r = |x|: the metric stretches the radial direction.
const blackHole = staticSpacetime(
  scalar(position, (x, y, z) => radius(x, y, z).reciprocal().mul(-2).add(1)),
  metricOn(position, (...x) => {
    const r = radius(...x)
    const extra = r.sub(2).reciprocal().mul(2).div(r.square())
    return x.map((a, i) => x.map((b, j) => extra.mul(a.mul(b)).add(i === j ? 1 : 0)))
  }),
)

function radius(x, y, z) {
  return x.square().add(y.square()).add(z.square()).sqrt()
}

test('Cartesian and spherical Schwarzschild are the same metric', () => {
  const toCartesian = formula(events, blackHole.metric.space, (t, r, theta, phi) => [
    t,
    r.mul(theta.sin()).mul(phi.cos()),
    r.mul(theta.sin()).mul(phi.sin()),
    r.mul(theta.cos()),
  ])
  const q = [3, 5, 1.1, 0.4]
  close(
    pullback(toCartesian, blackHole.metric).at(q).matrix.data,
    schwarzschild.at(q).matrix.data,
    1e-14,
  )
})

test('light follows geodesics of the optical metric, with time as arc length', () => {
  const x = [12, 1, -2]
  const direction = [-1, 0.45, 0.1]
  const velocity = blackHole.light(x, direction)
  near(blackHole.metric.at([0, ...x]).inner(velocity, velocity), 0, 1e-15)

  const ray = blackHole.metric.geodesic([0, ...x], velocity, 30)
  const time = ray.at(30).point[0]
  const path = blackHole.optical.geodesic(
    x,
    direction.map(d => d / velocity[0]),
    time,
  )
  for (const s of [5, 10, 20, 30]) {
    const [t, ...place] = ray.at(s).point
    close(path.at(t).point, place, 1e-7, `s=${s}`)
  }
})

test('light aimed into the hole stops at the horizon with a reason', () => {
  const x = [15, 0, 0]
  const ray = blackHole.metric.geodesic([0, ...x], blackHole.light(x, [-1, 0, 0]), 20, {
    maxSteps: 500,
  })
  // Radially r = 15 − s in the affine parameter, so the horizon r = 2 is at s = 13.
  assert.equal(ray.reason, 'tooManySteps')
  assert.ok(ray.t < 13)
  near(ray.t, 13, 1e-3)
})

test('a ray that cannot leave its coordinates runs up to their edge at any tolerance', () => {
  // The root is not real for r < 2, so a long step often reaches where it fails.
  const g = metricOn(space('r, phi', 2), r => {
    const N = r.reciprocal().mul(-2).add(1).sqrt()
    return diagonal(N.square().square().reciprocal(), r.div(N).square())
  })
  for (const r of [3, 4, 6, 10.3]) {
    for (const tolerance of [1e-3, 1e-6]) {
      const ray = g.geodesic([r, 0], [2 / r - 1, 0], 100, { tolerance })
      assert.notEqual(ray.kind, 'complete')
      near(ray.at(ray.t).point[0], 2, 1e-9, `r=${r}, tolerance ${tolerance}, ${ray.reason}`)
    }
  }
})

test('light agrees with the equation x″ = −3M |x × x′|² x/r⁵ used in World', () => {
  const x = [15, 0, 0]
  const direction = [-3.5, 1.5, 0.5]
  const impulse = {
    dimension: 6,
    rhs(_s, [x, y, z, u, v, w], out) {
      const L2 = (y * w - z * v) ** 2 + (z * u - x * w) ** 2 + (x * v - y * u) ** 2
      const pull = (-3 * L2) / Math.hypot(x, y, z) ** 5
      out.set([u, v, w, pull * x, pull * y, pull * z])
    },
  }
  const tolerance = 1e-12
  const ray = blackHole.metric.geodesic([0, ...x], blackHole.light(x, direction), 5, { tolerance })
  const solver = new Dop853(impulse, { rtol: tolerance, atol: tolerance })
  const reference = record(solver, [...x, ...direction], { from: 0, to: 5 }).trajectory
  assert.equal(ray.kind, 'complete')
  for (const s of [1, 2, 3, 4, 5]) {
    close(ray.at(s).point.slice(1), [...reference.evaluate(s).slice(0, 3)], 1e-7, `s=${s}`)
  }
})

test('light between two extremal holes agrees with the light cone of the kit', () => {
  const holes = [
    { center: [-2, 0], mass: 1 },
    { center: [2, 0], mass: 0.7 },
  ]
  const slice = space('x, y', 2)
  // Majumdar–Papapetrou: ds² = −U⁻² dt² + U² (dx² + dy²).
  const potential = (x, y) =>
    holes.reduce(
      (U, { center: [a, b], mass }) =>
        U.add(x.sub(a).square().add(y.sub(b).square()).sqrt().reciprocal().mul(mass)),
      x.constant(1),
    )
  const pair = staticSpacetime(
    scalar(slice, (x, y) => potential(x, y).square().reciprocal()),
    metricOn(slice, (x, y) => diagonal(potential(x, y).square(), potential(x, y).square())),
  )
  const start = [0.3, -1.2]
  const time = 16
  const rows = 4
  const cone = mpLightCone(holes, start, {
    time,
    steps: rows,
    edgeTol: 10,
    initialRays: 16,
    maxRays: 16,
  })
  for (const [i, angle] of cone.angles.entries()) {
    const direction = [Math.cos(angle), Math.sin(angle)]
    const [rate] = pair.light(start, direction)
    const ray = pair.optical.geodesic(
      start,
      direction.map(d => d / rate),
      time,
    )
    for (let row = 1; row <= rows; row++) {
      const k = 3 * (row * cone.angles.length + i)
      close(
        ray.at((row * time) / rows).point,
        [...cone.values.slice(k, k + 2)],
        1e-7,
        `ray ${i}, row ${row}`,
      )
    }
  }
})

test('light needs a lapse and a direction', () => {
  assert.throws(() => blackHole.light([1, 0, 0], [1, 0, 0]), /outside every horizon/)
  assert.throws(() => blackHole.light([2, 0, 0], [1, 0, 0]), /outside every horizon/)
  assert.throws(() => blackHole.light([5, 0, 0], [0, 0, 0]), /nonzero direction/)
  assert.throws(() => staticSpacetime(height, blackHole.space), /squared lapse/)
})

test('the optical metric exists only outside a horizon', () => {
  assert.throws(() => blackHole.optical.at([1, 0, 0]), /nonfinite/)
  assert.throws(() => blackHole.optical.geodesic([1, 0, 0], [0, 0.1, 0], 1), /nonfinite/)
})
