import assert from 'node:assert/strict'
import test from 'node:test'
import { add, distance, scale, sub, norm } from 'kit/math'
import { complex } from 'kit/math/complex'
import { disk, halfPlane, halfSpace as upperHalfSpace, SU2 } from 'kit/math/lie'
import { space } from 'kit/math/functions'
import { diagonal, metricOn } from 'kit/math/motion'
import {
  conformal,
  embedded,
  euclidean,
  halfSpace,
  hyperbolic,
  poincare,
  projective,
  spaceForm,
  spherical,
} from 'kit/math/spaces'

const near = (x, y, eps = 1e-10) => assert.ok(Math.abs(x - y) <= eps, `${x} and ${y}`)
const close = (p, q, eps = 1e-10) => assert.ok(distance([...p], [...q]) <= eps, `(${p}) and (${q})`)

// The same numbers on every run.
let seed = 1
const random = (size = 1) => {
  seed = (seed * 16807) % 2147483647
  return size * ((2 * seed) / 2147483647 - 1)
}
const place = (X, size = 1) => Array.from({ length: X.dimension }, () => random(size))
const point = (X, size) => X.point(place(X, size))
const tangent = (X, p) => X.frame(p).reduce((sum, e) => add(sum, scale(random(), e)), scale(0, p))

const curvatures = [1, 0, -1, 2.5, -0.3, 1e-9, -1e-9]
const spaces = [2, 3].flatMap(n => curvatures.map(k => spaceForm(n, k)))

test('distance, exp and log agree, and distances obey the law of cosines', () => {
  for (const X of spaces) {
    const k = X.curvature
    for (let i = 0; i < 20; i++) {
      const [p, q] = [point(X), point(X)]
      const v = X.log(p, q)
      const d = X.distance(p, q)
      near(Math.sqrt(X.inner(v, v)), d)
      close(X.exp(p, v), q)
      near(X.distance(p, X.exp(p, X.direction(p, q), d / 3)), d / 3)
      near(X.distance(X.segment(p, q).evaluate(d / 4), q), (3 * d) / 4)
      close(X.geodesic(p, v, -0.5).evaluate(-0.5), X.exp(p, v, -0.5))
      // a² = b² + c² - 2bc cos A, or its form on a curved plane.
      const x = point(X)
      const [b, c] = [X.distance(p, x), X.distance(p, q)]
      const cosA = X.inner(X.direction(p, x), X.direction(p, q))
      const a = X.distance(x, q)
      if (Math.abs(k) < 1e-6) near(a * a, b * b + c * c - 2 * b * c * cosA, 1e-7)
      else {
        const r = Math.sqrt(Math.abs(k))
        const [C, S, sign] = k > 0 ? [Math.cos, Math.sin, 1] : [Math.cosh, Math.sinh, -1]
        near(C(r * a), C(r * b) * C(r * c) + sign * S(r * b) * S(r * c) * cosA)
      }
    }
  }
})

test('small and large distances keep their digits', () => {
  for (const X of spaces) {
    const p = point(X)
    const [e] = X.frame(p)
    for (const d of [1e-12, 1e-6, 1])
      near(X.distance(p, X.exp(p, e, d)) / d, 1, 1e-3 * (d < 1e-9) + 1e-9)
  }
  const H = hyperbolic(2)
  near(H.distance(H.origin, H.point([300, 0])), 300, 1e-9)
  near(H.distance(H.point([-20, 0]), H.point([20, 0])), 40, 1e-9)
  const S = spherical(3)
  near(S.distance(S.origin, S.point([Math.PI - 1e-9, 0, 0])), Math.PI - 1e-9, 1e-15)
  assert.throws(() => S.direction(S.origin, [-1, 0, 0, 0]), /No single direction/)
})

test('motions keep distances, invert and compose', () => {
  for (const X of spaces) {
    const [p, q, x, y] = [point(X), point(X), point(X), point(X)]
    const slide = X.translation(p, q)
    const flip = X.reflection(X.bisector(x, y))
    const g = X.mul(slide, flip)
    close(X.act(slide, p), q)
    near(X.distance(X.act(g, x), X.act(g, y)), X.distance(x, y))
    close(X.act(X.inverse(g), X.act(g, x)), x)
    close(X.act(g, x), X.act(slide, X.act(flip, x)))
    // A translation keeps the line and carries its direction along.
    close(X.act(slide, X.direction(p, q)), scale(-1, X.direction(q, p)))
    const c = X.mirror(p, X.direction(p, x))
    near(X.distanceTo(X.actOnMirror(g, c), X.act(g, y)), X.distanceTo(c, y))
  }
  // A quarter turn of the sphere leaves a zero in the corner of the matrix.
  const S = spherical(2)
  const g = S.translation(S.origin, S.point([Math.PI / 2, 0]))
  close(S.act(S.inverse(g), S.act(g, [0.6, 0, 0.8])), [0.6, 0, 0.8])
})

