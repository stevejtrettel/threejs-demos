import assert from 'node:assert/strict'
import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Raycaster, Vector3 } from 'three-study/webgpu'
import { encodeMeshFields, readMeshFields } from 'kit/mesh-fields'
import { fieldSheet } from 'kit/three/field'
import { unitSphere, evolve } from '../../demos/sphere-heat/model.ts'
import { flip, patch } from '../../demos/sphere-heat/edit.ts'

const S = unitSphere(2)
const heat = evolve(S, 0.4, 16)
const fields = { temperature: heat.field, difference: heat.difference }
const bytes = encodeMeshFields(fields)
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, a + ' vs ' + b)

test('sphere file round trip between processes and independently summed lumped error', t => {
  const dir = mkdtempSync(join(tmpdir(), 'sphere-heat-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'field.ktmf')
  execFileSync(process.execPath, ['demos/sphere-heat/save.mjs', path])
  const data = readMeshFields(readFileSync(path))
  const { x, faces } = data.mesh.geometry()
  assert.deepEqual({ x, faces }, S.mesh.geometry())
  for (const [name, field] of Object.entries(fields))
    assert.deepEqual(data.field(name).coefficients(), field.coefficients())
  const d = data.field('difference')
  let area = 0,
    sum = 0
  const distance = (a, b) => Math.hypot(...[0, 1, 2].map(j => x[3 * a + j] - x[3 * b + j]))
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = faces.subarray(i, i + 3)
    const A = distance(a, b),
      B = distance(b, c),
      C = distance(c, a),
      s = (A + B + C) / 2
    const w = Math.sqrt(s * (s - A) * (s - B) * (s - C))
    area += w
    sum += (w * (d.at(a) ** 2 + d.at(b) ** 2 + d.at(c) ** 2)) / 3
  }
  near(Math.sqrt(sum / area), heat.spaceError)
  const example = readMeshFields(readFileSync('demos/sphere-heat-replay/sphere.ktmf'))
  for (const source of [data, example])
    near(
      source.field('temperature').evaluate(source.mesh.point(17, [0.2, 0.3, 0.5])),
      -0.06018750740865583,
    )
})

test('readers own arrays, check support and weights, reject stale fields after a flip', () => {
  const padded = new Uint8Array(bytes.length + 7)
  padded.set(bytes, 7)
  const a = readMeshFields(padded.subarray(7)),
    b = readMeshFields(bytes)
  const u = a.field('temperature'),
    p = a.mesh.point(17, [0.2, 0.3, 0.5])
  padded.fill(0)
  a.mesh.geometry().faces.fill(0)
  u.coefficients().fill(0)
  near(u.evaluate(p), -0.06018750740865583)
  assert.throws(() => b.field('temperature').evaluate(p), /another mesh/)
  assert.throws(() => a.field('other'), /temperature, difference/)
  assert.throws(() => a.mesh.point(17, [1, 1, 1]), /face point/)
  assert.throws(() => u.evaluate({ ...p, face: -1 }), /face point/)
  const edit = flip(S, patch(S))
  const next = edit.transfer(heat.field, 'interpolate')
  assert.throws(() => encodeMeshFields({ ...fields, next }), /different surfaces/)
  assert.throws(() => encodeMeshFields({}), /at least one/)
})

test('bad lengths, names, versions, indices and nonfinite data fail before use', () => {
  assert.throws(() => readMeshFields(bytes.slice(1)))
  assert.throws(() => readMeshFields(bytes.slice(0, -1)), /length/)
  function corrupt(offset, value, real = false) {
    const copy = bytes.slice(),
      v = new DataView(copy.buffer)
    if (real) v.setFloat64(offset, value, true)
    else v.setUint32(offset, value, true)
    assert.throws(() => readMeshFields(copy))
  }
  corrupt(4, 2)
  corrupt(8, 0xffffffff)
  corrupt(20, 0)
  corrupt(84, NaN, true)
  corrupt(84 + 24 * S.mesh.vertices, S.mesh.vertices)
  corrupt(bytes.length - 8, Infinity, true)
})

test('translated triangle survives Float32 conversion, two drawings pick independently', () => {
  const x = Float64Array.of(1e9, 0, 0, 1e9 + 1, 0, 0, 1e9, 1, 0)
  const surface = { mesh: () => ({ x, faces: Uint32Array.of(0, 1, 2) }) }
  const data = readMeshFields(
    encodeMeshFields({ u: { surface, coefficients: () => Float64Array.of(0, 1, 2) } }),
  )
  const u = data.field('u')
  const colors = {
    range: [0, 2],
    palette: [
      [0, 0, 0],
      [255, 255, 255],
    ],
  }
  const a = fieldSheet(u, colors),
    b = fieldSheet(u, colors)
  const ray = new Raycaster(new Vector3(1e9 + 0.25, 0.25, 2), new Vector3(0, 0, -1))
  try {
    a.updateMatrixWorld()
    b.updateMatrixWorld()
    const hit = ray.intersectObject(a)[0]
    const p = a.readHit(hit)
    near(u.evaluate(p), 0.75)
    assert.deepEqual(data.mesh.position(p), [1e9 + 0.25, 0.25, 0])
    assert.throws(() => b.readHit(hit), /hit/)
    const position = b.geometry.getAttribute('position')
    a.dispose()
    b.recolor({ ...colors, range: [-1, 1] })
    assert.equal(b.geometry.getAttribute('position'), position)
    near(u.evaluate(b.readHit(ray.intersectObject(b)[0])), 0.75)
  } finally {
    a.dispose()
    b.dispose()
  }
})
