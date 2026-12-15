import { relocate } from '../../demos/half-edge/changes.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Topology, twin, edge } from '../../demos/half-edge/topology.ts'
import { example, edit } from '../../demos/half-edge/examples.ts'
import { d0, d1, adjacency, distances, circulate, scatter } from '../../demos/half-edge/operators.ts'
import { assemble } from '../../demos/ddg/mesh.ts'
const build = (mesh) => new Topology(mesh.x.length / 3, mesh.faces)
const soup = (n, faces) => new Topology(n, Uint32Array.from(faces))
const tetra = [0, 1, 2, 1, 0, 3, 2, 1, 3, 0, 2, 3]

function audit(m) {
  m.validate()
  const copy = new Topology(m.V, m.indices())
  assert.equal(m.chi, copy.chi)
  assert.equal(m.boundary.length, copy.boundary.length)
  const degree = new Int32Array(m.V)
  for (let h = 0; h < m.H; h++) {
    degree[m.tail[h]]++
    assert.equal(m.find(m.tail[h], m.head(h)), h)
    assert.equal(twin(twin(h)), h)
    assert.equal(edge(twin(h)), edge(h))
    assert.equal(m.prev[m.next[h]], h)
    assert.equal(m.tail[m.rotate(h)], m.tail[h])
  }
  for (let i = 0; i < m.V; i++) {
    const neighbors = (t) => [...t.ring(i)].map((h) => t.head(h)).sort((a, b) => a - b)
    assert.deepEqual(neighbors(m), neighbors(copy))
    assert.equal(neighbors(m).length, degree[i])
  }
  const signal = Float64Array.from({ length: m.V }, (_, i) => Math.sin(i))
  assert.ok(d1(m, d0(m, signal)).every((a) => Math.abs(a) < 1e-14))
}
for (const [i, name] of ['cut torus', 'torus', 'sphere', 'cylinder'].entries()) {
  test(name + ' · round trip, complete fans, incidence and discrete Stokes', () => {
    const d = example(i),
      m = build(d)
    assert.deepEqual(m.indices(), d.faces)
    assert.equal(m.chi, i === 2 ? 2 : 0)
    assert.equal(m.boundary.length, i === 0 || i === 3 ? 2 : 0)
    const w = Float64Array.from({ length: m.E }, (_, j) => Math.cos(j))
    let total = d1(m, w).reduce((a, b) => a + b, 0)
    for (const start of m.boundary) {
      const loop = [...m.cycle(start)]
      assert.equal(loop.length, 8)
      for (const h of loop) total += (h & 1 ? -1 : 1) * w[edge(h)]
    }
    assert.ok(Math.abs(total) < 1e-12)
    audit(m)
  })
  test(name + ' · independent positions, lengths and invalidation', () => {
    const d = example(i),
      m = build(d),
      p = adjacency(m)
    const l = distances(m, d.x),
      A = p.metric(l),
      B = p.metric(l.map((x) => 2 * x))
    const v = A.mass.map((_, j) => Math.cos(j)),
      a = v.slice(),
      b = v.slice()
    A.apply(v, a)
    circulate(m, A.weights, v, b)
    assert.deepEqual(a, b)
    scatter(m, A.weights, v, b)
    assert.ok(a.every((x, j) => Math.abs(x - b[j]) < 1e-12))
    B.apply(v, b)
    assert.ok(b.every((x, j) => Math.abs(x - a[j]) < 1e-12))
    assert.ok(B.mass.every((x, j) => Math.abs(x - 4 * A.mass[j]) < 1e-12))
    if (!m.boundary.length) {
      assemble(d).stiffness(v, b)
      assert.ok(a.every((x, j) => Math.abs(x - b[j]) < 1e-12))
    }
    m.split(0)
    assert.throws(() => A.apply(v, a), /Stale/)
    assert.throws(() => p.metric(l), /Stale/)
  })
}
test('boundary split in either direction inserts one exterior halfedge and preserves the loop', () => {
  for (const reverse of [false, true]) {
    const d = example(0),
      m = build(d),
      start = m.boundary[0]
    const h = reverse ? twin(start) : start
    const N = m.V
    const { x } = edit(d, m, h, 'split')
    assert.equal([...m.cycle(start)].length, 9)
    assert.ok(m.onBoundary(N))
    audit(m)
    const k = m.find(N, m.tail[twin(start)])
    const back = m.collapse(k)
    assert.equal(back.mesh.V, N)
    assert.equal([...back.mesh.cycle(back.mesh.boundary[0])].length, 8)
    assert.equal(x.length, d.x.length + 3)
    audit(back.mesh)
  }
})
test('local edits preserve unaffected slots, contraction remaps dense fields', () => {
  const d = example(2),
    m = build(d),
    h = 0,
    a = m.tail[h],
    b = m.head(h)
  const old = m.indices(),
    F = m.F
  const { faces } = m.flip(h)
  for (let f = 0; f < F; f++) if (!faces.includes(f)) assert.equal(m.indices()[3 * f], old[3 * f])
  m.flip(h)
  assert.ok(m.find(a, b) >= 0)
  const { vertex } = m.split(h)
  const c = m.collapse(m.find(vertex, b))
  assert.equal(c.vertexMap[b], c.vertexMap[vertex])
  assert.equal(c.faceMap.filter((i) => i < 0).length, 2)
  assert.equal(c.mesh.F, F)
  audit(c.mesh)
})
test('invalid inputs, duplicate edges, pinches and illegal mutations fail safely', () => {
  assert.throws(() => soup(3, [0, 1, 3]))
  assert.throws(() => soup(3, [0, 1, 1]))
  assert.throws(() => soup(4, [0, 1, 2, 0, 1, 3]), /Repeated/)
  assert.throws(() => soup(5, [0, 1, 2, 1, 0, 3, 1, 0, 4]), /Non-manifold/)
  assert.throws(() => soup(3, [0, 1, 2, 2, 1, 0]), /Duplicate/)
  assert.throws(() => soup(5, [0, 1, 2, 0, 3, 4]), /Pinched/)
  assert.throws(() => soup(7, [...tetra, ...tetra.map((i) => (i ? i + 3 : 0))]), /Disconnected/)
  const m = soup(4, tetra)
  assert.throws(() => m.collapse(0), /common edge/)
  assert.throws(() => m.flip(0), /exists/)
  assert.equal(m.version, 0)
  const disk = soup(4, [0, 1, 2, 0, 2, 3])
  assert.throws(() => disk.flip(0), /boundary/)
  assert.throws(() => disk.collapse(disk.find(0, 2)), /boundary/)
  audit(disk)
})
test('deterministic mutation sequences on closed and open meshes survive independent rebuilds', () => {
  let seed = 717
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0)
  for (const i of [0, 2]) {
    let m = build(example(i))
    const chi = m.chi,
      loops = m.boundary.length
    for (let k = 0; k < 160; k++) {
      const h = rand() % m.H
      if (k % 3 === 0) m.split(h)
      else
        try {
          if (k % 3 === 1) m.flip(h)
          else m = m.collapse(h).mesh
        } catch (e) {
          assert.match(e.message, /boundary|Link|exists|Topology|Duplicate|Pinched/)
        }
      m.validate()
      assert.equal(m.chi, chi)
      assert.equal(m.boundary.length, loops)
      if (k % 12 === 0) audit(m)
    }
    audit(m)
  }
})

