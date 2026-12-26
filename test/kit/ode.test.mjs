// Includes cases adapted from choreographies@c93885a, test/{dop853,events,sample}.test.ts.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { Dop853, integrate } from 'kit/math'
import { run as example } from './types/oscillator.ts'

const oscillator = {
  dimension: 2,
  rhs(_t, y, out) {
    out[0] = y[1]
    out[1] = -y[0]
  },
}
const constant = {
  dimension: 1,
  rhs(_t, _y, out) {
    out[0] = 0
  },
}
const adaptive = system => new Dop853(system, { rtol: 1e-12, atol: 1e-12 })
const fixed = system => new Dop853(system, { rtol: 0, atol: 0, fixedStep: true })
const near = (a, b, tol = 1e-10) => assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b)

test('static DOP853 kernels match the generator and run without compiling strings', () => {
  const generated = execFileSync(process.execPath, ['scripts/generate-dop853.mjs'], {
    encoding: 'utf8',
  })
  assert.equal(generated, readFileSync('kit/math/integrate/dop853-sums.ts', 'utf8'))
  execFileSync(process.execPath, [
    '--disallow-code-generation-from-strings',
    '--input-type=module',
    '-e',
    "import {Dop853} from 'kit/math'; new Dop853({dimension:1,rhs(){}},{rtol:0,atol:1e-10})",
  ])
})

test('halving the step shows eighth order on the oscillator', () => {
  const error = steps => {
    const solver = fixed(oscillator)
    solver.reset(0, Float64Array.of(1, 0), 1, 8 / steps)
    for (let j = 0; j < steps; j++) assert.equal(solver.step(), 'ok')
    return Math.hypot(solver.y[0] - Math.cos(8), solver.y[1] + Math.sin(8))
  }
  const order = Math.log2(error(16) / error(32))
  assert.ok(order > 7.8 && order < 8.2, 'order ' + order)
})

test('a forced stop one ulp away leaves the next step usable both ways', () => {
  for (const dir of [1, -1]) {
    const s = adaptive(oscillator)
    s.reset(0, Float64Array.of(1, 0), dir)
    while (s.t !== 5 * dir) assert.equal(s.step(5 * dir), 'ok')
    const next = s.hNext,
      limit = (5 + 5 * Number.EPSILON) * dir
    assert.equal(s.step(limit), 'ok')
    assert.equal(s.t, limit)
    assert.equal(s.hNext, next)
    assert.equal(s.step(), 'ok')
    assert.ok(dir * (s.t - limit) > 0.1)
  }
})

test('dense sampling and events leave integration unchanged and results survive reuse', () => {
  const stepper = adaptive(oscillator),
    initial = [1, 0]
  const sampleAt = Array.from({ length: 1001 }, (_, i) => i / 100)
  const run = integrate(stepper, initial, {
    from: 0,
    to: 10,
    sampleAt,
    events: [{ name: 'axis', g: (_, y) => y[0], slope: (_, y) => y[1] }],
  })
  assert.equal(run.kind, 'complete')
  const bare = integrate(stepper, initial, { from: 0, to: 10 })
  assert.deepEqual(run.y, bare.y)
  assert.equal(run.stats.accepted, bare.stats.accepted)
  assert.equal(run.stats.rejected, bare.stats.rejected)
  assert.deepEqual(
    run.events.map(e => e.direction),
    [-1, 1, -1],
  )
  run.events.forEach((e, i) => {
    near(e.t, Math.PI * (i + 0.5), 1e-11)
    near(e.y[0], 0, 1e-14)
    near(e.y[1], e.direction)
  })
  stepper.reset(0, Float64Array.of(0, 0))
  sampleAt.fill(0)
  initial.fill(0)
  assert.ok(run.stats.accepted > 0)
  near(run.y[0], Math.cos(10))
  run.times.forEach((t, i) => {
    assert.equal(t, i / 100)
    near(run.values[2 * i], Math.cos(t))
    near(run.values[2 * i + 1], -Math.sin(t))
  })
})

