import test from 'node:test'
import assert from 'node:assert/strict'
import { surface } from 'kit/math'
import { triangleMesh, triangulate, cut, insideBall, boundary, sections } from 'kit/geometry'
import { encodeMeshFields, readMeshFields } from 'kit/mesh-fields'
import { runs } from 'kit/paths'
import { experiment, X, K, levels, smoothRim } from '../../demos/saddle-cut/model.ts'

const near = (a, b, tol = 1e-12) => assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b)
const plane = surface([-1, 1], [-1, 1], (u, v) => [u, v, 0])

test('the rim uses exactly the oriented boundary edges and positions of the clipped saddle', () => {
  const { mesh } = triangulate(X, { samples: [17, 17] })
  const piece = cut(mesh, insideBall(1))
  const borders = boundary(piece.mesh)
  assert.equal(borders.length, 1)
  assert.equal(piece.rim.length, 1)
  const rim = piece.rim[0]
  const keys = line => line.segments.map(s => s.a + ':' + s.b).sort()
  assert.deepEqual(keys(rim), keys(borders[0]))
  assert.equal(rim.path.closed, true)
  assert.equal(new Set(rim.segments.map(s => s.a)).size, rim.segments.length)
  const { x, faces } = piece.mesh.geometry()
  assert.equal(
    piece.mesh.vertices - (faces.length + rim.segments.length) / 2 + piece.mesh.triangles,
    1,
  )
  for (const [i, { a, start }] of rim.segments.entries()) {
    assert.deepEqual(rim.path.points[i], Array.from(x.slice(3 * a, 3 * a + 3)))
    mesh.position(start).forEach((v, j) => assert.ok(v === rim.path.points[i][j]))
  }
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = faces.subarray(i, i + 3)
    const dx = j => x[3 * j] - x[3 * a],
      dy = j => x[3 * j + 1] - x[3 * a + 1]
    assert.ok(dx(b) * dy(c) - dy(b) * dx(c) > 0)
  }
  for (const [u, v] of smoothRim(1).points) near(Math.hypot(u, v, u * v), 1)
})

test('a linear field agrees at face interiors before and after clipping and file replay', () => {
  const patch = triangulate(X, { samples: [11, 9] })
  const k = patch.sampleField(K)
  const piece = cut(patch.mesh, insideBall(0.95))
  const field = piece.restrict(k)
  const saved = readMeshFields(encodeMeshFields({ curvature: field }))
  for (let i = 0; i < piece.mesh.triangles; i++) {
    const p = piece.mesh.point(i, [0.2, 0.3, 0.5])
    const q = piece.source(p)
    near(field.evaluate(p), k.evaluate(q))
    near(field.evaluate(p), saved.field('curvature').evaluate(saved.mesh.point(i, p.weights)))
    const position = piece.mesh.position(p)
    patch.mesh.position(q).forEach((v, j) => near(v, position[j]))
    patch.coordinates(q).forEach((v, j) => near(v, position[j]))
  }
  const other = triangulate(X, { samples: [11, 9] })
  assert.throws(() => cut(other.mesh, k), /another mesh/)
  assert.throws(() => piece.restrict(other.sampleField(K)), /another mesh/)
  assert.throws(() => piece.source(patch.mesh.point(0, [1, 0, 0])), /another mesh/)
})

test('independent refinement toward exact curvature circles and a smooth ball crossing', () => {
  const update = experiment()
  let previous = Infinity,
    errors = levels.map(() => Infinity),
    path
  for (const n of [9, 17, 33, 65]) {
    const result = update(n, 1)
    if (path) assert.equal(path, result.path)
    path = result.path
    const [u, v] = path.points.at(-1)
    near(Math.hypot(u, v, u * v), 1)
    assert.ok(result.error < previous / 3)
    previous = result.error
    const { patch } = result
    errors = sections(patch.sampleField(K), levels).map(({ lines, level }, i) => {
      assert.equal(lines.length, 1)
      const chart = lines[0].inChart(patch.coordinates)
      assert.ok(chart.closed)
      const radius = Math.sqrt(1 / Math.sqrt(-level) - 1)
      const error = Math.max(...chart.points.map(([x, y]) => Math.abs(Math.hypot(x, y) - radius)))
      assert.ok(error < errors[i])
      return error
    })
  }
  assert.ok(previous < 0.0007 && Math.max(...errors) < 0.0008)
})

