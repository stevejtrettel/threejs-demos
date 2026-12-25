import test from 'node:test'
import assert from 'node:assert/strict'
import { closedSurface, kernels } from 'kit/math/discrete'
import { triangleMesh } from 'kit/mesh-fields'
import { Topology } from '../../../demos/half-edge/topology.ts'
import { example } from '../../../demos/half-edge/examples.ts'
import { unitSphere, evolve } from '../../../demos/sphere-heat/model.ts'
import { flip as oldFlip, patch } from '../../../demos/sphere-heat/edit.ts'
import { validate } from '../common/halfedges.ts'
import * as A from '../a/index.ts'
import * as B from '../b/index.ts'

function near(actual, expected, tolerance) {
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' vs ' + expected)
}
const largestGap = (a, b) => a.reduce((max, v, i) => Math.max(max, Math.abs(v - b[i])), 0)

test('a flip carries heat exactly as the sphere study does', () => {
  const S = unitSphere(2), face = patch(S)
  const u = evolve(S, 0.4, 16).field
  const reference = oldFlip(S, face)
  const { x, faces } = S.mesh()

  const mesh = triangleMesh({ x, faces }), H = A.connectivity(mesh)
  const field = mesh.field(u.coefficients())
  const edit = A.flip(H, H.first[face])
  const kept = edit.interpolate(field), conserved = edit.conserve(field)
  assert.deepEqual(edit.after.geometry().faces, reference.after.mesh().faces)
  assert.deepEqual(kept.coefficients(), u.coefficients())
  const expected = reference.transfer(u, 'conserve').coefficients()
  assert.ok(largestGap(conserved.coefficients(), expected) < 1e-15)

  // Published drifts: 1.13e-4 by interpolation, 1.39e-17 by conservation.
  const before = A.meshMetric(mesh), after = A.meshMetric(edit.after)
  near(Math.abs(after.integral(kept) - before.integral(field)), 1.13e-4, 1e-6)
  near(after.integral(conserved), before.integral(field), 1e-15)
  assert.throws(() => edit.conserve(kept), /before this edit/)

  const E = B.halfedges(S.vertices, faces), values = u.coefficients()
  const change = B.flip(E, E.first[face])
  B.conserve(change, x, values)
  assert.deepEqual(B.triangles(E), reference.after.mesh().faces)
  assert.ok(largestGap(values, expected) < 1e-15)
  const T = closedSurface({ x, faces: B.triangles(E) })
  near(T.integral(T.field(values)), S.integral(u), 1e-15)
  B.flip(E, 40)
  assert.throws(() => B.conserve(change, x, values), /before the next edit/)
})

test('a point survives a flip unless its triangle was replaced', () => {
  const mesh = triangleMesh(example(2)), H = A.connectivity(mesh)
  const edit = A.flip(H, H.first[5])
  const u = A.sample(mesh, (x, y, z) => x + y * z)
  assert.equal(edit.carry(mesh.point(5, [0.2, 0.3, 0.5])), undefined)
  const p = mesh.point(40, [0.2, 0.3, 0.5])
  assert.equal(edit.interpolate(u).evaluate(edit.carry(p)), u.evaluate(p))
})

test('splitting an edge leaves every integral alone', () => {
  for (const shape of [0, 2]) {
    const { x, faces } = example(shape)
    const mesh = triangleMesh({ x, faces }), H = A.connectivity(mesh)
    const u = A.sample(mesh, (x, y, z) => 1 + x + y * z)
    const E = B.halfedges(mesh.vertices, faces)
    const h = shape === 0 ? H.loops[0] : 0
    const edit = A.split(H, h), change = B.split(E, h)
    const v = edit.interpolate(u)
    near(A.meshMetric(edit.after).integral(v), A.meshMetric(mesh).integral(u), 1e-12)
    assert.deepEqual(B.appendMidpoint(change, x, 3), edit.after.geometry().x)
    assert.deepEqual(B.appendMidpoint(change, u.coefficients()), v.coefficients())
    assert.deepEqual(B.triangles(E), edit.after.geometry().faces)
  }
})

/** A triangle as a cycle, starting from its smallest vertex. */
function oriented(faces) {
  return Array.from({ length: faces.length / 3 }, (_, f) => {
    const t = [...faces.subarray(3 * f, 3 * f + 3)]
    const k = t.indexOf(Math.min(...t))
    return [t[k], t[(k + 1) % 3], t[(k + 2) % 3]]
  })
}

test('a long run of edits in place agrees with the half-edge study', () => {
  for (const shape of [0, 1, 2, 3]) {
    const { x, faces } = example(shape), n = x.length / 3
    const H = B.halfedges(n, faces), reference = new Topology(n, faces)
    let state = 717, refused = 0
    for (let k = 0; k < 300; k++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      const h = state % (2 * H.edges)
      const name = k % 4 ? 'flip' : 'split'
      let expected
      try { expected = reference[name](h) } catch { expected = undefined }
      if (expected) B[name](H, h)
      else {
        const before = B.triangles(H)
        assert.throws(() => B[name](H, h), RangeError)
        assert.deepEqual(B.triangles(H), before)
        refused++
      }
      if (k % 25 === 0) validate(H)
    }
    validate(H)
    assert.ok(refused > 0)
    assert.deepEqual(oriented(B.triangles(H)), oriented(reference.indices()))
    assert.equal(H.loops.length, reference.boundary.length)
    assert.ok(B.halfedges(H.vertices, B.triangles(H)).edges === H.edges)
  }
})

test('edits that would break the surface are refused', () => {
  const tetrahedron = Uint32Array.from([0, 1, 2, 1, 0, 3, 2, 1, 3, 0, 2, 3])
  const square = Uint32Array.from([0, 1, 2, 0, 2, 3])
  assert.throws(() => B.flip(B.halfedges(4, tetrahedron), 0), /already an edge/)
  const H = B.halfedges(4, square)
  assert.throws(() => B.flip(H, B.find(H, 0, 1)), /boundary/)
  assert.throws(() => B.flip(H, 99), /Invalid halfedge/)
  B.flip(H, B.find(H, 0, 2))
  assert.ok(B.find(H, 1, 3) !== undefined && B.find(H, 0, 2) === undefined)
})

test('many flips in place, then one new mesh, conserve the integral', () => {
  const mesh = triangleMesh(example(1)), u = A.sample(mesh, (x, y, z) => 1 + x + y * z)
  const { x, faces } = mesh.geometry(), values = u.coefficients()
  const H = B.halfedges(mesh.vertices, faces)
  for (let h = 0; h < 2 * H.edges; h += 22) B.conserve(B.flip(H, h), x, values)
  const after = triangleMesh({ x, faces: B.triangles(H) })
  const v = after.field(values)
  assert.ok(largestGap(values, u.coefficients()) > 1e-3)
  near(A.meshMetric(after).integral(v), A.meshMetric(mesh).integral(u), 1e-13)
})
