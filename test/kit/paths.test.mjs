import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Raycaster, Vector3 } from 'three-study/webgpu'
import { samplePath, readPath, runs, interpolate, mapPath, svgPath } from 'kit/paths'
import { pathTubes } from 'kit/three/path'
import { study } from '../../demos/saddle-geodesic/model.ts'
import { kepler } from '../../experiments/math/flows/examples.ts'

test('sample the saddle chart once and keep the original times on both lifts', () => {
  const ray = study(2, 'induced')
  let calls = 0
  const path = samplePath(
    [0, 1],
    t => {
      calls++
      return ray.curve.at(t).point
    },
    { segments: 16, pins: [0.33, 0.33, 0.5] },
  )
  const planar = svgPath(path, p => p)
  const lifted = mapPath(path, ([u, v]) => [u, v, u * v])
  assert.equal(calls, 18)
  assert.deepEqual(path.parameters, lifted.parameters)
  assert.equal(planar.split('L').length, 18)
  const { x, y, z } = ray.geodesic.surface.evaluate(0.33)
  assert.deepEqual(interpolate(lifted, 0.33), [x, y, z])
  assert.equal(calls, 18)
})

test('finite samples across a projection pole and a missing point split both drawings', () => {
  const source = samplePath([-3, 3], t => (t === 2 ? null : [1, t - 0.5]), { segments: 6 })
  const projected = mapPath(
    source,
    ([x, w]) => [x / w, 0, 0],
    (a, b) => a[1] * b[1] > 0,
  )
  const p = readPath(JSON.parse(JSON.stringify(projected)), 3)
  assert.deepEqual(
    [...runs(p)],
    [
      [0, 3],
      [4, 4],
      [6, 6],
    ],
  )
  assert.equal(interpolate(p, 0.5), undefined)
  assert.equal(interpolate(p, 2), undefined)
  assert.equal(interpolate(p, 3.1), undefined)
  assert.deepEqual(interpolate(p, 1), [2, 0, 0])
  assert.equal(svgPath(p, ([x, y]) => [x, y]).match(/M/g).length, 3)
  const tubes = pathTubes(p)
  assert.equal(tubes.children.length, 1)
  tubes.dispose()
})

test('nonuniform samples and multiple tube runs preserve source parameters on a pick', () => {
  const path = samplePath([0, 4], t => [t, 0, 0], {
    segments: 4,
    pins: [0.2],
    connect: (_, t) => t !== 2,
  })
  const radii = []
  const tubes = pathTubes(path, {
    radius: t => {
      radii.push(t)
      return 0.1
    },
  })
  assert.deepEqual(radii, path.parameters)
  assert.equal(tubes.children.length, 2)
  const hit = x =>
    new Raycaster(new Vector3(x, 0.01, 2), new Vector3(0, 0, -1)).intersectObject(tubes)[0]
  for (const x of [0.05, 0.19, 0.3, 0.87, 2.1, 3.9])
    assert.ok(Math.abs(tubes.readHit(hit(x)).parameter - x) < 1e-7)
  assert.equal(hit(1.5), undefined)
  const old = hit(0.1)
  tubes.dispose()
  assert.throws(() => tubes.readHit(old), /hit/)
})

test('explicit closure, immutable captures and malformed files', () => {
  const point = [0, 0]
  const p = samplePath(
    [0, 2 * Math.PI],
    t => {
      point[0] = Math.cos(t)
      point[1] = Math.sin(t)
      return point
    },
    { segments: 8, closed: true },
  )
  point.fill(5)
  assert.deepEqual(p.points.at(-1), [1, 0])
  assert.ok(svgPath(p, q => q).endsWith('Z'))
  const lifted = mapPath(p, ([x, y], t) => [x, y, t])
  assert.equal(lifted.closed, false)
  assert.throws(() => readPath({ ...p, parameters: p.parameters.toReversed() }))
  assert.throws(() => readPath({ ...p, breaks: [2] }))
  assert.throws(() => readPath({ ...p, points: p.points.map(() => [NaN]) }))
  assert.throws(() => readPath(p, 3))
  assert.throws(() => samplePath([0, 1], t => [t], { pins: [2] }))
  assert.throws(
    () =>
      samplePath([0, 1], () => {
        throw new Error('bug')
      }),
    /bug/,
  )
})

test('Kepler replay retains the fifth detected return and distinguishes repeated positions', () => {
  const saved = JSON.parse(readFileSync('demos/kepler-replay/orbit.json', 'utf8'))
  const path = readPath(saved.orbit, 2)
  const shot = kepler().peak.shootDirection([saved.speed], [1], { record: true })
  assert.equal(saved.crossing.occurrence, 5)
  assert.ok(Math.abs(saved.times.at(-1) - shot.t) < 1e-9)
  for (const [i, t] of saved.times.entries()) {
    assert.ok(path.parameters.includes(t))
    assert.ok(Math.abs(t - (i + 0.5) * saved.period) < 1e-8)
    const [x, y] = interpolate(path, t)
    assert.ok(Math.hypot(x - (1 - 2 / (2 - saved.speed ** 2)), y) < 1e-8)
  }
  const helix = mapPath(path, ([x, y], t) => [x, y, t])
  const tubes = pathTubes(helix)
  assert.equal(tubes.children.length, 1)
  assert.ok(interpolate(helix, saved.times[4])[2] > interpolate(helix, saved.times[0])[2])
  tubes.dispose()
})