test('periodic cylinder joins incidence and splits the contour at its chart seam', () => {
  const X = surface([0, 2 * Math.PI], [-1, 1], (u, v) => [Math.cos(u), Math.sin(u), v])
  const open = triangulate(X, { samples: [9, 4] })
  const patch = triangulate(X, { samples: [8, 4], periodic: 'u' })
  assert.equal(open.mesh.vertices, 36)
  assert.equal(patch.mesh.vertices, 32)
  assert.equal(patch.mesh.triangles, 48)
  assert.equal(boundary(open.mesh).length, 1)
  assert.equal(boundary(patch.mesh).length, 2)
  const field = patch.sampleField((u, v) => v)
  const line = sections(field, [0])[0].lines[0]
  assert.equal(line.path.closed, true)
  near(line.length, 16 * Math.sin(Math.PI / 8))
  const chart = line.inChart(patch.coordinates)
  assert.equal(chart.closed, false)
  let width = 0
  for (const [a, b] of runs(chart)) width += Math.abs(chart.points[b][0] - chart.points[a][0])
  near(width, 2 * Math.PI)
  assert.equal(boundary(cut(patch.mesh, field).mesh).length, 2)
  assert.throws(() => triangulate(X, { samples: [2, 4], periodic: 'u' }))
})

test('holes remove whole incident cells, while coincident sheets remain distinct', () => {
  const hole = surface([-1, 1], [-1, 1], (u, v) => [u, v, u === 0 && v === 0 ? NaN : 0])
  const patch = triangulate(hole, { samples: [5, 5] })
  assert.equal(patch.issues.size, 1)
  assert.equal(patch.mesh.triangles, 24)
  assert.equal(boundary(patch.mesh).length, 2)
  const fold = surface([-1, 1], [-1, 1], (u, v) => [u * u, v, 0])
  const folded = triangulate(fold, { samples: [5, 5] })
  const { lines } = sections(
    folded.sampleField(u => u * u),
    [0.25],
  )[0]
  assert.equal(lines.length, 2)
  const starts = lines.map(l => l.inChart(folded.coordinates).points[0][0]).sort()
  assert.deepEqual(starts, [-0.5, 0.5])
  for (const line of lines) near(line.length, 2)
})

test('edge ties, plateaus, branch points, contact and empty area have explicit outcomes', () => {
  const patch = triangulate(plane, { samples: [3, 3] })
  const field = patch.sampleField(u => u)
  const [middle, empty] = sections(field, [0, -1])
  assert.equal(middle.lines.length, 1)
  near(middle.lines[0].length, 2)
  assert.equal(empty.lines.length, 0)
  assert.equal(cut(patch.mesh, field, -1).mesh.vertices, 0)
  const plateau = sections(
    patch.sampleField(() => 0),
    [0],
  )[0]
  assert.equal(plateau.plateaus.length, 8)
  near(plateau.lines[0].length, 8)
  const saddle = sections(
    patch.sampleField((u, v) => u * u - v * v),
    [0],
  )[0]
  assert.equal(saddle.lines.length, 4)
  assert.throws(() => patch.sampleField(() => NaN))
  assert.throws(() => cut(patch.mesh, () => Infinity))
  // The linear interpolant cannot see a ball contained in a single triangle.
  const triangle = triangleMesh({
    x: Float64Array.of(-2, -2, 0, 2, -2, 0, 0, 2, 0),
    faces: Uint32Array.of(0, 1, 2),
  })
  assert.equal(cut(triangle, insideBall(0.1)).mesh.triangles, 0)
})

test('rectangular grids keep u-fastest order across positions and fields', () => {
  const grid = triangulate(plane, { samples: [3, 2] })
  assert.deepEqual(
    [...grid.mesh.geometry().x],
    [-1, -1, 0, 0, -1, 0, 1, -1, 0, -1, 1, 0, 0, 1, 0, 1, 1, 0],
  )
  assert.deepEqual([...grid.sampleField((u, v) => u + 2 * v).coefficients()], [-3, -2, -1, 1, 2, 3])
  assert.throws(() => triangulate(plane, { samples: [3, 2], periodic: 'x' }), RangeError)
})
