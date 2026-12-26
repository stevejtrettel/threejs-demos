import assert from 'node:assert/strict'
import test from 'node:test'
import { chart, components, surfaceGeometry, graphFrame, parallelGuide, geodesic } from 'kit/math'

const near = (a, b, tol = 1e-8) => assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b)
const zero = [0, 0, 0]
test('immersion and graph routes agree on oriented forms, Christoffel vectors and frame connection', () => {
  for (const [a, b, c, d, e] of [
    [0, 0, 1, 0, 1],
    [0.7, -2, -0.4, 0.3, 2],
    [-1, 0, 0, -1, 0.5],
  ]) {
    const g = surfaceGeometry({
      u: [1, 0, a],
      v: [0, 1, b],
      uu: [0, 0, c],
      uv: [0, 0, d],
      vv: [0, 0, e],
    })
    const fast = graphFrame(a, b, c, d, e)
    for (const k of Object.keys(fast)) near(g[k], fast[k], 1e-14)
    const w = Math.hypot(1, a, b)
    near(g.area, w)
    near(g.normal[2], 1 / w)
    near(g.first[1], a * b)
    near(g.K, (c * e - d * d) / w ** 4)
    near(g.mean, ((1 + b * b) * c - 2 * a * b * d + (1 + a * a) * e) / (2 * w ** 3))
    for (const [i, h] of [c, d, e].entries()) {
      near(g.second[i], h / w)
      near(g.christoffel[i][0], (h * a) / w ** 2)
      near(g.christoffel[i][1], (h * b) / w ** 2)
    }
  }
  assert.throws(
    () => surfaceGeometry({ u: [1, 2, 3], v: [2, 4, 6], uu: zero, uv: zero, vv: zero }),
    /Singular/,
  )
})

test('equal arc steps and transported rays are unchanged by skew, nonuniform plane coordinates', () => {
  const f = u => u + 0.5 * u ** 3
  const field = u =>
    surfaceGeometry({
      u: [1 + 1.5 * u * u, 0, 0],
      v: [0.6, 1, 0],
      uu: [3 * u, 0, 0],
      uv: zero,
      vv: zero,
    })
  const guide = parallelGuide(field, [-1, 1], t => ({ point: [t, 0], velocity: [1, 0] }))
  near(guide.length, 3)
  for (let i = 0; i <= 16; i++) {
    const s = (guide.length * i) / 16
    const { point, turn } = guide.atDistance(s)
    near(f(point[0]), s - 1.5)
    const ray = geodesic(field, point, Math.atan2(0.8, 0.6) + turn, 4, {
      bounds: chart([-2, 2], [0, 1]),
      jacobi: [-0.8, 0],
    })
    assert.equal(ray.edge, 'vMax')
    near(ray.length, 1.25)
    const [u, v, theta, j] = ray.trajectory.evaluate(ray.length)
    near(f(u) + 0.6 * v, s - 1.5 + 0.75)
    near(v, 1)
    near(theta, Math.atan2(0.8, 0.6))
    near(j, -0.8)
    assert.deepEqual(ray.foci, [])
  }
  assert.throws(() => guide.atDistance(-1), RangeError)
  assert.throws(
    () => parallelGuide(field, [0, 1], () => ({ point: [0, 0], velocity: [0, 0] })),
    /regular/,
  )
  assert.throws(
    () => geodesic(field, [0, 0], -0.5, 1, { bounds: chart([-2, 2], [0, 1]) }),
    /Outward/,
  )
})

// Unit sphere, stereographic from the south pole, first frame vector along u.
function sphere(u, v) {
  const a = 2 / (1 + u * u + v * v)
  return { A: a, B: 0, C: a, K: 1, omegaU: v * a, omegaV: -u * a }
}
test('signed frame holonomy agrees with cap area, independent of curve speed', () => {
  const r = 0.5
  for (const sign of [1, -1]) {
    const guide = parallelGuide(sphere, [0, 2 * Math.PI], t => {
      const phi = sign * (t + 0.65 * Math.sin(t)),
        d = sign * (1 + 0.65 * Math.cos(t))
      const x = r * Math.cos(phi),
        y = r * Math.sin(phi)
      return { point: [x, y], velocity: [-y * d, x * d] }
    })
    near(guide.turn, sign * 2 * Math.PI * 0.4)
    near(guide.length, 2 * Math.PI * 0.8)
    const mid = guide.atDistance(guide.length / 4)
    near(mid.point[0], 0)
    near(mid.point[1], sign * r)
    near(mid.turn, guide.turn / 4)
  }
})

