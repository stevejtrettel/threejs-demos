import assert from 'node:assert/strict'
import test from 'node:test'
import { EvaluationError, hopfCircle, Vec3, curve } from 'kit/math'
import { tube } from 'kit/three'
import { basePoint, family, limits, presets, tau } from '../../demos/hopf-links/model.ts'
import { project, unproject } from '../../demos/hopf-links/globe.ts'
import { sculpture } from '../../demos/hopf-links/sculpture.ts'
import { palettes } from '../../demos/_shared/studies/palettes.ts'

const { PI, sin, cos, hypot } = Math
const near = (x, y, eps = 1e-11) => assert.ok(Math.abs(x - y) < eps, [x, y])
const dot = (p, q) => p.x * q.x + p.y * q.y + p.z * q.z
const norm = p => hypot(p.x, p.y, p.z)

// Invert the identity HopfChart stereographic window, then apply h in C².
// This test is independent of the affine plane and parameter used to draw.
function recover(p) {
  const d = 2 / (1 + dot(p, p))
  const re1 = -p.y * d,
    im1 = d - 1,
    re2 = p.x * d,
    im2 = p.z * d
  near(re1 ** 2 + im1 ** 2 + re2 ** 2 + im2 ** 2, 1)
  return new Vec3(
    2 * (re1 * re2 + im1 * im2),
    2 * (im1 * re2 - re1 * im2),
    re1 ** 2 + im1 ** 2 - re2 ** 2 - im2 ** 2,
  )
}

test('inverse projection recovers the requested base point, scale and circle plane', () => {
  for (const lon of [-PI, -1.7, 0, 0.52, 2.7])
    for (const lat of [-1.55, -0.64, 0, 0.87, 1.53]) {
      const base = basePoint(lon, lat)
      const c = hopfCircle(base)
      near(norm(c.axis), 1)
      for (let i = 0; i <= 48; i++) {
        const t = (tau * i) / 48,
          p = c.evaluate(t)
        near(norm(recover(p).sub(base)), 0)
        near(dot(c.axis, p.sub(c.center)), 0)
        near(norm(p.sub(c.center)), c.radius)
        near((1 + dot(p, p)) / 2, c.magnification(t))
      }
      assert.deepEqual(c.evaluate(0), c.evaluate(tau))
    }
})

test('the north pole is exceptional, the south is the unit circle and near-pole evaluation is stable', () => {
  assert.throws(() => hopfCircle(new Vec3(0, 0, 1)), EvaluationError)
  assert.throws(() => hopfCircle(basePoint(0.31, PI / 2)), EvaluationError)
  for (const z of [NaN, 0, 2]) assert.throws(() => hopfCircle(new Vec3(0, 0, z)), RangeError)
  const south = hopfCircle(new Vec3(0, 0, -1))
  near(south.radius, 1)
  near(norm(south.center), 0)
  const close = hopfCircle(new Vec3(1e-10, 0, 1))
  near(close.evaluate(0).z, 2.5e-11, 1e-23)
  near(close.magnification(0), 0.5)
  assert.throws(() => close.magnification(-1), EvaluationError)
  near(close.radius / 2e10, 1)
})

test('both hemispheres of the picker recover the point over the selected strand', () => {
  for (const f of family(24, -0.28, 0.29)) {
    const lon = f.lon + 1.77
    const { x, y, depth } = project(lon, f.lat)
    const p = unproject(x, y, depth >= 0)
    near(norm(basePoint(p.lon, p.lat).sub(basePoint(lon, f.lat))), 0)
  }
})

test('moving the sphere in longitude is precisely a rotation around chart y', () => {
  const d = 0.712
  for (const f of family(24, 0.17, 0.29)) {
    const turned = hopfCircle(basePoint(f.lon + d, f.lat))
    for (const t of [0, 1.2, PI, 4.8]) {
      const p = f.circle.evaluate(t),
        q = turned.evaluate(t)
      near(q.x, cos(d) * p.x + sin(d) * p.z)
      near(q.y, p.y)
      near(q.z, -sin(d) * p.x + cos(d) * p.z)
    }
  }
})

// A single transverse crossing of B's spanning disk gives |link| = 1.
// Solve the plane equation analytically for the two intersection angles.
test('each pair in the sculpture has one transverse disk crossing', () => {
  for (const fibers of [family(2, 0, 0), family(20, -0.5, 0), family(24, 0.54, 0.29)]) {
    for (let i = 0; i < fibers.length; ++i)
      for (let j = 0; j < i; ++j) {
        const a = fibers[i].circle,
          b = fibers[j].circle
        const distance = p => dot(p.sub(b.center), b.axis)
        const h = distance(a.center)
        const x = distance(a.evaluate(0)) - h,
          y = distance(a.evaluate(PI / 2)) - h
        assert.ok(hypot(x, y) > Math.abs(h))
        const phi = Math.atan2(y, x),
          delta = Math.acos(-h / hypot(x, y))
        const radii = [phi - delta, phi + delta].map(t =>
          norm(a.evaluate((t + tau) % tau).sub(b.center)),
        )
        // Signed plane distance decreases at phi+delta. This window gives −1.
        assert.ok(radii[0] > b.radius && radii[1] < b.radius)
      }
  }
})