test('two crossings inside one step, including a narrow excursion and backward time', () => {
  for (const halfWidth of [0.25, 0.000001])
    for (const dir of [1, -1]) {
      const from = dir > 0 ? 0 : 1,
        to = 1 - from
      const g = t => (t - 0.5) ** 2 - halfWidth ** 2
      const run = integrate(fixed(constant), [2], {
        from,
        to,
        initialStep: 1,
        sampleAt: [from, 0.5, to],
        events: [{ name: 'excursion', g, slope: t => 2 * t - 1 }],
      })
      assert.deepEqual(
        run.events.map(e => e.direction),
        [-1, 1],
      )
      near(run.events[0].t, 0.5 - dir * halfWidth, 1e-14)
      near(run.events[1].t, 0.5 + dir * halfWidth, 1e-14)
      assert.equal(run.stats.accepted, 1)
      assert.equal(run.stats.evaluations, 16)
    }
})

test('endpoint roots belong to the incoming step, starting zero is skipped', () => {
  const line = integrate(fixed(constant), [1], {
    from: 0,
    to: 2,
    initialStep: 0.5,
    events: [
      { name: 'start', g: t => t },
      { name: 'edge', g: t => t - 1 },
    ],
  })
  assert.deepEqual(
    line.events.map(e => e.t),
    [1],
  )
  const twice = integrate(fixed(constant), [1], {
    from: 0,
    to: 1,
    initialStep: 1,
    events: [{ name: 'endpoints', g: t => t * (t - 1), slope: t => 2 * t - 1 }],
  })
  assert.deepEqual(
    twice.events.map(e => e.t),
    [1],
  )
})

test('terminal events trim both samples and later events, retaining ties in declaration order', () => {
  const stepper = fixed(constant)
  const run = integrate(stepper, [9], {
    from: 1,
    to: 0,
    initialStep: 1,
    sampleAt: [1, 0.7, 0.3, 0.3, 0.1],
    events: [
      { name: 'late', g: t => t - 0.15 },
      { name: 'stop', g: t => t - 0.3, terminal: true },
      { name: 'same', g: t => t - 0.3 },
      { name: 'filtered', g: t => t - 0.9, direction: 1 },
      { name: 'early', g: t => t - 0.8, direction: -1 },
    ],
  })
  assert.ok(run.endedBy)
  assert.equal(run.t, 0.3)
  assert.deepEqual([...run.times], [1, 0.7, 0.3, 0.3])
  assert.deepEqual([...run.values], [9, 9, 9, 9])
  assert.deepEqual(
    run.events.map(e => e.name),
    ['early', 'stop', 'same'],
  )
  run.events[1].y[0] = 3
  assert.equal(run.y[0], 9)
})

test('time-dependent RHS, descending samples, empty intervals and failures', () => {
  const s = fixed({
    dimension: 1,
    rhs(t, _y, out) {
      out[0] = 2 * t
    },
  })
  const run = integrate(s, [1], {
    from: 1,
    to: 0,
    initialStep: 0.5,
    sampleAt: [1, 0.75, 0.5, 0],
    maxSteps: 1,
  })
  assert.equal(run.reason, 'tooManySteps')
  assert.equal(run.t, 0.5)
  assert.equal(run.values.length, 3)
  run.times.forEach((t, i) => near(run.values[i], t * t))
  const zero = integrate(adaptive(constant), [4], { from: 1, to: 1, sampleAt: [1] })
  assert.equal(zero.stats.accepted, 0)
  assert.deepEqual([...zero.values], [4])
  const broken = fixed({
    dimension: 1,
    rhs(_t, _y, out) {
      out[0] = NaN
    },
  })
  const bad = integrate(broken, [4], { from: 0, to: 1, initialStep: 0.5, sampleAt: [0, 0.5] })
  assert.equal(bad.reason, 'nonFinite')
  assert.equal(bad.t, 0)
  assert.deepEqual([...bad.values], [4])
  assert.equal(bad.y[0], 4)
})