test('sphere rays follow great circles and distinguish stripe and fan foci', () => {
  for (const stripe of [true, false]) {
    const r = geodesic(sphere, [-1, 0], 0, 3.6, { jacobi: stripe ? [1, 0] : [0, 1] })
    assert.equal(r.foci.length, 1)
    near(r.foci[0], stripe ? Math.PI / 2 : Math.PI)
    for (const s of [0.1, 0.5, 1.5, 3.1, 3.6]) {
      const [u, v, theta, j] = r.trajectory.evaluate(s)
      near(u, Math.tan(s / 2 - Math.PI / 4))
      near(v, 0)
      near(theta, 0)
      near(j, stripe ? Math.cos(s) : Math.sin(s))
    }
  }
})

test('a geodesic on a graph satisfies the coordinate acceleration equation and its angular variation', () => {
  const field = (x, y) => graphFrame(x + 0.3 * y, 0.3 * x - y, 1, 0.3, -1)
  const launch = a => geodesic(field, [0.7, -0.2], a, 3).trajectory
  const angle = 0.8,
    h = 1e-5,
    s = 1.25
  const ray = launch(angle)
  const [x, y, a, j] = ray.evaluate(s),
    g = field(x, y)
  const [u, v] = components(g, Math.cos(a), Math.sin(a))
  const velocity = t => {
    const [x, y, a] = ray.evaluate(t)
    return components(field(x, y), Math.cos(a), Math.sin(a))
  }
  const l = velocity(s - h),
    r = velocity(s + h)
  const p = x + 0.3 * y,
    q = 0.3 * x - y,
    bend = -(u * u + 0.6 * u * v - v * v) / (1 + p * p + q * q)
  near((r[0] - l[0]) / (2 * h), bend * p, 1e-7)
  near((r[1] - l[1]) / (2 * h), bend * q, 1e-7)
  const below = launch(angle - h).evaluate(s),
    above = launch(angle + h).evaluate(s)
  const du = (above[0] - below[0]) / (2 * h),
    dv = (above[1] - below[1]) / (2 * h)
  near(g.A * du + g.B * dv, -Math.sin(a) * j, 1e-6)
  near(g.C * dv, Math.cos(a) * j, 1e-6)
})

test('singular, outward and edge-tangent data do not silently draw invalid rays', () => {
  const bounds = chart([0, 1], [0, 1])
  const plane = () => graphFrame(0, 0, 0, 0, 0)
  assert.throws(() => geodesic(() => ({ ...plane(), C: 0 }), [0, 0], 0, 1), /frame/)
  assert.throws(() => geodesic(plane, [0.5, 0], 0, 1, { bounds }), /Tangent/)
  assert.throws(() => geodesic(plane, [0, 0.5], Math.PI, 1, { bounds }), /Outward/)
  assert.throws(() => geodesic(plane, [0.3, 2], 1, 1, { bounds }), /outside/)
})

test('actual board families clip to the rectangle and the central stripe focuses where its neighbors cross', async () => {
  const { board, middle, count } = await import('../../demos/geodesic-boards/model.ts')
  for (const kind of ['ridge', 'hill', 'plane']) {
    const b = board(kind)
    for (const [mode, p, angle, width] of [
      ['stripes', [-2.5, 0], 6, 0.78],
      ['stripes', [-2, 2.55], 38, 0.96],
      ['fan', [3.6, -2.55], -38, 0.96],
      ['fan', [-2.5, 0], 6, 0.34],
    ]) {
      const family = b.launch(mode, p, angle, width)
      assert.equal(family.length, count)
      for (const ray of family) {
        assert.ok(ray.edge)
        const end = ray.path.evaluate(ray.length)
        near(Math.min(3.7 - Math.abs(end[0]), 2.6 - Math.abs(end[1])), 0)
        for (let i = 0; i < 12; i++) {
          const q = ray.path.evaluate(ray.length * (i / 12))
          assert.ok(Math.abs(q[0]) <= 3.7 + 1e-9 && Math.abs(q[1]) <= 2.6 + 1e-9)
        }
        if (kind === 'plane') assert.deepEqual(ray.foci, [])
      }
    }
  }
  const b = board('ridge')
  const rays = b.launch('stripes', [-2.5, 0], 6, 0.002)
  const central = rays[middle],
    focus = central.foci[0]
  near(focus, 3.848, 0.001)
  const transverse = s => {
    const [x, y, theta] = central.trajectory.evaluate(s),
      g = b.frame(x, y)
    const a = rays[middle - 1].path.evaluate(s),
      c = rays[middle + 1].path.evaluate(s)
    const spacing = (0.002 * b.guide.length) / middle
    const du = (c[0] - a[0]) / (2 * spacing),
      dv = (c[1] - a[1]) / (2 * spacing)
    return -(g.A * du + g.B * dv) * Math.sin(theta) + g.C * dv * Math.cos(theta)
  }
  near(transverse(focus), 0, 1e-5)
  assert.ok(transverse(focus - 0.05) > 0 && transverse(focus + 0.05) < 0)
})