test('a tiny slide is a tiny motion', () => {
  for (const X of spaces) {
    const p = point(X)
    close(X.translation(p, p).flat(), X.identity.flat(), 1e-14)
    for (const d of [1e-15, 1e-12, 1e-6]) {
      const q = X.exp(p, X.frame(p)[1], d)
      const g = X.translation(p, q)
      close(X.act(g, p), q, 1e-14)
      close(g.flat(), X.identity.flat(), 10 * d + 1e-14)
    }
  }
  assert.throws(() => spherical(2).translation([1, 0, 0], [-1, 0, 0]), /Opposite/)
})

test('reflections fix their mirror and exchange its sides', () => {
  for (const X of spaces) {
    const [p, q] = [point(X), point(X)]
    const m = X.bisector(p, q)
    close(X.reflect(m, p), q)
    near(X.distanceTo(m, p), -X.distance(p, q) / 2)
    near(X.distanceTo(m, X.segment(p, q).evaluate(X.distance(p, q) / 2)), 0)
    const normal = X.direction(p, q)
    const through = X.mirror(p, normal)
    near(X.distanceTo(through, p), 0)
    assert.ok(X.distanceTo(through, X.exp(p, normal, 0.2)) > 0.19)
    close(X.reflect(through, normal), scale(-1, normal))
  }
})

test('a geodesic is on the mirror when it crosses, and not before', () => {
  let met = 0
  for (const X of spaces) {
    for (let i = 0; i < 40; i++) {
      const [p, q] = [point(X), point(X)]
      const mirror = X.mirror(q, X.direction(q, point(X)))
      const v = scale(0.7, X.direction(p, point(X))) // not at unit speed
      const t = X.crossing(mirror, p, v)
      const side = t => X.distanceTo(mirror, X.exp(p, v, t))
      if (t === Infinity) {
        // It never comes from the negative side to the positive one.
        assert.ok(X.curvature <= 0)
        const signs = Array.from({ length: 80 }, (_, j) => side(j / 10) > 1e-9)
        assert.ok(signs.every((positive, j) => j === 0 || !positive || signs[j - 1]))
      } else if (t === 0) assert.ok(side(0) >= 0 && side(0.01) > side(0))
      else {
        met++
        near(side(t), 0, 1e-7)
        assert.ok(side(t * 0.999) < 0 && side(t * 1.001 + 1e-6) > 0)
        // On a sphere the path may first have to leave the positive side.
        if (side(0) < 0) for (const f of [0.2, 0.5, 0.8]) assert.ok(side(f * t) < 0)
      }
    }
  }
  assert.ok(met > 150, String(met))
})

test('after a bounce the same mirror is not met again at once', () => {
  let bounced = 0
  for (const X of spaces) {
    const p = point(X)
    const out = X.direction(p, point(X))
    const mirror = X.mirror(X.exp(p, out, 0.4), X.direction(X.exp(p, out, 0.4), point(X)))
    const v = X.distanceTo(mirror, p) < 0 ? out : scale(-1, out)
    const t = X.crossing(mirror, p, v)
    if (t === 0 || t === Infinity) continue
    bounced++
    const hit = X.exp(p, v, t)
    const arriving = X.act(X.translation(p, hit), v)
    const back = X.reflect(mirror, arriving)
    const again = X.crossing(mirror, hit, back)
    // A great circle comes back after half a turn. The others never do.
    if (X.curvature > 0) near(again, Math.PI / Math.sqrt(X.curvature), 1e-6)
    else assert.equal(again, Infinity)
    near(X.crossing(mirror, hit, arriving), 0, 1e-7)
  }
  assert.ok(bounced > 6, String(bounced))
})

test('rotations, circles and lines in the plane', () => {
  for (const X of spaces.filter(X => X.dimension === 2)) {
    const [p, q] = [point(X), point(X)]
    const turn = X.rotation(p, 0.7)
    close(X.act(turn, p), p)
    const [a, b] = [q, X.act(turn, q)].map(x => X.direction(p, x))
    near(X.inner(a, b), Math.cos(0.7))
    assert.ok(X.distanceTo(X.line(p, q), X.act(turn, q)) > 0) // counterclockwise, so on the left
    const c = X.circle(p, 0.4)
    for (const t of [0, 1, 4]) near(X.distance(p, c.evaluate(t)), 0.4)
    close(X.act(turn, c.evaluate(1)), c.evaluate(1.7))
    near(X.distanceTo(X.line(p, q), q), 0)
  }
})

test('tidy removes the drift of many motions and changes nothing else', () => {
  for (const X of spaces) {
    const step = X.translation(point(X, 0.3), point(X, 0.3))
    close(X.tidy(step).flat(), step.flat())
    const spoiled = step.map(row => row.map(x => x + random(1e-6)))
    const g = X.tidy(spoiled)
    close(g.flat(), step.flat(), 1e-4)
    close(X.mul(g, X.inverse(g)).flat(), X.identity.flat(), 1e-11)
  }
})