// See docs/library/hopf-links.md. Bound every triangle by its distance from
// the exact centerline and lift that bound back to S³. No camera involved.
test('even the tapered triangles stay inside disjoint neighborhoods of the fibers', () => {
  const { latitudeDegrees, count, width, fraction, segments } = limits
  const lat = (latitudeDegrees * PI) / 180 + Math.max(...Object.values(presets).map(p => p.ripple))
  assert.ok(lat < PI / 2)
  const a = cos(PI / 4 + lat / 2),
    b = sin(PI / 4 + lat / 2)
  const minAngle = 2 * Math.asin(cos(lat) * sin(PI / count))
  const minWidth = Math.min(width, fraction * minAngle)
  // Linear interpolation error for the center and radius, plus Float32 storage.
  const extent = (1 + b) / a + width / (1 - b)
  const error = ((1 / a + (width * b) / a ** 2) * (tau / segments) ** 2) / 8 + 2 ** -23 * extent
  // Split the magnification interval to keep both bounds tight.
  for (const [lo, hi] of [
    [0.5, 8],
    [8, 1 / (1 - b)],
  ]) {
    for (const w of [minWidth, width]) {
      const enlarged = w + error / lo
      const factor = 1 - enlarged * Math.sqrt(hi / 2)
      assert.ok(factor > 0 && enlarged / factor < 2 * sin(w / (8 * fraction)))
    }
  }
})

test('shading swaps materials without changing the selected color or rebuilding the tubes', () => {
  const art = sculpture()
  art.shape(family(3, 0, 0.29))
  const mesh = art.group.children[1]
  const { geometry, material: satin } = mesh
  const version = geometry.attributes.position.version
  const palette = palettes.Lagoon.dark
  const swatches = [...art.paint(palette, 3, 1, false)]
  const satinNode = satin.colorNode
  art.setGrid(0.32)
  assert.equal(satin.colorNode, satinNode)
  const toon = art.paint(palette, 3, 1, true)
  const ink = mesh.material
  const inkNode = ink.colorNode
  art.setGrid(0)
  assert.equal(ink.colorNode, inkNode)
  assert.deepEqual(toon, swatches)
  assert.equal('#' + ink.color.getHexString(), palette.curve)
  assert.ok(ink.isMeshBasicNodeMaterial && ink.colorNode && !mesh.castShadow)
  art.paint(palettes.Iris.light, 3, 2, true)
  assert.equal(mesh.material, ink)
  assert.equal('#' + art.group.children[2].material.color.getHexString(), palettes.Iris.light.curve)
  art.paint(palette, 3, 1, false)
  assert.equal(mesh.material, satin)
  assert.ok(mesh.castShadow && mesh.receiveShadow)
  assert.equal(mesh.geometry, geometry)
  assert.equal(geometry.attributes.position.version, version)
  let disposed = 0
  for (const m of [ink, satin]) m.addEventListener('dispose', () => disposed++)
  art.dispose()
  assert.equal(disposed, 2)
})

test('variable width respects the slope, rejects broken seams and updates in place', () => {
  const segment = curve([0, 1], t => [t, 0, 0])
  const mesh = tube(segment, { radius: t => 0.1 + 0.2 * t, segments: 8 })
  const { position, normal } = mesh.geometry.attributes
  for (let i = 0; i < position.count; ++i) {
    near(hypot(position.getY(i), position.getZ(i)), 0.1 + 0.2 * position.getX(i), 1e-6)
    near(normal.getX(i), -0.2 / hypot(1, 0.2), 1e-6)
  }
  mesh.dispose()
  const [a, b] = family(7, 0, 0.29)
  assert.throws(() => tube(a.circle, { closed: true, radius: t => 0.1 + t }), /radii/)
  assert.throws(() => tube(a.circle, { radius: () => NaN }), /radius/)
  let source = a
  const ring = tube(a.circle, { closed: true, radius: t => source.radiusAt(t) })
  const buffer = ring.geometry.attributes.position.array
  source = b
  ring.update(b.circle)
  assert.equal(ring.geometry.attributes.position.array, buffer)
  assert.deepEqual(buffer.slice(0, 51), buffer.slice(-51))
  ring.dispose()
})
