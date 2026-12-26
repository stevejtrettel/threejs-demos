// The mathematics of three rebuilt World scenes.
import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three-study/webgpu'
import { grid, sample } from 'kit/math'
import { strip } from '../../demos/sudanese-mobius/model.ts'
import { map, projections } from '../../demos/world-maps/model.ts'
import { frequency, radii, wave } from '../../demos/flat-torus-modes/model.ts'

const near = (a, b, tolerance = 1e-9) =>
  assert.ok(Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(b)), `${a} vs ${b}`)
function point(X, u, v) {
  const { x, y, z } = X.evaluate(u, v)
  return new Vector3(x, y, z)
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
function firstForm(X, u, v) {
  const J = X.partials(u, v)
  return [dot(J.u, J.u), dot(J.u, J.v), dot(J.v, J.v)]
}

test('the edge of the strip with one half twist stays a round circle as the 3-sphere turns', () => {
  for (const angle of [0, 0.35, 1.1, 2.5]) {
    const X = strip(1, angle, 1e6)
    const edge = Array.from({ length: 24 }, (_, i) => [
      point(X, X.domain.u.b, (i * Math.PI) / 12),
      point(X, X.domain.u.a, (i * Math.PI) / 12),
    ]).flat()
    // The circle through three of the points must contain the others.
    const [a, b, c] = [edge[0], edge[14], edge[29]]
    const ab = b.clone().sub(a),
      ac = c.clone().sub(a)
    const axis = ab.clone().cross(ac)
    const center = axis
      .clone()
      .cross(ab)
      .multiplyScalar(ac.lengthSq())
      .add(ac.clone().cross(axis).multiplyScalar(ab.lengthSq()))
      .divideScalar(2 * axis.lengthSq())
      .add(a)
    const radius = center.distanceTo(a)
    axis.normalize()
    for (const p of edge) {
      near(p.distanceTo(center), radius, 1e-7)
      near(p.clone().sub(center).dot(axis) / radius, 0, 1e-7)
    }
  }
})

test('every strip closes with its two sides exchanged', () => {
  for (const twists of [1, 3, 5, 7]) {
    const X = strip(twists, 0.4, 1e6)
    for (const u of [-0.7, -0.2, 0, 0.6]) {
      assert.ok(point(X, u, 0).distanceTo(point(X, -u, 2 * Math.PI)) < 1e-9)
    }
  }
})

test('Mercator keeps angles, Archimedes keeps area and equirectangular keeps meridians', () => {
  const [mercator, archimedes, equirectangular] = projections
  for (const unroll of [0, 0.3, 1])
    for (const theta of [-2.9, 0.4, 1.7])
      for (const phi of [-1.2, 0.1, 0.9]) {
        // The sphere has E = cos²φ, F = 0, G = 1.
        const c = Math.cos(phi)
        const [E, F, G] = firstForm(map(mercator, 1, unroll), theta, phi)
        near(E / (c * c), G)
        near(F, 0)
        const [e, f, g] = firstForm(map(archimedes, 1, unroll), theta, phi)
        near(Math.sqrt(e * g - f * f), c)
        near(firstForm(map(equirectangular, 1, unroll), theta, phi)[2], 1)
      }
})

test('the globe starts round, faces outward and loses no point on the way to a map', () => {
  for (const projection of projections) {
    const globe = map(projection, 0, 0)
    near(point(globe, 1.1, 0.6).length(), 1)
    const p = point(globe, 0.2, 0.3)
    const J = globe.partials(0.2, 0.3)
    assert.ok(new Vector3(...J.u).cross(new Vector3(...J.v)).dot(p) > 0)
    // East is to the right for a viewer in front.
    assert.ok(J.u[0] > 0)
    for (const wrap of [0, 0.5, 0.9, 1])
      for (const unroll of [0, 0.5, 1]) {
        const X = map(projection, wrap, unroll)
        assert.equal(sample(X, grid(X.domain, { samples: [13, 41] })).issues.size, 0)
      }
    // The last step onto the plane is not a jump.
    assert.ok(
      point(map(projection, 0.7, 1), 3, 0.5).distanceTo(
        point(map(projection, 0.7, 1 - 1e-8), 3, 0.5),
      ) < 1e-6,
    )
  }
})

test('the still torus is a conformal picture of the flat metric, and its frequency uses both radii', () => {
  const shape = 0.8
  const [r1, r2] = radii(shape)
  for (const angle of [0, 0.9, 2.2]) {
    const [E, F, G] = firstForm(wave(3, 3, shape, 0, angle, 1e6), 0.7, 2.1)
    near(E / G, (r1 * r1) / (r2 * r2))
    near(F / Math.sqrt(E * G), 0)
  }
  // Values derived by hand in the World notes.
  near(frequency(3, 0, shape), 3.154, 1e-3)
  near(frequency(0, 3, shape), 9.708, 1e-3)
})

test('only points beyond the reach are left out', () => {
  const X = wave(3, 3, 0.8, 0.1, 5, 6)
  const far = wave(3, 3, 0.8, 0.1, 5, 1e6)
  const { valid, plan } = sample(X, grid(X.domain, { samples: [97, 97] }))
  let missing = 0
  plan.forEach((s, t, k) => {
    const distance = point(far, s, t).length()
    if (Math.abs(distance - 6) > 1e-6) assert.equal(valid[k], Number(distance < 6))
    missing += 1 - valid[k]
  })
  assert.ok(missing > 0)
})
