import assert from 'node:assert/strict'
import test from 'node:test'
import { Dop853, matrix, record } from 'kit/math'
import { formula, scalar, space } from 'kit/math/functions'
import {
  Locked,
  SingularPose,
  drag,
  dynamics,
  gaussCurvature,
  mechanism,
  motions,
  secondForm,
  sectionalCurvature,
} from 'kit/math/mechanisms'
import { mechanicalSystem, pullback } from 'kit/math/motion'
import { sparseCholesky } from '../../kit/math/mechanisms/cholesky.ts'
import { coupled, octa, platform } from '../../experiments/math/linkages/examples.ts'
import { linkage } from '../../experiments/math/linkages/graph.ts'

const { PI, cos, sin, hypot, sqrt } = Math

function near(actual, expected, tolerance, message = '') {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message} ${actual} vs ${expected}`)
}
function apart(p, q) {
  assert.equal(p.length, q.length)
  return hypot(...Array.from(p, (x, i) => x - q[i]))
}
/** Repeatable numbers in [0, 1). */
function randomNumbers(seed) {
  let state = seed
  return () => {
    state = (state * 48271) % 2147483647
    return state / 2147483647
  }
}
const push = arm => Float64Array.from(arm.start, (_, i) => sin(2.3 * i + 1))

// --- Examples ------------------------------------------------------------------

/** Rods hanging in a line from a pin, at angles from straight down. */
function pendulum(lengths, angles, masses) {
  const points = [[0, 0]]
  lengths.forEach((l, i) => {
    const [x, y] = points[i]
    points.push([x + l * sin(angles[i]), y - l * cos(angles[i])])
  })
  return mechanism({ points, pins: [0], bars: lengths.map((_, i) => [i, i + 1]) }, masses)
}

/** Four unit rods between pins at distance L. */
function fourRods(L, masses) {
  return mechanism(
    {
      points: [
        [0, 0],
        [0.1, 0.9],
        [L / 2, 1.3],
        [L - 0.2, 0.8],
        [L, 0],
      ],
      pins: [0, 4],
      bars: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
      ],
      lengths: [1, 1, 1, 1],
    },
    masses,
  )
}

/** Pins at (0, 0) and (2, 0), with the coupler above as long as the ground. */
function parallelogram(angle, coupler = 2) {
  const [x, y] = [cos(angle), sin(angle)]
  return mechanism({
    points: [
      [0, 0],
      [x, y],
      [x + 2, y],
      [2, 0],
    ],
    pins: [0, 3],
    bars: [
      [0, 1],
      [1, 2],
      [2, 3],
    ],
    lengths: [1, coupler, 1],
  })
}

/** The crank turns fully and the rocker does not, so the poses form two loops,
 * told apart by the side of the coupler on which the last pin lies. */
const crankRocker = mechanism({
  points: [
    [0, 0],
    [1, 0],
    [1.5, 1.5],
    [3, 0],
  ],
  pins: [0, 3],
  bars: [
    [0, 1],
    [1, 2],
    [2, 3],
  ],
  lengths: [1, 3.2, 2],
})
function loopOf(pose) {
  const [, , ax, ay, bx, by, px, py] = pose
  return Math.sign((bx - ax) * (py - by) - (by - ay) * (px - bx))
}

// --- Building ------------------------------------------------------------------

test('a graph from the linkage study gives the same bars and the same poses', () => {
  for (const kind of ['bricard', 'locked']) {
    const graph = octa(kind)
    const arm = mechanism(graph)
    const study = linkage(graph)
    assert.deepEqual(arm.joints(arm.start), graph.points)
    assert.deepEqual(arm.lengths, study.lengths)
    assert.equal(arm.inspect(arm.start).rank, study.inspect(study.seed).rank)
  }
})

test('with lengths, a rough drawing is corrected to a pose', () => {
  const arm = fourRods(3)
  assert.ok(arm.residual(arm.start) < 1e-14)
  const [a, b, c, d, e] = arm.joints(arm.start)
  for (const [p, q] of [
    [a, b],
    [b, c],
    [c, d],
    [d, e],
  ])
    near(hypot(p[0] - q[0], p[1] - q[1]), 1, 1e-14)
  assert.deepEqual(
    [a, e],
    [
      [0, 0],
      [3, 0],
    ],
  )
  assert.throws(() => fourRods(4.1), /no pose/)
})

test('bad graphs, masses, poses and velocities are refused', () => {
  const graph = {
    points: [
      [0, 0],
      [1, 0],
      [2, 1],
    ],
    pins: [0],
    bars: [
      [0, 1],
      [1, 2],
    ],
  }
  const build = (change, masses) => () => mechanism({ ...graph, ...change }, masses)
  assert.throws(build({ points: [[0], [1], [2]] }), /plane or in space/)
  assert.throws(
    build({
      points: [
        [0, 0],
        [1, NaN],
        [2, 1],
      ],
    }),
    /finite/,
  )
  assert.throws(build({ bars: [[0, 3]] }), /no joint 3/)
  assert.throws(build({ bars: [[1, 1]] }), /itself/)
  assert.throws(build({ pins: [0, 1, 2] }), /pinned/)
  assert.throws(build({ lengths: [1] }), /one length/)
  assert.throws(build({ pins: [0, 1], lengths: [2, 1] }), /between its two pins/)
  assert.throws(build({}, { jointMass: [1, 0, 1] }), /Joint 1 can move but has no mass/)
  assert.throws(build({}, { barMass: -1 }), /mass/)
  const arm = mechanism(graph)
  assert.throws(() => arm.at(Float64Array.of(0, 0, 1, 0, 3, 1)), /Not a pose/)
  assert.throws(() => arm.at(arm.start).project([1, 2]), /6 components/)
  assert.throws(() => drag(arm, arm.start, 0, [1, 1]), /cannot be dragged/)
  assert.throws(() => dynamics(arm, { step: 0 }), /step/)
  assert.throws(() => dynamics(arm, { step: 0.1, gravity: [0, 0, -1] }), /2 components/)
})

test('a loose bar has the kinetic energy of a rigid rod', () => {
  // Center of mass velocity (u, w), spin s: mass |(u, w)|²/2 + (mass l²/12) s²/2.
  const [mass, l, u, w, s] = [3, 2, 0.7, -0.4, 1.3]
  const arm = mechanism(
    {
      points: [
        [0, 0],
        [l, 0],
      ],
      pins: [],
      bars: [[0, 1]],
    },
    { jointMass: 0, barMass: mass },
  )
  const v = Float64Array.of(u, w - (s * l) / 2, u, w + (s * l) / 2)
  near(arm.inner(v, v), mass * (u * u + w * w) + ((mass * l * l) / 12) * s * s, 1e-14)
})

test('the kinetic metric ignores what a velocity says about pins', () => {
  const arm = fourRods(3, { barMass: 0.7 })
  const v = push(arm)
  const still = v.map((x, i) => (i < 2 || i >= 8 ? 0 : x))
  near(arm.inner(v, v), arm.inner(still, still), 1e-14)
})

test('a speed can be asked for whatever the unit of mass', () => {
  for (const mass of [1e-30, 1, 1e30]) {
    const arm = pendulum([1], [0.3], { jointMass: mass })
    const law = dynamics(arm, { step: 0.01 })
    const speed = sqrt(mass)
    near(hypot(...law.launch(arm.start, [0, 0, 1, 0], speed).slice(4)), 1, 1e-14)
    const along = [0, 0, sin(0.3), -cos(0.3)]
    assert.throws(() => law.launch(arm.start, along, speed), /no motion in that direction/)
    assert.throws(() => law.launch(arm.start, [0, 0, 1, 0], NaN), /finite speed/)
  }
})

test('sparse Cholesky agrees with a dense solve and a dense inverse', () => {
  // Nodes of a braced ring, so that elimination fills in some entries.
  const n = 14
  const gap = (i, j) => Math.min((i - j + n) % n, (j - i + n) % n)
  const linked = (i, j) => [0, 1, 5].includes(gap(i, j))
  // Some linked entries are zero, which must not be mistaken for missing ones.
  const entry = (i, j) => (i === j ? 5 : linked(i, j) && (i * j) % 3 ? sin(i + j) : 0)
  const dense = matrix(
    Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => entry(i, j))),
  )
  const factors = sparseCholesky(n, linked)(entry)
  const b = Float64Array.from({ length: n }, (_, i) => cos(i))
  assert.ok(apart(factors.solve(b), dense.solve(b).data) < 1e-14)

  const B = (i, j) => (linked(i, j) ? 1 / (1 + i + j) : 0)
  let trace = 0
  for (let j = 0; j < n; j++) {
    const column = dense.solve(Float64Array.from({ length: n }, (_, i) => B(i, j)))
    trace += column.get(j)
  }
  near(factors.traceOfInverseTimes(B), trace, 1e-14)
  assert.equal(
    sparseCholesky(2, () => true)((i, j) => (i === j ? 1 : 2)),
    undefined,
  )
})

// --- Motion --------------------------------------------------------------------

test('a double pendulum moves as it does in angles', () => {
  const angles = space('angles from vertical', 2)
  const bobs = formula(angles, space('positions', 4), (a, b) => {
    const x = a.sin()
    const y = a.cos().mul(-1)
    return [x, y, x.add(b.sin()), y.sub(b.cos())]
  })
  const height = scalar(angles, (a, b) => a.cos().mul(-2).sub(b.cos()))
  const system = mechanicalSystem(pullback(bobs), height)
  const exact = record(
    new Dop853(system, { rtol: 1e-12, atol: 1e-12 }),
    system.state([2.1, -0.5], [0, 0]),
    { from: 0, to: 5 },
  )
  const [a, b] = exact.y

  const arm = pendulum([1, 1], [2.1, -0.5])
  const law = dynamics(arm, { step: 0.005, gravity: [0, -1], order: 4 })
  const start = law.launch(arm.start)
  const run = law.run(start, 5)
  assert.equal(run.kind, 'complete')
  const expected = [0, 0, sin(a), -cos(a), sin(a) + sin(b), -cos(a) - cos(b)]
  assert.ok(apart(run.at(5).pose, expected) < 1e-7)
  near(law.energy(start), system.energy([2.1, -0.5, 0, 0]), 1e-14)
})

test('periods of pendulums, by the arithmetic–geometric mean', () => {
  const mean = (a, b) => (Math.abs(a - b) < 1e-15 ? a : mean((a + b) / 2, sqrt(a * b)))
  // A uniform rod swings like a point mass at two thirds of its length.
  for (const [masses, length] of [
    [{}, 1],
    [{ jointMass: 0, barMass: 1 }, 2 / 3],
  ]) {
    const arm = pendulum([1], [2], masses)
    const law = dynamics(arm, { step: 0.005, gravity: [0, -1], order: 4 })
    const bottom = { name: 'bottom', g: (_t, state) => state[2], direction: 1 }
    const { events } = law.run(law.launch(arm.start), 25, { events: [bottom] })
    near(events[1].t - events[0].t, (2 * PI * sqrt(length)) / mean(1, cos(1)), 1e-7)
  }
})

test('the methods have orders two and four, with every option on', () => {
  const arm = fourRods(3, { jointMass: [1, 0.5, 2, 1, 1], barMass: [0.3, 0, 1, 0.2] })
  const law = { gravity: [0, -1], damping: 0.3 }
  const end = (order, step) => {
    const D = dynamics(arm, { ...law, order, step })
    return D.run(D.launch(arm.start, push(arm), 1), 2).at(2).pose
  }
  const best = end(4, 0.002)
  for (const order of [2, 4]) {
    const coarse = apart(end(order, 0.025), best)
    const fine = apart(end(order, 0.0125), best)
    near(Math.log2(coarse / fine), order, 0.15)
  }
})

test('undamped motion retraces its path', () => {
  const arm = fourRods(3)
  const law = dynamics(arm, { step: 0.01, gravity: [0, -1] })
  const start = law.launch(arm.start, push(arm), 1)
  assert.ok(apart(law.run(law.run(start, 3).y, -3).y, start) < 1e-11)
})

test('damping slows free motion along the same path', () => {
  const arm = fourRods(3, { barMass: 1 })
  const c = 0.4
  const damped = dynamics(arm, { step: 0.005, damping: c, order: 4 })
  const free = dynamics(arm, { step: 0.005, order: 4 })
  const start = free.launch(arm.start, push(arm), 1)
  const slowed = damped.run(start, 5)
  near(damped.energy(slowed.y), Math.exp(-2 * c * 5) / 2, 1e-8)
  const distance = (1 - Math.exp(-c * 5)) / c
  assert.ok(apart(slowed.at(5).pose, free.run(start, distance).at(distance).pose) < 1e-7)
})

/** The largest energy error in each fourth of a run. */
function energyErrors(law, start, step, time) {
  const run = law.run(start, time)
  assert.equal(run.kind, 'complete')
  const worst = [0, 0, 0, 0]
  const steps = Math.round(time / step)
  for (let i = 0; i < steps; i++) {
    const error = Math.abs(law.energy(run.trajectory.evaluate(i * step)) - law.energy(start))
    const quarter = Math.floor((4 * i) / steps)
    worst[quarter] = Math.max(worst[quarter], error)
  }
  return { run, worst }
}

test('energy does not drift in a long run', () => {
  const arm = fourRods(3, { barMass: 0.5 })
  const law = dynamics(arm, { step: 0.01, gravity: [0, -1] })
  const { run, worst } = energyErrors(law, law.launch(arm.start, push(arm), 1), 0.01, 200)
  assert.equal(run.halvings, 0)
  assert.ok(Math.max(...worst) < 0.02, String(worst))
  assert.ok(worst[3] < 1.5 * worst[0], String(worst))
  assert.ok(arm.residual(run.at(200).pose) < 1e-14)
})

test('halving steps does not leak energy', () => {
  // Halving on a test at the start of each step alone gives an error near 1 here.
  const arm = fourRods(3, { barMass: 0.5 })
  const law = dynamics(arm, { step: 0.04, gravity: [0, -1] })
  const { run, worst } = energyErrors(law, law.launch(arm.start, push(arm), 1), 0.04, 125)
  assert.ok(run.halvings > 10, String(run.halvings))
  assert.ok(Math.max(...worst) < 0.2, String(worst))
})

test('one law can follow a second motion in the middle of a first', () => {
  const arm = fourRods(3)
  const law = dynamics(arm, { step: 0.05, gravity: [0, -1] })
  const start = law.launch(arm.start, push(arm), 1)
  const lookAhead = { name: 'look ahead', g: (_t, state) => law.run(state, 0.1).y[4] - 1.5 }
  const run = law.run(start, 1, { events: [lookAhead] })
  assert.equal(run.kind, 'complete')
  assert.deepEqual(run.y, law.run(start, 1).y)
})

test('a speed far too large for the step gives up instead of halving forever', () => {
  const arm = fourRods(3)
  const law = dynamics(arm, { step: 0.1 })
  const run = law.run(law.launch(arm.start, push(arm), 1e5), 1, { maxSteps: 2000 })
  assert.equal(run.reason, 'tooManySteps')
  assert.deepEqual(run.y.slice(0, 10), arm.start)
})

test('a run that an event stops can be continued', () => {
  for (const arm of [fourRods(3), mechanism(octa('bricard'))]) {
    const n = arm.start.length
    const law = dynamics(arm, { step: 0.05 })
    const start = law.launch(arm.start, push(arm), 1)
    const along = state => state[n - arm.dimension - 2] // a coordinate of a joint that moves
    const middle = along(law.run(start, 0.77).y)
    const stop = { name: 'stop', g: (_t, state) => along(state) - middle, terminal: true }
    const run = law.run(start, 2, { events: [stop] })
    assert.ok(run.endedBy)
    // Interpolation alone misses the bars by about 10⁻⁷ here.
    assert.ok(arm.residual(run.y.slice(0, n)) < 1e-14)
    assert.ok(arm.residual(run.at(run.t).pose) < 1e-14)
    assert.ok(apart(run.y, run.events[0].y) < 1e-5)
    assert.equal(law.run(run.y, 0.5).kind, 'complete')
  }
})

test('without pins, momentum and angular momentum are conserved', () => {
  const arm = mechanism(
    { ...octa('bricard'), pins: [] },
    { jointMass: [1, 2, 1, 1, 0.5, 1], barMass: 0.5 },
  )
  const law = dynamics(arm, { step: 0.01 })
  const start = law.launch(arm.start, push(arm), 1)
  function momenta(state) {
    const pose = state.subarray(0, 18)
    const velocity = state.subarray(18)
    return [0, 1, 2].flatMap(k => {
      const [a, b] = [(k + 1) % 3, (k + 2) % 3]
      const along = pose.map((_, i) => Number(i % 3 === k))
      const around = pose.map((_, i) =>
        i % 3 === a ? -pose[i - a + b] : i % 3 === b ? pose[i - b + a] : 0,
      )
      return [arm.inner(along, velocity), arm.inner(around, velocity)]
    })
  }
  const run = law.run(start, 20)
  assert.equal(run.kind, 'complete')
  assert.ok(apart(momenta(run.y), momenta(start)) < 1e-12)
  // It flexes as it tumbles: the distance between opposite corners changes.
  const diagonal = pose => hypot(...[0, 1, 2].map(k => pose[k] - pose[9 + k]))
  const lengths = Array.from({ length: 200 }, (_, i) => diagonal(run.at(i / 10).pose))
  assert.ok(Math.max(...lengths) - Math.min(...lengths) > 0.2)
})

// --- Flexing, locking and singular poses ------------------------------------------

test('Bricard’s octahedron flexes all the way around a closed curve', () => {
  const arm = mechanism(octa('bricard'))
  assert.equal(arm.inspect(arm.start).kind, 'redundant')
  const law = dynamics(arm, { step: 0.01 })
  const start = law.launch(arm.start, push(arm), 1)
  const velocity = start.slice(18)
  const passed = {
    name: 'passed the start',
    g: (_t, state) =>
      arm.inner(
        state.subarray(0, 18).map((x, i) => x - arm.start[i]),
        velocity,
      ),
    direction: 1,
  }
  const run = law.run(start, 24, { events: [passed] })
  assert.equal(run.kind, 'complete')
  const back = run.events.find(({ y }) => apart(y.subarray(0, 18), arm.start) < 1e-6)
  near(back.t, 23.826, 2e-3) // speed 1, so this is the length of the curve
  // At the ends of steps all 12 bars have their lengths, though only 8 are solved for.
  for (let t = 0; t <= 24; t++) assert.ok(arm.residual(run.at(t).pose) < 1e-13)
})

test('a pose is not called singular while other bars would serve', () => {
  // Around the curve the best eight bars have a margin of at least 0.0749, but
  // the eight chosen at the start fall below that.
  const arm = mechanism(octa('bricard'), { smallestMargin: 0.0734 })
  const law = dynamics(arm, { step: 0.02 })
  assert.equal(law.run(law.launch(arm.start, push(arm), 1), 24).kind, 'complete')
})

test('the locked octahedron can start to move, and refuses', () => {
  const arm = mechanism(octa('locked'))
  const { kind, motions: starts, stresses } = arm.inspect(arm.start)
  assert.equal(kind, 'locked')
  assert.equal(starts.length, 1)
  assert.equal(stresses.length, 1)
  const law = dynamics(arm, { step: 0.01, gravity: [0, 0, -1] })
  const run = law.run(law.launch(arm.start, push(arm), 1), 1)
  assert.equal(run.reason, 'locked')
  assert.equal(run.t, 0)
  for (const joint of [3, 4, 5]) {
    for (const target of [
      [2, 2, 2],
      [-1, 0, 3],
      [0, 0, -2],
    ]) {
      assert.ok(apart(drag(arm, arm.start, joint, target).pose, arm.start) < 1e-3)
    }
  }
})

test('coasting with one leg of a platform free finds its four poses', () => {
  // The poses of docs/library/linkage-branches.md: the height of joint 2, its
  // rate of change with leg 5, and the signs of the rates for all six legs.
  const table = [
    [2.6, -0.836086, '+-++-+'],
    [2.289803, 2.59295, '-++-++'],
    [2.005481, 0.782483, '--+-++'],
    [1.691745, -0.76417, '+-+--+'],
  ]
  const { graph, legs } = platform()
  const frame = graph.bars.length
  const bars = [...graph.bars, ...legs]
  const whole = mechanism({ ...graph, bars })
  const loose = mechanism({ ...graph, bars: bars.filter((_, i) => i !== frame + 4) })
  const law = dynamics(loose, { step: 0.01 })
  const leg = pose => hypot(...[0, 1, 2].map(k => pose[12 + k] - pose[30 + k]))
  const length = leg(loose.start)
  const refit = { name: 'leg fits', g: (_t, state) => leg(state) - length }
  const { events } = law.run(law.launch(loose.start, push(loose), 1), 60, { events: [refit] })

  /** The change in height of joint 2 for a change in each leg: solve J v = l′. */
  function rates(pose) {
    const { J, free } = rigidityAt(whole, pose)
    const factors = J.lu()
    return legs.map((_, k) => {
      const v = factors.solve(Float64Array.from({ length: 18 }, (_, e) => Number(e === frame + k)))
      return v.get(free.indexOf(8))
    })
  }
  const poses = [loose.start, ...events.map(({ y }) => y.slice(0, 36))]
  for (const [height, rate, signs] of table) {
    const pose = poses.find(q => Math.abs(q[8] - height) < 1e-5)
    assert.ok(pose, `no pose of height ${height}`)
    const found = rates(whole.assemble(whole.joints(pose)))
    near(found[4], rate, 2e-5)
    assert.equal(found.map(x => (x > 0 ? '+' : '-')).join(''), signs)
  }
  assert.ok(poses.every(q => table.some(([height]) => Math.abs(q[8] - height) < 1e-5)))
})
function rigidityAt(arm, pose) {
  const free = Array.from(pose.keys()).filter(i => !arm.skeleton.pinned[Math.floor(i / 3)])
  const u = arm.equations.directions(pose)
  const J = matrix(
    arm.skeleton.bars.map((_, e) => {
      const row = arm.equations.forces(
        u,
        Float64Array.from(arm.skeleton.bars, (_, f) => Number(e === f)),
      )
      return free.map(i => row[i])
    }),
  )
  return { J, free }
}

test('a parallelogram coasting to its flat pose stops there and says so', () => {
  const arm = parallelogram(1)
  const law = dynamics(arm, { step: 0.01 })
  const run = law.run(law.launch(arm.start, [0, 0, 0, -1, 0, -1, 0, 0], 1), 5)
  assert.equal(run.reason, 'singular')
  const { pose } = run.at(run.t)
  assert.ok(pose[3] > 0 && pose[3] < 0.01)
  assert.equal(arm.inspect(pose).kind, 'regular')
  assert.equal(arm.inspect(pose, 0.05).kind, 'crossing')
  const flat = arm.inspect(Float64Array.of(0, 0, 1, 0, 3, 0, 2, 0))
  assert.equal(flat.kind, 'crossing')
  assert.equal(flat.rank, 2)
  assert.equal(flat.motions.length, 2)
  // A run from the last good state stops at once, and still answers.
  assert.equal(law.run(run.y, 0.1).reason, 'singular')
})

test('no launch ever takes a parallelogram through its flat pose', () => {
  const random = randomNumbers(3)
  const arm = parallelogram(1)
  for (let i = 0; i < 40; i++) {
    const law = dynamics(arm, { step: 0.005 + 0.03 * random(), gravity: [0, -random()] })
    const run = law.run(law.launch(arm.start, [0, 0, sin(1), -cos(1), 0, 0, 0, 0], 2 + random()), 8)
    assert.equal(run.reason, 'singular')
  }
  // With the coupler slightly short there is no singular pose, and it goes through.
  const near = parallelogram(1, 1.95)
  const law = dynamics(near, { step: 0.01 })
  assert.equal(law.run(law.launch(near.start, [0, 0, 0, -1, 0, -1, 0, 0], 1), 3).kind, 'complete')
})

test('four rods folded flat are at a crossing, and nothing starts there', () => {
  const arm = mechanism({
    points: [
      [0, 0],
      [1, 0],
      [2, 0],
      [1, 0],
      [2, 0],
    ],
    pins: [0, 4],
    bars: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  })
  const { kind, rank, motions: starts } = arm.inspect(arm.start)
  assert.deepEqual([kind, rank, starts.length], ['crossing', 3, 3])
  assert.throws(() => dynamics(arm, { step: 0.01 }).launch(arm.start), SingularPose)
  assert.equal(drag(arm, arm.start, 1, [0, 1]).reason, 'singular')
})

test('the straight line of Peaucellier, up to the poses where his linkage folds flat', () => {
  // Joints O and Q are fixed, and |OQ| = |QP| = 1 keeps P on a circle through O.
  // Then |OP||OR| = 3² − 1.5², so R moves on the line x = 3.375.
  const place = angle => {
    const P = [1 + cos(angle), sin(angle)]
    const d = hypot(...P)
    const [x, y] = [P[0] / d, P[1] / d]
    const along = (3 * 3 - 1.5 * 1.5 + d * d) / (2 * d)
    const across = sqrt(Math.max(0, 9 - along * along))
    const A = [along * x - across * y, along * y + across * x]
    const B = [along * x + across * y, along * y - across * x]
    return [[0, 0], [1, 0], P, A, B, [A[0] + B[0] - P[0], A[1] + B[1] - P[1]]]
  }
  const bars = [
    [1, 2],
    [0, 3],
    [0, 4],
    [2, 3],
    [2, 4],
    [3, 5],
    [4, 5],
  ]
  const arm = mechanism({ points: place(0.5), pins: [0, 1], bars })
  const law = dynamics(arm, { step: 0.01 })
  for (const time of [20, -20]) {
    const run = law.run(law.launch(arm.start, arm.inspect(arm.start).motions[0], 1), time)
    for (let k = 0; k <= 100; k++) near(run.at((run.t * k) / 100).pose[10], 3.375, 1e-7)
    // |OP| falls to 1.5, where A and B meet.
    assert.equal(run.reason, 'singular')
    near(hypot(run.y[4], run.y[5]), 1.5, 1e-3)
  }
  // There two bars depend on the others, which is more than the test can settle.
  const flat = mechanism({ points: place(2 * Math.acos(0.75)), pins: [0, 1], bars })
  const { kind, rank, stresses } = flat.inspect(flat.start)
  assert.deepEqual([kind, rank, stresses.length], ['undecided', 5, 2])
})

test('turning as a whole does not hide what the shape can do', () => {
  // A rhombus drawn flat, with a pin at one corner, on one side, and nowhere.
  const flat = {
    points: [
      [0, 0],
      [1, 0],
      [2, 0],
      [1, 0],
    ],
    bars: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
    ],
  }
  for (const [pins, freedom] of [
    [[0, 1], 2],
    [[0], 3],
    [[], 5],
  ]) {
    const arm = mechanism({ ...flat, pins })
    const { kind, motions: starts } = arm.inspect(arm.start)
    assert.deepEqual([kind, starts.length], ['crossing', freedom])
  }
  for (const [kind, expected] of [
    ['bricard', 'redundant'],
    ['locked', 'locked'],
  ]) {
    const arm = mechanism({ ...octa(kind), pins: [] })
    const found = arm.inspect(arm.start)
    assert.deepEqual([found.kind, found.motions.length], [expected, 7])
  }
  // A rod with a joint on it, in line. The joint cannot leave the line, but the
  // independent bars alone would let it, so swinging this is refused.
  const inLine = mechanism({
    points: [
      [0, 0],
      [1, 0],
      [2, 0],
    ],
    pins: [0],
    bars: [
      [0, 1],
      [1, 2],
      [0, 2],
    ],
  })
  assert.equal(inLine.inspect(inLine.start).kind, 'locked')
  const law = dynamics(inLine, { step: 0.01, gravity: [0, -1] })
  assert.equal(law.run(law.launch(inLine.start), 1).reason, 'locked')
})

test('the kind of a pose does not depend on the unit of length or the origin', () => {
  const flat = [
    [0, 0],
    [1, 0],
    [4, 0],
    [3, 0],
  ]
  const bars = [
    [0, 1],
    [1, 2],
    [2, 3],
  ]
  for (const unit of [1e-12, 1e-6, 1, 1e6, 1e12]) {
    for (const far of [0, 1e4]) {
      const points = flat.map(([x, y]) => [unit * (x + far), y])
      const pinned = mechanism({ points, pins: [0, 3], bars })
      const swinging = mechanism({ points, pins: [0], bars: [...bars, [3, 0]] })
      assert.equal(pinned.inspect(pinned.start).kind, 'crossing', `unit ${unit}, ${far} away`)
      assert.equal(swinging.inspect(swinging.start).kind, 'crossing', `unit ${unit}, ${far} away`)
    }
  }
})

test('eight coupled octahedra: 72 free coordinates, 78 bars of which 70 are independent', () => {
  const arm = mechanism(coupled(8))
  const { kind, rank, motions: starts } = arm.inspect(arm.start)
  assert.deepEqual([kind, rank, starts.length], ['redundant', 70, 2])
  const law = dynamics(arm, { step: 0.01, gravity: [0, 0, -1] })
  const run = law.run(law.launch(arm.start), 0.5)
  assert.equal(run.kind, 'complete')
  assert.ok(arm.residual(run.y.subarray(0, arm.start.length)) < 1e-12)
})

// --- Dragging ------------------------------------------------------------------

test('two bars are dragged to the nearest point they reach', () => {
  // Lengths 1 and 0.6 reach exactly the distances from 0.4 to 1.6.
  const arm = pendulum([1, 0.6], [0.4, 1.3])
  const random = randomNumbers(7)
  let pose = arm.start
  for (let i = 0; i < 300; i++) {
    const angle = 2 * PI * random()
    const distance = 3 * random()
    const moved = drag(arm, pose, 2, [distance * cos(angle), distance * sin(angle)])
    near(moved.gap, Math.max(0, distance - 1.6, 0.4 - distance), 1e-9, moved.reason)
    if (random() < 0.5) pose = moved.pose
  }
})

test('a drag far from the origin still arrives', () => {
  for (const far of [0, 1e5, 1e9]) {
    const arm = mechanism({
      points: [
        [far, 0],
        [far + 1, 0],
        [far + 1, 1],
      ],
      pins: [0],
      bars: [
        [0, 1],
        [1, 2],
      ],
    })
    const moved = drag(arm, arm.start, 2, [far + 0.5, 1])
    assert.equal(moved.kind, 'complete')
    assert.ok(moved.gap <= 1e-12 + 1e-14 * far)
  }
})

test('no step of a drag takes the joint farther away', () => {
  const random = randomNumbers(11)
  const arm = fourRods(3)
  for (let i = 0; i < 60; i++) {
    const joint = 1 + (i % 3)
    const target = [5 * random() - 1, 5 * random() - 2.5]
    let pose = arm.start
    let gap = hypot(target[0] - pose[2 * joint], target[1] - pose[2 * joint + 1])
    for (let step = 0; step < 15; step++) {
      const moved = drag(arm, pose, joint, target, { maxSteps: 1 })
      assert.ok(moved.gap <= gap + 1e-14, `${moved.gap} after ${gap}`)
      pose = moved.pose
      gap = moved.gap
    }
  }
})

test('a joint pulled straight against its bars bends out of the way', () => {
  // The pull is balanced here, but not at the nearest point.
  const hanging = pendulum([1], [0])
  assert.equal(drag(hanging, hanging.start, 1, [0, 1]).kind, 'complete')
  near(drag(hanging, hanging.start, 1, [0, 5]).gap, 4, 1e-12)
  const straight = pendulum([1, 1], [PI / 2, PI / 2])
  assert.equal(drag(straight, straight.start, 2, [1.2, 0]).kind, 'complete')
  assert.equal(drag(straight, straight.start, 2, [-1.2, 0]).kind, 'complete')
  // Pulled outward it is as near as it can be, and stays.
  const outward = drag(straight, straight.start, 2, [5, 0])
  assert.deepEqual([outward.reason, outward.pose], ['edge', straight.start])
})

test('dragging never changes branch, and correcting straight to the target does', () => {
  const random = randomNumbers(5)
  const loop = loopOf(crankRocker.start)
  let pose = crankRocker.start
  let careless = 0
  for (let i = 0; i < 500; i++) {
    const joint = 1 + Math.floor(2 * random())
    const target = [5 * random() - 1.5, 5 * random() - 2.5]
    const drawing = crankRocker.joints(pose)
    drawing[joint] = target
    const moved = drag(crankRocker, pose, joint, target)
    assert.notEqual(moved.reason, 'unfinished')
    pose = moved.pose
    assert.equal(loopOf(pose), loop)
    try {
      if (loopOf(crankRocker.assemble(drawing)) !== loop) careless++
    } catch {
      // no pose near that drawing
    }
  }
  assert.ok(careless > 25, String(careless))
})

test('a parallelogram cannot be dragged through its flat pose, and can be dragged back', () => {
  const arm = parallelogram(1)
  const down = drag(arm, arm.start, 1, [cos(-1), sin(-1)])
  assert.equal(down.reason, 'singular')
  assert.ok(down.pose[3] > 0)
  assert.equal(drag(arm, down.pose, 1, [cos(1), sin(1)]).kind, 'complete')
})

test('the longest step allowed is joined to its start by poses that are not singular', () => {
  const random = randomNumbers(2)
  for (const arm of [
    fourRods(3),
    fourRods(1.5, { barMass: 1 }),
    mechanism(octa('bricard')),
    mechanism(coupled(3)),
  ]) {
    for (let tries = 0; tries < 8; tries++) {
      const joint = arm.skeleton.pinned.findLastIndex(pin => !pin)
      const target = Array.from({ length: arm.dimension }, () => 3 * random() - 1.5)
      const { pose } = drag(arm, arm.start, joint, target, { maxSteps: 5 })
      const here = arm.at(pose)
      const raw = here.project(pose.map(() => random() - 0.5))
      const speed = sqrt(arm.inner(raw, raw))
      const along = length => raw.map(x => (x * length) / speed)
      let [good, bad] = [0, 10]
      for (let k = 0; k < 40; k++) {
        const middle = (good + bad) / 2
        if (here.canMove(along(middle))) good = middle
        else bad = middle
      }
      let previous = pose
      for (let k = 1; k <= 20; k++) {
        const { pose: next } = here.move(along((good * k) / 20))
        const jump = next.map((x, i) => x - previous[i])
        assert.ok(sqrt(arm.inner(jump, jump)) < (3 * good) / 20)
        assert.ok(arm.at(next, here).margin > here.margin / 5)
        previous = next
      }
    }
  }
})

// --- Curvature -----------------------------------------------------------------

test('a bar on a pin in space moves on a round sphere', () => {
  const [mass, length] = [3, 2]
  const arm = mechanism(
    {
      points: [
        [0, 0, 0],
        [0, 0, length],
      ],
      pins: [0],
      bars: [[0, 1]],
    },
    { jointMass: mass },
  )
  near(gaussCurvature(arm, arm.start), 1 / (mass * length * length), 1e-15)
})

test('the second fundamental form is the acceleration of free motion', () => {
  const arm = fourRods(2.5, { barMass: 0.3 })
  const h = 1e-3
  const law = dynamics(arm, { step: h, order: 4 })
  const start = law.launch(arm.start, push(arm), 1)
  const velocity = start.slice(10)
  const ahead = law.run(start, h).at(h).velocity
  const behind = law.run(start, -h).at(-h).velocity
  const expected = ahead.map((x, i) => (x - behind[i]) / (2 * h))
  assert.ok(apart(secondForm(arm, arm.start, velocity, velocity), expected) < 1e-5)
})

test('sectional curvature depends only on the plane', () => {
  const arm = mechanism({
    points: [
      [0, 0],
      [0, 1],
      [0.8, 1.6],
      [1.8, 1.5],
      [2.4, 0.8],
      [2.5, 0],
    ],
    pins: [0, 5],
    bars: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
    ],
  })
  const [v, w] = motions(arm, arm.start)
  const p = v.map((x, i) => 2 * x + w[i])
  const q = v.map((x, i) => x - 3 * w[i])
  near(sectionalCurvature(arm, arm.start, p, q), sectionalCurvature(arm, arm.start, v, w), 1e-11)
  assert.throws(() => gaussCurvature(arm, arm.start), /not 3/)
  assert.throws(() => sectionalCurvature(arm, arm.start, v, v), /independent/)
})

test('the curvature of a double pendulum, by hand', () => {
  // With unit masses and bars the metric is 2 da² + 2 cos(a − b) da db + db².
  // Its curvature is c/(2 − c²)², where c = cos(a − b), by Brioschi's formula.
  for (const bend of [0.3, 1.2, 2.5]) {
    const arm = pendulum([1, 1], [0.4 + bend, 0.4])
    const c = cos(bend)
    near(gaussCurvature(arm, arm.start), c / (2 - c * c) ** 2, 1e-14)
  }
})

test('curvature is refused where it would mean nothing', () => {
  // Velocities that stretch a bar are not tangent to the space of poses.
  const arm = pendulum([1, 1], [0.7, 0.4])
  const v = Float64Array.of(0, 0, 1, 0, 0, 0)
  const w = Float64Array.of(0, 0, 0, 1, 0, 1)
  assert.throws(() => sectionalCurvature(arm, arm.start, v, w), /bars allow/)
  assert.throws(() => secondForm(arm, arm.start, v, v), /bars allow/)
  // A rod with a joint on it, in line. To first order it has two motions.
  const inLine = mechanism({
    points: [
      [0, 0],
      [1, 0],
      [2, 0],
    ],
    pins: [0],
    bars: [
      [0, 1],
      [1, 2],
      [0, 2],
    ],
  })
  assert.equal(motions(inLine, inLine.start).length, 2)
  assert.throws(() => gaussCurvature(inLine, inLine.start), Locked)
})

/** Total curvature of the poses of four rods, averaged over lengths R of the last
 * rod in (1 − width, 1 + width). While no length L ± 1 ± 1 ± R vanishes, these
 * surfaces all have the same topology, so Gauss–Bonnet makes the average 2πχ.
 *
 * By the coarea formula the average is an integral over the 3-torus of angles
 * of the first three rods. The integrand is smooth and periodic, so equal
 * weights on a grid converge faster than any power of the spacing. */
function totalCurvature(L, width, masses, n) {
  const arm = fourRods(L, masses)
  const h = (2 * PI) / n
  const bump = R => {
    const x = (R - 1) / width
    return x * x < 1 ? Math.exp(-3 / (1 - x * x)) : 0
  }
  let area = 0
  for (let i = 0; i < 2000; i++) area += (bump(1 + width * ((i + 0.5) / 1000 - 1)) * width) / 1000

  let total = 0
  for (let index = 0; index < n ** 3; index++) {
    const angles = [Math.floor(index / n / n), Math.floor(index / n) % n, index % n].map(
      i => h * (i + 0.5),
    )
    const pose = new Float64Array(10)
    angles.forEach((t, r) => {
      pose[2 * r + 2] = pose[2 * r] + cos(t)
      pose[2 * r + 3] = pose[2 * r + 1] + sin(t)
    })
    pose[8] = L
    const [X, Y] = [L - pose[6], -pose[7]]
    const R = hypot(X, Y)
    const weight = bump(R)
    if (weight === 0 || Y < 0) continue // reflection in the axis gives the other half

    // Velocities of the three angles, their inner products g, and dR.
    const turning = angles.map((t, r) =>
      pose.map((_, i) => (i >= 2 * r + 2 && i < 8 ? (i % 2 ? cos(t) : -sin(t)) : 0)),
    )
    const g = matrix(turning.map(v => turning.map(w => arm.inner(v, w))))
    const dR = turning.map(v => -(X * v[6] + Y * v[7]) / R)
    const slope = sqrt(g.solve(dR).dot(dR) * g.det())
    total += 2 * weight * slope * curvatureOf(L, R, pose, masses)
  }
  return (total * h ** 3) / area
}
/** The curvature at a pose with a last rod of length R. */
function curvatureOf(L, R, pose, masses) {
  const points = Array.from({ length: 5 }, (_, i) => [pose[2 * i], pose[2 * i + 1]])
  const arm = mechanism(
    {
      points,
      pins: [0, 4],
      bars: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
      ],
    },
    masses,
  )
  return gaussCurvature(arm, arm.start)
}

for (const [name, L, width, masses, expected] of [
  ['−12π for L = 1, a surface of genus 4', 1, 0.6, {}, -12],
  ['4π for L = 3, a sphere', 3, 0.8, {}, 4],
  [
    '4π again with uneven masses',
    3,
    0.8,
    { jointMass: [1, 0.4, 2.5, 1, 1], barMass: [0.5, 0, 1.5, 3] },
    4,
  ],
]) {
  test(`total curvature of the poses of four rods: ${name}`, () => {
    // On 24³, 32³ and 40³ points the first is off by 0.06, 0.004 and below 0.002.
    near(totalCurvature(L, width, masses, 32) / PI, expected, 1e-2)
  })
}
