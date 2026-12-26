import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { triangleMesh, sections, cut, boundary } from 'kit/geometry'
import { readMeshFields } from 'kit/mesh-fields'
import { pathTubes } from 'kit/three/path'

const file = new URL('../../demos/sphere-heat-replay/sphere.ktmf', import.meta.url)
const saved = readMeshFields(readFileSync(file)).field('temperature')

function renumber(field, order) {
  const { x, faces } = field.mesh.geometry()
  const inverse = new Uint32Array(order.length)
  order.forEach((i, j) => {
    inverse[i] = j
  })
  return triangleMesh({
    x: Float64Array.from(x, (_, i) => x[3 * order[Math.floor(i / 3)] + (i % 3)]),
    faces: faces.map(i => inverse[i]),
  }).field(Float64Array.from(order, i => field.at(i)))
}

test('the saved heat equator retains its source weights, winding and geometry under renumbering', () => {
  const ids = Array.from(saved.coefficients().keys())
  const reverse = renumber(saved, [...ids].reverse())
  const sorted = renumber(
    saved,
    ids.sort((i, j) => Math.abs(saved.at(i)) - Math.abs(saved.at(j))),
  )
  const reference = sections(saved, [0, 0.01])
  for (const field of [saved, reverse, sorted]) {
    const contours = sections(field, [0, 0.01])
    for (const [i, { level, lines }] of contours.entries()) {
      assert.equal(lines.length, 1)
      const [line] = lines
      assert.equal(line.path.closed, true)
      assert.equal(line.segments.length, level === 0 ? 48 : 46)
      assert.deepEqual(line.path, reference[i].lines[0].path)
      assert.ok(Math.abs(line.length - (level === 0 ? 6.24363741524647 : 6.23024977464563)) < 1e-13)
      for (const [j, { start, end }] of line.segments.entries()) {
        for (const [offset, p] of [start, end].entries()) {
          assert.deepEqual(field.mesh.position(p), line.path.points[j + offset])
          assert.equal(p.weights.filter(w => w > 0).length, 2)
          assert.ok(Math.abs(field.evaluate(p) - level) < 1e-15)
        }
      }
      // A usable centerline is independent of the availability of a cut mesh.
      const drawing = pathTubes(line.path)
      try {
        assert.equal(drawing.children.length, 1)
        assert.ok(
          drawing.children[0].geometry.getAttribute('position').array.every(Number.isFinite),
        )
      } finally {
        drawing.dispose()
      }
    }
    assert.throws(() => cut(field.mesh, field), /orientation in Float64 on source face/)
    const piece = cut(field.mesh, field, 0.01)
    assert.equal(piece.mesh.triangles, 222)
    assert.deepEqual(piece.rim[0].path, contours[1].lines[0].path)
    assert.equal(boundary(piece.mesh).length, 1)
  }
})

const triangle = triangleMesh({
  x: Float64Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0),
  faces: Uint32Array.of(0, 1, 2),
})

test('a small crossing weight survives rounding of its complement and changes of scalar units', () => {
  const tiny = 2 ** -60
  for (const scale of [2 ** -900, 1, 2 ** 900]) {
    const field = triangle.field(Float64Array.of(-tiny * scale, scale, scale))
    for (const u of [field, renumber(field, [2, 1, 0])]) {
      const line = sections(u, [0])[0].lines[0]
      assert.deepEqual(line.path.points, [
        [tiny, 0, 0],
        [0, tiny, 0],
      ])
      assert.deepEqual(line.segments[0].start.weights, [1, tiny, 0])
      const piece = cut(u.mesh, u)
      assert.deepEqual(piece.rim[0].path, line.path)
      assert.equal(piece.restrict(u).at(1), 0)
    }
  }
  // At an exact tie there is only a point contact.
  const tied = triangle.field(Float64Array.of(0, 1, 1))
  assert.equal(sections(tied, [0])[0].lines.length, 0)
})

test('overflowing scalar spans and unrepresentable weights have explicit outcomes', () => {
  const max = Number.MAX_VALUE
  const field = triangle.field(Float64Array.of(-max, max, max))
  assert.deepEqual(sections(field, [max / 2])[0].lines[0].path.points, [
    [0.75, 0, 0],
    [0, 0.75, 0],
  ])
  const underflow = triangle.field(Float64Array.of(-Number.MIN_VALUE, max, max))
  for (const u of [underflow, renumber(underflow, [1, 2, 0])])
    assert.throws(() => sections(u, [0]), /weight outside Float64 precision/)
})

test('loss of spatial precision is diagnosed independently of scalar classification', () => {
  const shifted = triangleMesh({
    x: Float64Array.of(1, 1, 0, 2, 1, 0, 1, 2, 0),
    faces: Uint32Array.of(0, 1, 2),
  })
  const field = shifted.field(Float64Array.of(-(2 ** -60), 1, 1))
  const [line] = sections(field, [0])[0].lines
  assert.equal(line.length, 0)
  assert.notDeepEqual(line.segments[0].start.weights, line.segments[0].end.weights)
  assert.throws(() => cut(shifted, field), /orientation in Float64 on source face 0/)
})