test('models invert, and show tangent vectors and sizes as they are drawn', () => {
  const models = X => [
    conformal(X),
    projective(X),
    ...(X.curvature < 0 ? [poincare(X), halfSpace(X)] : []),
    ...(X.dimension === 2 && Math.abs(X.curvature) !== 1e-9 ? [embedded(X)] : []),
  ]
  for (const X of spaces) {
    for (const M of models(X)) {
      const p = point(X, 0.6)
      close(M.from(M.to(p)), p, 1e-9)
      close(M.nearest(M.to(p)), p, 1e-9)
      const v = tangent(X, p)
      const h = 1e-5
      const moved = scale(1 / (2 * h), sub(M.to(X.exp(p, v, h)), M.to(X.exp(p, v, -h))))
      close(M.vector(p, v), moved, 1e-8)
      close(M.tangent(p, M.vector(p, v)), v, 1e-9)
      if (M.scale) near(norm(moved), M.scale(p) * Math.sqrt(X.inner(v, v)), 1e-8)
    }
  }
})

test('places off a picture are refused, or brought to its edge', () => {
  const H = hyperbolic(2)
  for (const [M, out] of [
    [poincare(H), [3, 4]],
    [projective(H), [3, 4]],
    [conformal(H), [3, 4]],
    [halfSpace(H), [1, -2]],
  ]) {
    assert.throws(() => M.from(out), /outside the picture/)
    const at = M.to(M.nearest(out))
    assert.ok(at.every(Number.isFinite))
  }
  close(poincare(H).to(poincare(H).nearest([3, 4])), [0.5994, 0.7992])
  assert.throws(() => projective(spherical(2)).to([-0.6, 0.8, 0]), { name: 'EvaluationError' })
  assert.throws(() => poincare(euclidean(2)), /hyperbolic/)
})

test('geodesics are straight in the projective picture', () => {
  for (const X of spaces) {
    const { to } = projective(X)
    const [p, q] = [point(X, 0.5), point(X, 0.5)]
    const c = X.segment(p, q)
    const [a, m, b] = [0, 0.4, 1].map(t => to(c.evaluate(t * c.domain.b)))
    near(distance(a, m) + distance(m, b), distance(a, b))
  }
})

test('nothing jumps as the curvature passes through zero', () => {
  for (const n of [2, 3]) {
    const [below, flat, above] = [-1e-7, 0, 1e-7].map(k => spaceForm(n, k))
    const [x, y] = [place(flat), place(flat)]
    const at = X => {
      const g = X.translation(X.point(x), X.point(y))
      return conformal(X).to(X.reflect(X.bisector(X.point(x), X.origin), X.act(g, X.point(y))))
    }
    close(at(below), at(flat), 1e-5)
    close(at(above), at(flat), 1e-5)
    close(scale(0.5, add(at(below), at(above))), at(flat), 1e-9)
  }
})

test('the same space as in kit/math/lie', () => {
  const H = hyperbolic(2)
  const z = p => complex(...halfSpace(H).to(p))
  const w = p => complex(...poincare(H).to(p))
  for (let i = 0; i < 10; i++) {
    const [p, q] = [point(H, 2), point(H, 2)]
    near(halfPlane.distance(z(p), z(q)), H.distance(p, q))
    near(disk.distance(w(p), w(q)), H.distance(p, q))
    // Their disk is this one after a quarter turn clockwise.
    const { re, im } = halfPlane.toDisk(z(p))
    close([re, im], [w(p).im, -w(p).re])
  }
  const H3 = hyperbolic(3)
  const [p, q] = [point(H3, 2), point(H3, 2)]
  near(upperHalfSpace.distance(halfSpace(H3).to(p), halfSpace(H3).to(q)), H3.distance(p, q))
  close(upperHalfSpace.toBall(halfSpace(H3).to(p)), poincare(H3).to(p))
  // The points of S³ are the unit quaternions.
  const S = spherical(3)
  close(S.point([0.3, 0.1, -0.7]), SU2.exp([0.6, 0.2, -1.4]))
})

test('geodesics solve the equation of the metric in the conformal picture', () => {
  for (const k of [1, -1, -0.3]) {
    const X = spaceForm(2, k)
    const { to, vector } = conformal(X)
    const p = X.point([0.4, -0.2])
    const v = X.direction(p, X.point([-0.3, 0.6]))
    const metric = metricOn(space(`conformal ${k}`, 2), (x, y) => {
      const size = x
        .square()
        .add(y.square())
        .mul(k / 4)
        .add(1)
        .square()
        .reciprocal()
      return diagonal(size, size)
    })
    const numerical = metric.geodesic(to(p), vector(p, v), 1.2)
    close(numerical.evaluate(1.2), to(X.exp(p, v, 1.2)), 1e-8)
  }
})
