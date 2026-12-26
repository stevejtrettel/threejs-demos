import assert from 'node:assert/strict'
import test from 'node:test'
import { levelSet } from 'kit/math/continuation'
import { compose, evaluate, formula, jet, linearize, space } from 'kit/math/functions'
import {
  innerArea,
  markedTorus,
  normBall,
  projectTraces,
  remark,
  simplexCoordinates,
  stableNorm,
  traceOf,
  tracesAbove,
  tracesFromSimplex,
} from 'kit/subjects/stable-norm'
import { det as exactDet } from '../../kit/subjects/stable-norm/curves.ts'
import { chart, equation, fan as studyFan } from '../../demos/stable-area/fan.ts'

const near = (actual, expected, tolerance) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} vs ${expected}`)
const relative = (actual, expected, tolerance) => near(actual / expected, 1, tolerance)
const det = ([p, q], [r, s]) => p * s - q * r
const apply = ([a, b], [p, q]) => [p * a[0] + q * b[0], p * a[1] + q * b[1]]
const shoelace = points =>
  points.reduce((sum, p, i) => sum + det(p, points[(i + 1) % points.length]), 0) / 2

function generator(seed) {
  let s = seed
  return () => (s = (s * 48271) % 2147483647) / 2147483647
}

/** Traces from products of explicit matrices in SL(2,ℝ), with no recurrence. */
function matrixTraces([x, y, z]) {
  const mul = ([a, b, c, d], [e, f, g, h]) => [
    a * e + b * g,
    a * f + b * h,
    c * e + d * g,
    c * f + d * h,
  ]
  const s = (z + Math.sqrt(z * z - 4)) / 2
  const A = [x, -1, 1, 0],
    inverse = [0, 1, -1, x],
    B = [0, s, -1 / s, y]
  return ([p, q]) => {
    let u = [1, 0],
      v = [0, 1]
    let U = p * q < 0 ? inverse : A,
      V = B
    const target = [Math.abs(p), Math.abs(q)]
    let word = q === 0 ? U : p === 0 ? V : undefined
    while (!word) {
      const m = [u[0] + v[0], u[1] + v[1]],
        M = mul(U, V),
        side = det(m, target)
      if (side === 0) word = M
      else if (side > 0) [u, U] = [m, M]
      else [v, V] = [m, M]
    }
    return Math.abs(word[0] + word[3])
  }
}

const primitive = ([p, q]) => {
  while (q) [p, q] = [q, p % q]
  return Math.abs(p) === 1
}
function slopesWithin(radius) {
  const found = []
  for (let p = -radius; p <= radius; p++)
    for (let q = 0; q <= radius; q++) if (primitive([p, q]) && (q > 0 || p > 0)) found.push([p, q])
  return found
}

/** A random basis of ℤ², from shears, a swap of the generators and signs. */
function randomBasis(random, shears = 5) {
  let a = [1, 0],
    b = [0, 1]
  for (let i = 0; i < shears; i++) {
    const k = Math.floor(5 * random()) - 2
    if (random() < 0.5) a = [a[0] + k * b[0], a[1] + k * b[1]]
    else b = [b[0] + k * a[0], b[1] + k * a[1]]
  }
  return random() < 0.5 ? [a, b] : [b, a]
}

function randomTorus(random) {
  return markedTorus(tracesAbove([6 * random() - 3, 6 * random() - 3]))
}

/** The largest amount by which a point lies outside a counterclockwise polygon. */
function outside(point, points) {
  let worst = -Infinity
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]
    const edge = [q[0] - p[0], q[1] - p[1]]
    worst = Math.max(worst, -det(edge, [point[0] - p[0], point[1] - p[1]]) / Math.hypot(...edge))
  })
  return worst
}

const hex = markedTorus([3, 3, 3])

test('traces agree with explicit matrices in every marking', () => {
  const random = generator(1)
  for (const traces of [
    [3, 3, 3],
    [3, 6, 3],
    [3, 15, 6],
  ]) {
    const torus = markedTorus(traces),
      exact = matrixTraces(traces)
    for (const slope of slopesWithin(4)) relative(traceOf(torus, slope), exact(slope), 1e-9)
  }
  for (let i = 0; i < 30; i++) {
    const torus = randomTorus(random),
      exact = matrixTraces(torus.traces)
    for (const slope of slopesWithin(5)) relative(traceOf(torus, slope), exact(slope), 1e-9)
  }
  assert.equal(traceOf(markedTorus([3, 6, 3]), [2, 1]), 3)
  assert.equal(traceOf(hex, [-1, 1]), 6)
  assert.equal(traceOf(hex, [1, -1]), 6)
})

test('the stable norm is homogeneous, symmetric and satisfies the triangle inequality', () => {
  const torus = randomTorus(generator(2))
  near(stableNorm(torus, [6, -4]), 2 * stableNorm(torus, [3, -2]), 1e-13)
  near(stableNorm(torus, [-3, 2]), stableNorm(torus, [3, -2]), 0)
  assert.equal(stableNorm(torus, [0, 0]), 0)
  const slopes = slopesWithin(4)
  for (const u of slopes)
    for (const v of slopes) {
      const sum = [u[0] + v[0], u[1] + v[1]]
      assert.ok(stableNorm(torus, sum) <= stableNorm(torus, u) + stableNorm(torus, v) + 1e-12)
    }
})

test('the three curves kept are the three shortest', () => {
  const random = generator(3)
  for (let i = 0; i < 40; i++) {
    const original = randomTorus(random)
    const torus = remark(original, ...randomBasis(random, 2))
    const [a, b, c] = torus.shortest
    assert.equal(det(a.slope, b.slope), 1)
    assert.deepEqual(c.slope, [a.slope[0] + b.slope[0], a.slope[1] + b.slope[1]])
    const kept = torus.shortest.map(curve => curve.trace).sort((s, t) => s - t)
    const others = matrixTraces(original.traces)
    const all = slopesWithin(12)
      .map(others)
      .sort((s, t) => s - t)
    kept.forEach((trace, k) => relative(trace, all[k], 1e-12))
  }
})

test('two polygons, computed directly in 200 digits', () => {
  // Printed by stable-norm-reference.py: point, cutoff, inner area, excess.
  const reference = [
    [undefined, 1, 0.8097084847890141647, 8.72925802190992404e-2],
    [undefined, 2, 0.8841683106233770119, 7.87096756662143509e-3],
    [undefined, 4, 0.8917179171253438199, 8.64697904002894648e-5],
    [undefined, 8, 0.8918031568028891131, 9.28969610884833845e-9],
    [undefined, 16, 0.8918031660078853454, 4.99052518034497229e-16],
    [[0.45, 0.35], 1, 0.7871771363183378487, 1.2799387073201921e-1],
    [[0.45, 0.35], 4, 0.9040549072612324306, 4.31843800988138466e-4],
    [[0.45, 0.35], 16, 0.9044742532981805998, 1.26301895315508641e-12],
    [[0.499, 0.4995], 1, 2.5549821314276773972, 4.64023160305341614e-1],
    [[0.499, 0.4995], 8, 2.7645672783308972475, 2.29135574658898094e-1],
  ]
  for (const [point, cutoff, inner, excess] of reference) {
    const torus = point ? markedTorus([...evaluate(tracesFromSimplex, point)]) : hex
    const ball = normBall(torus, cutoff)
    relative(ball.inner.area, inner, 5e-14)
    relative(ball.excess, excess, 5e-13)
    relative(ball.outer.area, inner + excess, 5e-14)
  }
})

test('both areas are those of the polygons returned, which are convex', () => {
  const random = generator(4)
  for (let i = 0; i < 20; i++) {
    const { inner, outer } = normBall(remark(randomTorus(random), ...randomBasis(random, 2)), 3)
    for (const { points, area } of [inner, outer]) {
      relative(shoelace(points), area, 1e-11)
      points.forEach((p, k) => {
        const q = points[(k + 1) % points.length],
          r = points[(k + 2) % points.length]
        assert.ok(det([q[0] - p[0], q[1] - p[1]], [r[0] - q[0], r[1] - q[1]]) > -1e-13)
      })
    }
  }
})

test('the ball lies between the polygons for random markings of one torus', () => {
  const random = generator(5)
  const standard = [
    [1, 0],
    [0, 1],
  ]
  const cases = [
    [3, 3, 3],
    [3, 6, 3],
    [6, 3, 3],
    [3, 15, 6],
  ].map(t => [markedTorus(t), standard])
  for (let i = 0; i < 25; i++) cases.push([randomTorus(random), randomBasis(random, 2)])
  for (const [original, [a, b]] of cases) {
    const torus = remark(original, a, b)
    const scale = Math.max(...torus.shortest.flatMap(({ slope }) => slope.map(Math.abs)))
    // Points of the unit sphere from curves far beyond the cutoff. The matrices
    // belong to the original marking, since a bad one cancels their digits.
    const exact = matrixTraces(original.traces)
    const samples = slopesWithin(9).map(slope => {
      const length = 2 * Math.acosh(exact(slope) / 2) * det(a, b)
      return [det(slope, b) / length, det(a, slope) / length]
    })
    for (const cutoff of [1, 2, 3]) {
      const { inner, outer } = normBall(torus, cutoff)
      for (const point of samples) {
        assert.ok(outside(point, outer.points) < 1e-12 * scale)
        assert.ok(outside(point, inner.points) > -1e-12 * scale)
      }
    }
  }
})

test('the outer area exceeds the true area where the larger root was wrong', () => {
  const area = normBall(hex, 16).inner.area
  for (const traces of [
    [3, 6, 3],
    [3, 15, 6],
    [3, 3, 6],
  ]) {
    for (const cutoff of [1, 2, 3, 4, 6]) {
      const { inner, outer } = normBall(markedTorus(traces), cutoff)
      assert.ok(inner.area < area && area < outer.area)
    }
  }
})

test('each support line is the limit of chords to the fan nu + v', () => {
  const torus = markedTorus([3, 6, 3])
  const { curves, outer } = normBall(torus, 2)
  const u = curves[0].slope,
    v = curves[1].slope
  const [corner, tip, next] = outer.points
  const line = [tip[0] - corner[0], tip[1] - corner[1]]
  const angle = w => {
    const length = stableNorm(torus, w)
    const chord = [w[0] / length - corner[0], w[1] / length - corner[1]]
    return det(chord, line) / Math.hypot(...chord) / Math.hypot(...line)
  }
  // Every chord lies inside the support line, and they turn towards it.
  const angles = [1, 2, 4, 8].map(n => angle([n * u[0] + v[0], n * u[1] + v[1]]))
  angles.forEach((s, i) => assert.ok(s < 0 && (i === 0 || s > angles[i - 1])))
  near(angles.at(-1), 0, 1e-5)
  assert.ok(det(line, [next[0] - tip[0], next[1] - tip[1]]) > 0)
})

test('changing the marking moves the polygons by the matrix and keeps their area', () => {
  const random = generator(6)
  for (let i = 0; i < 60; i++) {
    const torus = i < 10 ? hex : randomTorus(random)
    const basis = randomBasis(random)
    const other = remark(torus, ...basis)
    for (const slope of slopesWithin(3)) {
      assert.equal(traceOf(other, slope), traceOf(torus, apply(basis, slope)))
    }
    const before = normBall(torus, 4),
      after = normBall(other, 4)
    relative(after.inner.area, before.inner.area, 1e-14)
    relative(after.outer.area, before.outer.area, 1e-14)
    relative(after.excess, before.excess, 1e-12)

    const key = ([p, q]) => `${p},${q}`
    const vertices = new Map()
    before.curves.forEach(({ slope: [p, q], trace }) => {
      vertices.set(key([p, q]), trace)
      vertices.set(key([-p, -q]), trace)
    })
    for (const { slope, trace } of after.curves) {
      const image = apply(basis, slope).map(n => n + 0)
      relative(trace, vertices.get(key(image)), 1e-13)
    }
  }
})

test('a triple written in a bad marking recovers the same ball', () => {
  const random = generator(7)
  for (let i = 0; i < 60; i++) {
    const torus = i < 10 ? hex : randomTorus(random)
    const rewritten = markedTorus(remark(torus, ...randomBasis(random, 3)).traces)
    // Only the three rounded traces survive, so long curves cost some digits.
    relative(normBall(rewritten, 5).inner.area, normBall(torus, 5).inner.area, 1e-11)
    relative(normBall(rewritten, 5).excess, normBall(torus, 5).excess, 1e-10)
  }
})

test('refinement tightens both sides, far below the rounding of either area', () => {
  let last
  for (const cutoff of [1, 2, 3, 5, 8, 12, 24]) {
    const ball = normBall(hex, cutoff)
    if (last) {
      assert.ok(ball.excess < last.excess)
      assert.ok(ball.inner.area >= last.inner.area && ball.outer.area <= last.outer.area)
    }
    last = ball
  }
  assert.ok(last.excess > 0 && last.excess < 1e-22)
})

test('no outer polygon is claimed once a cap is too thin for Float64', () => {
  const torus = markedTorus(tracesAbove([0, 100]))
  const ball = normBall(torus, 60)
  assert.ok(ball.unresolved.length > 0)
  assert.equal(ball.outer, undefined)
  assert.equal(ball.excess, undefined)
  assert.ok(ball.inner.area > normBall(torus, 20).inner.area)
  for (const [u, v] of ball.unresolved) assert.equal(det(u, v), 1)
  assert.throws(() => normBall(markedTorus(tracesAbove([0, 1e5])), 60), /overflow/)
})

test('every point of the plane lies below one torus', () => {
  const random = generator(8)
  for (let i = 0; i < 200; i++) {
    const radius = 10 ** (5 * random() - 2),
      angle = 2 * Math.PI * random()
    const point = [radius * Math.cos(angle), radius * Math.sin(angle)]
    const traces = tracesAbove(point)
    markedTorus(traces)
    projectTraces(traces).forEach((c, k) => near(c, point[k], 1e-14 * (3 + radius)))
  }
  tracesAbove([0, 0]).forEach(t => near(t, 3, 1e-15))
})

test('simplex coordinates invert, and their half-planes detect the shortest curves', () => {
  const random = generator(9)
  for (let i = 0; i < 100; i++) {
    const [s, t] = [random(), random()].sort()
    const point = [s, t - s]
    const traces = [...evaluate(tracesFromSimplex, point)]
    simplexCoordinates(traces).forEach((c, k) => relative(c, point[k], 1e-13))
    const reduced = Math.max(...point, 1 - point[0] - point[1]) <= 0.5
    const kept = markedTorus(traces)
      .shortest.map(curve => curve.trace)
      .sort()
    assert.equal(kept.join() === [...traces].sort().join(), reduced)
  }
})

test('derivatives of the inner area agree with differences and with the ball', () => {
  const point = [0.3, 0.42]
  for (const cutoff of [1, 3, 6]) {
    const area = compose(innerArea(cutoff), tracesFromSimplex)
    const value = (alpha, beta) =>
      normBall(markedTorus([...evaluate(tracesFromSimplex, [alpha, beta])]), cutoff).inner.area
    const J = jet(area, point, 2)
    relative(J.value[0], value(...point), 1e-14)
    const h = 1e-3
    const f = (i, j) => value(point[0] + i * h, point[1] + j * h)
    const first = (8 * (f(1, 0) - f(-1, 0)) - f(2, 0) + f(-2, 0)) / (12 * h)
    const second = (16 * (f(0, 1) + f(0, -1)) - 30 * f(0, 0) - f(0, 2) - f(0, -2)) / (12 * h * h)
    const mixed = (f(1, 1) - f(1, -1) - f(-1, 1) + f(-1, -1)) / (4 * h * h)
    near(J.partial(1, 0)[0], first, 1e-9)
    near(J.partial(0, 2)[0], second, 1e-7)
    near(J.partial(1, 1)[0], mixed, 1e-3)
    near(linearize(area, point).push([1, 0])[0], first, 1e-9)
  }
})

test('curvature at the hexagonal torus agrees with the stable-area study', () => {
  // The study's chart writes the traces through (s,a,b), with s solved from Markoff.
  const drivers = formula(chart, space('plane', 2), (_s, a, b) => [a, b])
  const branch = levelSet(equation).chart(Float64Array.of(0, 0, 0), { drivers })
  const area = innerArea(8)
  const traces = formula(chart, area.source, (s, a, b) => {
    const u = a.div(Math.SQRT2),
      v = b.div(Math.sqrt(6)),
      h = s.add(3)
    return [h.add(u).add(v), h.sub(u).add(v), h.sub(v.mul(2))]
  })
  const J = jet(compose(compose(area, traces), branch.lift), [0, 0], 2)
  near(J.partial(1, 0)[0], 0, 1e-14)
  near(J.partial(2, 0)[0], 0.0256261156696509, 1e-13)
  near(J.partial(1, 1)[0], 0, 1e-13)
  // Same classes: the study's polygon and this one have equally many sides.
  assert.equal(normBall(hex, 8).curves.length, studyFan(8).gaps.length)
})

test('traces too long to square are refused, not left unreduced', () => {
  // Their true shortest curves have traces near 3. The descent squares y and z.
  const y = 1e155,
    z = (y * (3 + Math.sqrt(5))) / 2
  assert.throws(() => markedTorus([3, y, z]), /overflow/)
  const kept = markedTorus([3, y / 1e10, z / 1e10]).shortest
  assert.ok(kept.every(curve => curve.trace < 4))
})

test('large integer classes keep their exact determinants', () => {
  // Markings with entries near 2^27 and finite traces exist on a torus with a
  // very short curve, but walking to those classes takes seconds.
  const k = 2 ** 27 + 1
  assert.equal(exactDet([k + 1, k], [k + 2, k + 1]), 1)
  assert.equal(exactDet([3 * k, 1 - 3 * k], [k + 1, -k]), 2 * k - 1)
  // Determinant −1, but it is 0 when the products are rounded.
  assert.throws(() => remark(hex, [2 ** 30 + 1, 2 ** 30], [2 ** 30, 2 ** 30 - 1]), /overflows/)
})

test('points too far out for Float64 have no traces invented for them', () => {
  const random = generator(10)
  for (let i = 0; i < 2000; i++) {
    const radius = 10 ** (20 + 100 * random()),
      angle = 2 * Math.PI * random()
    const point = [radius * Math.cos(angle), radius * Math.sin(angle)]
    if (radius > 2e25) {
      assert.throws(() => tracesAbove(point), /too far/)
    } else if (radius < 1e25) {
      const [x, y, z] = tracesAbove(point)
      near(x / y / z + y / x / z + z / x / y, 1, 1e-14)
    }
  }
})

test('the inner area as a formula keeps its digits near the cusp', () => {
  for (const gap of [1e-3, 1e-6, 1e-9, 1e-12]) {
    const traces = [...evaluate(tracesFromSimplex, [0.5 - gap / 2, 0.5 - gap / 2])]
    const area = normBall(markedTorus(traces), 4).inner.area
    // The logarithm of a number near 1 still costs a few digits.
    relative(evaluate(innerArea(4), traces)[0], area, 1e-15 / Math.sqrt(gap))
  }
})

test('the stable norm refuses classes that are not integers', () => {
  for (const slope of [
    [NaN, 1],
    [Infinity, 1],
    [0.5, 0],
    [0.1, 0.3],
    [2 ** 53, 1],
  ]) {
    assert.throws(() => stableNorm(hex, slope), /integer class/)
  }
})

test('support lines take the limiting values ℓ(nu + v) − nℓ(u), without the published formula', () => {
  for (const traces of [
    [3, 3, 3],
    [3, 15, 6],
    [2 * Math.SQRT2, 2 * Math.SQRT2, 4],
  ]) {
    const torus = markedTorus(traces)
    const { curves, outer } = normBall(torus, 2)
    curves.forEach(({ slope: u }, i) => {
      const v = curves[i + 1]?.slope ?? curves[0].slope.map(c => -c)
      const corner = outer.points[2 * i],
        tip = outer.points[2 * i + 1]
      // The line through corner and tip is λ = 1 with λ(w) = det(w, tip − corner) / det(corner, tip).
      const line = [tip[0] - corner[0], tip[1] - corner[1]]
      const support = w => det(w, line) / det(corner, tip)
      const n = 14
      const limit = stableNorm(torus, [n * u[0] + v[0], n * u[1] + v[1]]) - n * stableNorm(torus, u)
      near(support(v), limit, 1e-10)
    })
  }
})

test('beside a tie the shorter curve is kept, and the areas stay continuous', () => {
  const square = normBall(markedTorus([2 * Math.SQRT2, 2 * Math.SQRT2, 4]), 3)
  for (const step of [1e-3, 1e-6, 1e-9, -1e-9, -1e-6, -1e-3]) {
    // γ = 1/2 + step. The third curve is the shorter of a + b and a − b when step < 0.
    const traces = [...evaluate(tracesFromSimplex, [0.25 - step / 2, 0.25 - step / 2])]
    const torus = markedTorus(traces)
    const shorter = Math.min(traces[2], traces[0] * traces[1] - traces[2])
    relative(torus.shortest[2].trace, shorter, 1e-15)
    const ball = normBall(torus, 3)
    relative(ball.inner.area, square.inner.area, 2 * Math.abs(step) + 1e-14)
    relative(ball.excess, square.excess, 100 * Math.abs(step) + 1e-12)
  }
})

test('bad input is refused', () => {
  assert.throws(() => markedTorus([3, 3, 4]), /x² \+ y² \+ z² = xyz/)
  assert.throws(() => markedTorus([3, 3, 3 + 1e-10]), RangeError)
  assert.throws(() => markedTorus([-3, -3, 3]), /positive/)
  assert.throws(() => markedTorus([3, 3, NaN]), RangeError)
  assert.throws(() => markedTorus([0, 0, 0]), RangeError)
  assert.throws(() => traceOf(hex, [2, 4]), /primitive/)
  assert.throws(() => traceOf(hex, [0, 0]), /primitive/)
  assert.throws(() => traceOf(hex, [0.5, 1]), /primitive/)
  assert.throws(() => traceOf(hex, [3000, 1]), /overflows/)
  assert.throws(() => remark(hex, [1, 1], [1, -1]), /basis/)
  assert.throws(() => normBall(hex, 0), /cutoff/)
  assert.throws(() => normBall(hex, 2.5), /cutoff/)
  assert.throws(() => tracesAbove([0, NaN]), /point/)
})
