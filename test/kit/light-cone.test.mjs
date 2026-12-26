import test from 'node:test'
import assert from 'node:assert/strict'
import { mpLightCone } from 'kit/subjects/light-cone'
import { build, steps, systems, radius } from '../../demos/light-cone/model.ts'

const base = { time: 9, steps: 64, edgeTol: 0.1, initialRays: 8, maxRays: 8, tolerance: 1e-12 }
const near = (x, y, tol = 1e-9) => assert.ok(Math.abs(x - y) < tol, x + ' vs ' + y)

test('flat cone is a translated circle at every time with affine length t', () => {
  const data = mpLightCone([], [-1, 2], { ...base, maxRays: 1024 })
  assert.ok(data.kind === 'complete' && data.worstGap <= base.edgeTol)
  for (let j = 0; j <= data.steps; j++)
    for (let i = 0; i < data.rays; i++) {
      const t = (j / data.steps) * data.time,
        k = 3 * (j * data.rays + i)
      near(data.values[k], -1 + t * Math.cos(data.angles[i]))
      near(data.values[k + 1], 2 + t * Math.sin(data.angles[i]))
      near(data.values[k + 2], t)
    }
})

test('inward radial ray integrates dt = −(1 + 1/r)² dr', () => {
  const { values, rays } = mpLightCone([{ center: [2, 0], mass: 1 }], [0, 0], base)
  for (let j = 0; j <= base.steps; j++) {
    const k = 3 * j * rays,
      r = 2 - values[k]
    near(2 - r + 2 * Math.log(2 / r) + 1 / r - 0.5, (j / base.steps) * base.time)
    near(values[k + 1], 0)
    near(values[k + 2], 2 - r)
  }
})

test('photon orbit at isotropic radius m makes one circuit in 8πm', () => {
  const data = mpLightCone([{ center: [0, 0], mass: 1 }], [1, 0], { ...base, time: 8 * Math.PI })
  for (let j = 0; j <= data.steps; j++) {
    const k = 3 * (j * data.rays + 2),
      a = (2 * Math.PI * j) / data.steps
    near(data.values[k], Math.cos(a))
    near(data.values[k + 1], Math.sin(a))
    near(data.values[k + 2], a)
  }
})

test('binary concentrates rays, resolves geometric gaps and closes the UV seam', () => {
  const d = build('Binary')
  assert.ok(d.worstGap <= 0.15 && d.maxAngle / d.minAngle > 10000)
  assert.equal(d.pending, 0)
  assert.equal(d.limited, 4)
  assert.equal(
    d.density.reduce((x, y) => x + y),
    d.rays,
  )
  assert.equal(d.indices.length, (2 * steps - 1) * d.rays * 3)
  assert.ok(d.normals.every(Number.isFinite))
  for (let j = 0; j <= steps; j++) {
    const a = j * (d.rays + 1),
      b = a + d.rays
    assert.deepEqual(d.positions.slice(3 * a, 3 * a + 3), d.positions.slice(3 * b, 3 * b + 3))
    assert.equal(d.uv[2 * a], 0)
    assert.equal(d.uv[2 * b], 1)
  }
})

test('invalid event, marker and sampling requests are rejected', () => {
  const cone = (x, opts) => mpLightCone([{ center: [0, 0], mass: 1 }], [x, 0], { ...base, ...opts })
  assert.throws(() => cone(0), RangeError)
  assert.throws(() => cone(1, { markerRadius: () => 2 }), RangeError)
  assert.throws(() => cone(1, { edgeTol: 0 }), RangeError)
  assert.throws(() => cone(1, { time: Infinity }), RangeError)
})

test('binary mesh agrees with a tighter run on a different angular lattice', () => {
  const mesh = build('Binary')
  const { holes, time } = systems.Binary
  const fine = mpLightCone(holes, [0, 0], {
    time,
    steps: 2 * steps,
    initialRays: 677,
    maxRays: 12000,
    edgeTol: 0.075,
    markerRadius: () => radius,
  })
  assert.ok(fine.worstGap <= 0.075)
  // Interpolate the actual Float32 mesh at the new angles, including the seam.
  let i = 0,
    worst = 0
  for (let k = 0; k < fine.rays; k++) {
    const u = fine.angles[k] / (2 * Math.PI)
    while (mesh.uv[2 * (i + 1)] <= u) i++
    const w = (u - mesh.uv[2 * i]) / (mesh.uv[2 * i + 2] - mesh.uv[2 * i])
    for (let j = 0; j <= steps; j++) {
      const a = 3 * (j * (mesh.rays + 1) + i),
        b = 3 * (2 * j * fine.rays + k)
      const dx = fine.values[b] - (1 - w) * mesh.positions[a] - w * mesh.positions[a + 3]
      const dy = fine.values[b + 1] - (1 - w) * mesh.positions[a + 1] - w * mesh.positions[a + 4]
      worst = Math.max(worst, Math.hypot(dx, dy))
    }
  }
  assert.ok(worst < 0.0005, 'largest spatial discrepancy ' + worst)
})
