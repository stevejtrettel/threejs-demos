import test from 'node:test'
import assert from 'node:assert/strict'
import * as old from '../../../demos/ddg/mesh.ts'
import { disk } from '../../../demos/harmonic-map/model.ts'
import { Topology } from '../../../demos/half-edge/topology.ts'
import { example } from '../../../demos/half-edge/examples.ts'
import { sphere, torus, hemisphere } from '../common/shapes.ts'
import { eulerCharacteristic, halfedges, triangles, validate } from '../common/halfedges.ts'

const build = faces => halfedges(Math.max(...faces) + 1, Uint32Array.from(faces))
const tetrahedron = [0, 1, 2, 1, 0, 3, 2, 1, 3, 0, 2, 3]

test('the shapes are the ones the demos use', () => {
  for (const level of [0, 1, 3]) assert.deepEqual(sphere(level), old.sphere(level))
  assert.deepEqual(torus(12), old.torus(12))
  assert.deepEqual(hemisphere(6).faces, disk('cap', 6).faces)
  const x = disk('cap', 6).x
  assert.ok(hemisphere(6).x.every((v, i) => Math.abs(v - x[i]) < 1e-15))
})

test('connectivity agrees with the half-edge study, with and without boundary', () => {
  for (const shape of [0, 1, 2, 3]) {
    const { x, faces } = example(shape)
    const H = halfedges(x.length / 3, faces)
    const reference = new Topology(x.length / 3, faces)
    assert.deepEqual(triangles(H), faces)
    assert.equal(eulerCharacteristic(H), reference.chi)
    assert.deepEqual(H.loops, reference.boundary)
    for (const [name, other] of Object.entries({ tail: 'tail', next: 'next', previous: 'prev', face: 'face', leaving: 'outgoing', first: 'first' })) {
      assert.deepEqual(H[name], reference[other], name)
    }
  }
})

test('connectivity that is not an oriented surface is refused', () => {
  assert.throws(() => build([0, 1, 1, 0, 1, 2]), /Invalid triangle/)
  assert.throws(() => build([0, 1, 2, 0, 1, 3]), /orientation/)
  assert.throws(() => build([0, 1, 2, 1, 0, 3, 1, 0, 4]), /More than two/)
  assert.throws(() => build([0, 1, 2, 2, 1, 0]), /same vertices/)
  assert.throws(() => build([0, 1, 2, 0, 3, 4]), /touches itself/)
  assert.throws(() => build([...tetrahedron, ...tetrahedron.map(i => i && i + 3)]), /single vertex/)
  assert.throws(() => halfedges(5, Uint32Array.from(tetrahedron)), /Unused/)
  const H = build(tetrahedron)
  H.next[0] = H.next[2]
  assert.throws(() => validate(H), /Broken/)
})