test('local contraction agrees with compact rebuild, including oriented corner and face labels', () => {
  let s = 7911
  const pick = () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0)
  for (const shape of [0, 1, 2, 3]) {
    const m = build(example(shape))
    let contractions = 0
    for (let i = 0; i < 200; i++) {
      const h = pick() % m.H
      if (i % 4 === 0) {
        m.split(h)
        continue
      }
      if (i % 4 === 1) {
        if (
          !m.exterior(h) &&
          !m.exterior(twin(h)) &&
          m.find(m.tail[m.prev[h]], m.tail[m.prev[twin(h)]]) < 0
        )
          m.flip(h)
        continue
      }
      const v = m.version
      let ref
      try {
        ref = m.collapse(h)
      } catch {
        const before = m.indices()
        assert.throws(() => m.contract(h))
        assert.deepEqual(m.indices(), before)
        assert.equal(m.version, v)
        continue
      }
      const orig = m.indices(),
        tags = Int32Array.from({ length: m.F }, (_, i) => i)
      const corners = Int32Array.from({ length: m.H }, (_, k) => m.face[k] * 10000 + m.tail[k])
      const vertices = Int32Array.from({ length: m.V }, (_, i) => i)
      const old = m.tail[h],
        keep = m.head(h)
      const c = m.contract(h)
      contractions++
      m.validate()
      assert.equal(m.version, v + 1)
      relocate(c, 'vertex', vertices)
      relocate(c, 'face', tags)
      relocate(c, 'corner', corners)
      assert.equal(vertices[c.survivor], keep)
      const expected = ref.mesh.indices()
      for (let f = 0; f < m.F; f++) {
        const source = tags[f],
          rf = ref.faceMap[source]
        assert.ok(rf >= 0)
        const tri = [...m.cycle(m.first[f])].map((k) => {
          const id = vertices[m.tail[k]]
          assert.equal(Math.floor(corners[k] / 10000), source)
          const original = corners[k] % 10000
          assert.equal(original === old ? keep : original, id)
          return ref.vertexMap[id]
        })
        const abc = Array.from(expected.subarray(3 * rf, 3 * rf + 3))
        const offset = abc.indexOf(tri[0])
        assert.ok(tri.every((a, j) => a === abc[(offset + j) % 3]))
      }
      assert.equal(orig.length - 3 * c.removedFaces.length, m.indices().length)
    }
    assert.ok(contractions > 20)
    audit(m)
  }
})
