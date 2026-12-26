import test from 'node:test'
import assert from 'node:assert/strict'
import { geodesic } from '../../kit/math/geodesics.ts'
import { connectivity } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import {
  surfaces,
  shape,
  turn,
  dot,
  distance,
  norm,
  direction,
  ellipsoidUmbilics,
  lineIndex,
  line,
} from '../../demos/surface-paths/geometry.ts'
import { ray, fan, disk, transport, through } from '../../demos/surface-paths/flow.ts'
import { metricRay, torusMetric, torusPoint } from '../../demos/surface-paths/metric.ts'
import { crossings, unfold } from '../../demos/surface-paths/front.ts'
const [torus, sphere, ellipsoid, clebsch, gyroid] = surfaces
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b)
test('Unit sphere rays have Jacobi field sin(s) and first focus at the antipode', () => {
  const rays = fan(sphere, [1, 0, 0], 4, 24)
  for (const r of rays) {
    near(r.focus, Math.PI, 1e-6)
    for (const [k, z] of r.states.entries()) {
      near(z.j, Math.sin(k * r.dt), 1e-7)
      near(z.p[0], Math.cos(k * r.dt), 1e-7)
      near(dot(z.p, z.v), 0)
      near(norm(z.v), 1)
    }
  }
  assert.ok(crossings(rays).every(c => c?.focus))
})
test('Torus matches the adaptive Geodesic Boards solver and an intrinsic metric integration', () => {
  const frame = (_, v) => {
    const A = 0.9 + 0.38 * Math.cos(v)
    return { A, B: 0, C: 0.38, omegaU: Math.sin(v), omegaV: 0, K: Math.cos(v) / (0.38 * A) }
  }
  const p = [1.28, 0, 0],
    q = shape(torus, p)
  for (const angle of [0.15, 0.57, 1.32]) {
    const l = 3.2
    const r = ray(torus, p, turn(q.e, q.f, angle), l)
    const reference = geodesic(frame, [0, 0], angle, l, { maxStep: 0.05, tolerance: 1e-12 })
    const [u, v, , j] = reference.trajectory.evaluate(l)
    const last = r.states.at(-1)
    near(distance(last.p, torusPoint(u, v)), 0, 1e-6)
    near(last.j, j, 1e-5)
    if (r.focus)
      near(
        r.focus,
        reference.foci.find(t => t > 1e-6),
        1e-5,
      )
    const [a, b] = metricRay(
      torusMetric,
      [0, 0, Math.cos(angle) / 1.28, Math.sin(angle) / 0.38],
      l,
    ).at(-1)
    near(distance(torusPoint(a, b), last.p), 0, 1e-6)
  }
})
test('Principal axes and real asymptotes obey the second form', () => {
  for (const p of ellipsoidUmbilics()) {
    near(shape(ellipsoid, p).gap, 0)
    near(lineIndex(ellipsoid, p), 0.5)
  }
  assert.equal(direction(shape(sphere, [1, 0, 0]), false, 1), null)
  assert.equal(direction(shape(torus, [1.28, 0, 0]), true, 1), null)
  const q = shape(torus, [0.52, 0, 0])
  for (const side of [1, -1]) {
    const a = direction(q, true, side),
      e = direction(q, false, side)
    near(q.form(a, a), 0)
    near(q.form(e, e), side > 0 ? q.hi : q.lo)
    for (const p of line(torus, [0.52, 0, 0], true, side, 0.75)) {
      near(torus.jet(p)[0], 0)
      assert.ok(shape(torus, p).K < 0)
    }
  }
})
test('Transport around a spherical cap agrees with area and reverses on a picked path', () => {
  const r = 0.8,
    d = disk(sphere, [0, 0, 1], r, 192, 0)
  near(d.integral, 2 * Math.PI * (1 - Math.cos(r)), 0.0001)
  near(d.angle, d.integral, 0.0005)
  const p = through(sphere, [
    [0, 0, 1],
    [0.6, 0, 0.8],
    [0, 0.6, 0.8],
    [0, 0, 1],
  ])
  near(transport(sphere, p, [1, 0, 0]).angle, -transport(sphere, p.reverse(), [1, 0, 0]).angle)
  assert.throws(() =>
    through(sphere, [
      [0, 0, 1],
      [0, 0, -1],
    ]),
  )
})
test('Polyhedral unfolding preserves length across a right angle and reports boundary and vertex stops', () => {
  const mesh = {
    x: Float64Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1),
    faces: Uint32Array.of(0, 1, 2, 1, 0, 3),
  }
  const m = connectivity(triangleMesh(mesh))
  const r = unfold(m, 0, [0, -1, 0], 0.6)
  near(distance(r.path.at(-1), [1 / 3, 0, 0.6 - 1 / 3]), 0)
  assert.equal(unfold(m, 0, [0, -1, 0], 2).reason, 'rim')
  assert.equal(unfold(m, 0, [-1, -1, 0], 2).reason, 'vertex')
})
test('Implicit rays stay tangent and respect the clip', () => {
  for (const [s, p] of [
    [clebsch, [0, 0, -1 / 3]],
    [gyroid, [0, 0, 0]],
  ]) {
    const rays = fan(s, p, 2, 8)
    for (const r of rays)
      for (const { p, v } of r.states) {
        const [f, g] = s.jet(p)
        near(f, 0)
        near(dot(g, v), 0)
        near(norm(v), 1)
        assert.ok(!s.inside || s.inside(p))
      }
    assert.equal(
      rays.some(r => r.clipped),
      s === clebsch,
    )
  }
})
test('On the torus the opposite meridians meet before a conjugate point', () => {
  const rays = fan(torus, [1.28, 0, 0], 1.6, 64)
  const cut = crossings(rays)[16]
  assert.ok(cut && !cut.focus)
  near(cut.time, 0.38 * Math.PI, 0.001)
  near(distance(cut.p, [0.52, 0, 0]), 0, 0.0001)
})