test('reject invalid requests and nonfinite event evaluations', () => {
  const s = adaptive(constant)
  for (const opts of [
    { to: NaN },
    { maxSteps: -1 },
    { sampleAt: [0.2, 0.1] },
    { sampleAt: [NaN] },
    { sampleAt: [2] },
    { initialStep: 0 },
    { events: [{ name: 'bad', g: () => NaN }] },
  ]) {
    assert.throws(() => integrate(s, [1], { from: 0, to: 1, ...opts }), RangeError)
  }
  assert.throws(() => integrate(s, [0, 1], { from: 0, to: 1 }), RangeError)
  assert.throws(() => new Dop853(constant, { hmax: -1, rtol: 1e-8, atol: 1e-8 }), RangeError)
})

test('the public example locates both axis crossings between requested times', () => {
  assert.equal(example.kind, 'complete')
  assert.equal(example.events.length, 2)
  near(example.events[0].t, Math.PI / 2)
  near(example.events[1].t, (3 * Math.PI) / 2)
})

test('a planar figure eight returns through six syzygies with only two output samples', () => {
  // Simó's initial data and conventions from choreographies/src/sections/figure-eight.ts.
  const vx = 0.74944219107779222899,
    vy = 1.1501789857502275024,
    period = 1.67611892375927
  const a = 5 / (18 * ((vx * vx + vy * vy) / 4 + 0.5))
  const initial = [-a, 0, a, 0, 0, 0, -vx / 2, -vy / 2, -vx / 2, -vy / 2, vx, vy]
  const three = new Dop853(
    {
      dimension: 12,
      rhs(_t, y, out) {
        for (let i = 0; i < 6; i += 2) {
          out[i] = y[6 + i]
          out[i + 1] = y[7 + i]
          out[i + 6] = out[i + 7] = 0
          for (let j = 0; j < 6; j += 2)
            if (j !== i) {
              const x = y[j] - y[i],
                z = y[j + 1] - y[i + 1]
              const scale = 1 / (3 * Math.hypot(x, z) ** 3)
              out[i + 6] += scale * x
              out[i + 7] += scale * z
            }
        }
      },
    },
    { rtol: 1e-13, atol: 1e-13 },
  )
  const area = (_, q) => (q[2] - q[0]) * (q[5] - q[1]) - (q[3] - q[1]) * (q[4] - q[0])
  const run = integrate(three, initial, {
    from: 0,
    to: period * 1.01,
    sampleAt: [0, period],
    events: [{ name: 'collinear', g: area }],
  })
  assert.equal(run.kind, 'complete')
  assert.equal(run.events.length, 6)
  near(run.events[5].t, period)
  for (let i = 0; i < 12; i++) near(run.values[12 + i], initial[i])
})

test('subdivide a single accepted step in either direction, counting shared endpoints once', () => {
  for (const from of [0, 1]) {
    const to = 1 - from
    const g = t => (t - 0.25) * (t - 0.5) * (t - 0.75)
    const run = integrate(fixed(constant), [2], {
      from,
      to,
      initialStep: 1,
      events: [{ name: 'zeros', g, subdivisions: 4 }],
    })
    assert.equal(run.stats.accepted, 1)
    assert.deepEqual(
      run.events.map(e => e.t),
      from ? [0.75, 0.5, 0.25] : [0.25, 0.5, 0.75],
    )
    assert.deepEqual(
      run.events.map(e => e.occurrence),
      [1, 2, 3],
    )
    assert.deepEqual(run.events[1].bracket, from ? [0.625, 0.5] : [0.375, 0.5])
  }
  for (const subdivisions of [0, -1, 0.5, Infinity, NaN]) {
    assert.throws(
      () =>
        integrate(fixed(constant), [0], {
          from: 0,
          to: 1,
          initialStep: 1,
          events: [{ name: 'bad', g: t => t, subdivisions }],
        }),
      /subdivisions/,
    )
  }
})
