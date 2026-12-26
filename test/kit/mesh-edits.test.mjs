import test from 'node:test'
import assert from 'node:assert/strict'
import { connectivity, flip, meshEdits, meshMetric, sample, split } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { example } from '../../demos/half-edge/examples.ts'
import { Topology } from '../../demos/half-edge/topology.ts'

const f = (x, y, z) => 1 + x + y * z
const largestGap = (a, b) => a.reduce((max, v, i) => Math.max(max, Math.abs(v - b[i])), 0)

function near(actual, expected, tolerance) {
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' vs ' + expected)
}
/** A small generator, so that every run makes the same edits. */
function random(seed) {
  let state = seed
  return n => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) % n
}
/** Sum over triangles, since random edits can leave some with no area. */
function integral(u) {
  const { x, faces } = u.mesh.geometry()
  let sum = 0
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => faces[i + k])
    const [p, q] = [b, c].map(i => [0, 1, 2].map(k => x[3 * i + k] - x[3 * a + k]))
    const area =
      Math.hypot(...[0, 1, 2].map(k => p[k] * q[(k + 1) % 3] - p[(k + 1) % 3] * q[k])) / 2
    sum += (area * (u.at(a) + u.at(b) + u.at(c))) / 3
  }
  return sum
}
/** Each triangle as a cycle, starting from its smallest vertex. */
function cycles(faces) {
  return Array.from({ length: faces.length / 3 }, (_, i) => {
    const t = [...faces.subarray(3 * i, 3 * i + 3)]
    const k = t.indexOf(Math.min(...t))
    return [t[k], t[(k + 1) % 3], t[(k + 2) % 3]]
  })
}

test('a flip conserves the integral with the smallest change at its corners', () => {
  const g = meshMetric(triangleMesh(example(1))),
    C = connectivity(g.mesh)
  const u = sample(g.mesh, f)
  const { after, added, removed, interpolate, conserve } = flip(C, 40)
  const h = meshMetric(after)
  const kept = interpolate(u),
    conserved = conserve(u)
  assert.ok(Math.abs(h.integral(kept) - g.integral(u)) > 1e-4)
  near(h.integral(conserved), g.integral(u), 1e-13)

  // The least change is the one orthogonal to every change at those corners
  // that has integral zero.
  const change = after.field(conserved.coefficients().map((v, i) => v - kept.at(i)))
  const corners = [...removed, ...added]
  for (let k = 1; k < 4; k++) {
    const hat = i =>
      after.field(Float64Array.from({ length: after.vertices }, (_, j) => Number(i === j)))
    const [a, b] = [hat(corners[0]), hat(corners[k])]
    near(h.inner(change, a) / h.integral(a), h.inner(change, b) / h.integral(b), 1e-15)
  }
  assert.equal(change.coefficients().filter(v => v !== 0).length, 4)
  assert.throws(() => conserve(kept), /predecessor/)
  assert.throws(() => interpolate(kept), /predecessor/)
})

test('a flip leaves its mesh alone, and flipping again undoes it', () => {
  const mesh = triangleMesh(example(2)),
    C = connectivity(mesh)
  const { faces } = mesh.geometry()
  const once = flip(C, C.side(5, 0))
  assert.deepEqual(mesh.geometry().faces, faces)
  assert.equal(C.find(...once.added), undefined)
  const D = connectivity(once.after)
  const twice = flip(D, D.find(...once.added))
  assert.deepEqual(cycles(twice.after.geometry().faces).sort(), cycles(faces).sort())

  const u = sample(mesh, f)
  assert.ok(once.faces.includes(5))
  assert.equal(once.carry(mesh.point(5, [0.2, 0.3, 0.5])), undefined)
  const other = Array.from({ length: mesh.triangles }, (_, i) => i).find(
    i => !once.faces.includes(i),
  )
  const p = mesh.point(other, [0.2, 0.3, 0.5])
  assert.equal(once.interpolate(u).evaluate(once.carry(p)), u.evaluate(p))
  assert.throws(() => once.carry(once.after.point(other, [1, 0, 0])), /predecessor/)
})

test('a split leaves every integral alone, inside and on the boundary', () => {
  for (const shape of [0, 2]) {
    const g = meshMetric(triangleMesh(example(shape))),
      C = connectivity(g.mesh)
    const u = sample(g.mesh, f)
    const rim = Array.from({ length: 2 * C.edges }, (_, h) => h).find(h => C.face(h) === undefined)
    for (const h of rim === undefined ? [0, 1] : [rim, C.twin(rim)]) {
      const { after, vertex, interpolate } = split(C, h)
      const D = connectivity(after),
        k = meshMetric(after)
      assert.equal(D.euler, C.euler)
      assert.equal(after.triangles - g.mesh.triangles, rim === undefined ? 2 : 1)
      assert.ok(D.find(C.tail(h), vertex) !== undefined && D.find(vertex, C.head(h)) !== undefined)
      near(k.area, g.area, 1e-12)
      near(k.integral(interpolate(u)), g.integral(u), 1e-12)
      near(k.dirichlet(interpolate(u), interpolate(u)), g.dirichlet(u, u), 1e-11)
    }
  }
})

test('a long run of edits agrees with the half-edge study', () => {
  for (const shape of [0, 1, 2, 3]) {
    const mesh = triangleMesh(example(shape))
    const work = meshEdits(connectivity(mesh)),
      reference = new Topology(mesh.vertices, mesh.geometry().faces)
    const pick = random(717)
    let refused = 0
    for (let k = 0; k < 300; k++) {
      const h = pick(2 * work.connectivity.edges)
      const name = k % 4 ? 'flip' : 'split'
      let allowed = true
      try {
        reference[name](h)
      } catch {
        allowed = false
      }
      if (name === 'flip') assert.equal(work.connectivity.flippable(h), allowed)
      if (allowed) {
        work[name](h)
        continue
      }
      refused++
      const before = work.finish().mesh.geometry()
      assert.throws(() => work[name](h), RangeError)
      assert.deepEqual(work.finish().mesh.geometry(), before)
    }
    assert.ok(refused > 0)
    const { mesh: after } = work.finish()
    assert.deepEqual(cycles(after.geometry().faces), cycles(reference.indices()))
    // Pairing the triangles afresh gives the surface that was walked.
    const C = connectivity(after)
    assert.equal(C.edges, work.connectivity.edges)
    assert.equal(C.loops().length, reference.boundary.length)
    for (let h = 0; h < 2 * C.edges; h++) {
      const same = work.connectivity.find(C.tail(h), C.head(h))
      assert.equal(work.connectivity.opposite(same), C.opposite(h))
    }
  }
})

/** Every boundary loop, starting from its smallest vertex. */
function rims(C) {
  return C.loops()
    .map(loop => {
      const k = loop.indexOf(Math.min(...loop))
      return [...loop.slice(k), ...loop.slice(0, k)]
    })
    .sort((a, b) => a[0] - b[0])
}

test('contractions agree with the half-edge study, number by number', () => {
  for (const shape of [0, 1, 2, 3]) {
    const mesh = triangleMesh(example(shape))
    // A field equal to a coordinate must stay equal to it, through every renumbering.
    const work = meshEdits(connectivity(mesh), {
      interpolate: { height: sample(mesh, (x, y, z) => z) },
    })
    const reference = new Topology(mesh.vertices, mesh.geometry().faces)
    const { connectivity: C } = work,
      pick = random(7911)
    let contracted = 0,
      refused = 0
    for (let k = 0; k < 300; k++) {
      const h = pick(2 * C.edges)
      if (k % 4 === 0) {
        reference.split(h)
        work.split(h)
        continue
      }
      if (k % 4 === 1) {
        if (!C.flippable(h)) continue
        reference.flip(h)
        work.flip(h)
        continue
      }
      let change
      try {
        change = reference.contract(h)
      } catch {}
      assert.equal(C.contractible(h), change !== undefined)
      if (!change) {
        const before = work.finish()
        assert.throws(() => work.contract(h), /Cannot contract/)
        assert.deepEqual(work.finish().mesh.geometry(), before.mesh.geometry())
        refused++
        continue
      }
      assert.deepEqual(work.contract(h), {
        vertex: change.survivor,
        moved: change.vertex ?? undefined,
      })
      contracted++
      for (let e = 0; e < 2 * C.edges; e++) {
        assert.equal(C.tail(e), reference.tail[e])
        assert.equal(C.next(e), reference.next[e])
        assert.equal(C.face(e), reference.face[e] < 0 ? undefined : reference.face[e])
      }
    }
    assert.ok(contracted > 20 && refused > 0, contracted + ', ' + refused)
    const { mesh: after, fields } = work.finish()
    assert.deepEqual(after.geometry().faces, reference.indices())
    assert.equal(connectivity(after).loops().length, reference.boundary.length)
    assert.deepEqual(rims(C), rims(connectivity(after)))
    const now = after.geometry().x
    assert.ok(fields.height.coefficients().every((z, v) => z === now[3 * v + 2]))
  }
})

test('edges that hold the surface together cannot be contracted', () => {
  const x = Float64Array.from({ length: 12 }, (_, i) => Math.cos(i * i))
  const refuse = (faces, a, b, reason) => {
    const C = connectivity(
      triangleMesh({ x: x.slice(0, 3 * (Math.max(...faces) + 1)), faces: Uint32Array.from(faces) }),
    )
    const work = meshEdits(C),
      h = C.find(a, b)
    assert.equal(C.contractible(h), false)
    assert.throws(() => work.contract(h), reason)
  }
  refuse([0, 1, 2, 1, 0, 3, 2, 1, 3, 0, 2, 3], 0, 1, /tetrahedron/)
  refuse([0, 1, 2], 0, 1, /three edges/)
  // Two triangles glued along an edge that joins two places on the rim.
  refuse([0, 1, 2, 0, 2, 3], 0, 2, /two parts of the boundary/)
  // A triangle with a vertex inside. The middle cannot swallow the rim.
  refuse([0, 1, 3, 1, 2, 3, 2, 0, 3], 0, 3, /pull the boundary inside/)
})

test('contracting and moving carry the integral, and moving puts a vertex exactly there', () => {
  for (const shape of [0, 1]) {
    const start = triangleMesh(example(shape)),
      heat = sample(start, f)
    const work = meshEdits(connectivity(start), { conserve: { heat }, interpolate: { kept: heat } })
    const { connectivity: C } = work,
      pick = random(23)
    let contracted = 0
    for (let k = 0; k < 40; k++) {
      const h = pick(2 * C.edges),
        v = pick(C.vertices)
      const place = work.position(v).map((p, i) => p + 0.02 * Math.sin(k + i))
      work.move(v, place)
      assert.deepEqual(work.position(v), place)
      if (C.contractible(h)) {
        const head = work.position(C.head(h))
        const { vertex } = work.contract(h)
        assert.deepEqual(work.position(vertex), head)
        contracted++
      }
      if (k % 10 === 9) near(integral(work.finish().fields.heat), integral(heat), 1e-11)
    }
    assert.ok(contracted > 10)
    const { fields } = work.finish()
    assert.ok(Math.abs(integral(fields.kept) - integral(heat)) > 1e-3)
    assert.throws(() => work.move(0, [0, NaN, 0]), /position/)
    assert.throws(() => work.move(C.vertices, [0, 0, 0]), /vertex/)
    assert.throws(() => work.contract(-1), /halfedge/)
  }
})

test('many edits carry each field its own way and give the single edits in a row', () => {
  const start = triangleMesh(example(1))
  const heat = sample(start, f),
    height = sample(start, (x, y, z) => z)
  const work = meshEdits(connectivity(start), { conserve: { heat }, interpolate: { height } })
  let mesh = start,
    u = heat,
    z = height
  const pick = random(5)
  for (let k = 0; k < 60; k++) {
    const h = pick(2 * work.connectivity.edges)
    const ends = [work.connectivity.tail(h), work.connectivity.head(h)]
    const C = connectivity(mesh),
      same = C.find(...ends)
    if (k % 3 && !work.connectivity.flippable(h)) continue
    const edit = k % 3 ? flip(C, same) : split(C, same)
    if (k % 3) work.flip(h)
    else assert.equal(work.split(h), edit.vertex)
    mesh = edit.after
    u = (edit.conserve ?? edit.interpolate)(u)
    z = edit.interpolate(z)
  }
  const { mesh: after, fields } = work.finish()
  assert.deepEqual(after.geometry().x, mesh.geometry().x)
  assert.deepEqual(cycles(after.geometry().faces).sort(), cycles(mesh.geometry().faces).sort())
  assert.ok(largestGap(fields.heat.coefficients(), u.coefficients()) < 1e-14)
  assert.deepEqual(fields.height.coefficients(), z.coefficients())
  assert.ok(Math.abs(integral(fields.height) - integral(height)) > 1e-3)
  near(integral(fields.heat), integral(heat), 1e-12)
  near(integral(heat), meshMetric(start).integral(heat), 1e-12)
  assert.equal(fields.heat.mesh, after)
  // The start is untouched, and later edits do not reach a finished mesh.
  assert.deepEqual(heat.coefficients(), sample(start, f).coefficients())
  const saved = after.geometry()
  work.split(0)
  assert.deepEqual(after.geometry(), saved)
  assert.deepEqual(work.position(after.vertices).length, 3)
})

test('walking around a vertex ends even when its edges change', () => {
  const start = connectivity(triangleMesh(example(1)))
  const around = [...start.fan(0)]
  for (const name of ['flip', 'split']) {
    const work = meshEdits(start)
    const seen = []
    for (const h of work.connectivity.fan(0)) {
      seen.push(h)
      if (seen.length > around.length) break
      if (name === 'split' || work.connectivity.flippable(h)) work[name](h)
    }
    assert.deepEqual(seen, around)
  }
})

test('a flip that leaves no area to hold the integral is refused and changes nothing', () => {
  // Two copies of one triangle, joined along an edge like a closed book. Its
  // new diagonal joins two vertices at the same place.
  const x = Float64Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0)
  const book = triangleMesh({ x, faces: Uint32Array.of(0, 1, 2, 1, 0, 3) }),
    C = connectivity(book)
  const heat = sample(book, x => 1 + x),
    h = C.find(0, 1)
  const work = meshEdits(C, { conserve: { heat } })
  assert.throws(() => work.flip(h), /no area/)
  const { mesh, fields } = work.finish()
  assert.deepEqual(mesh.geometry(), book.geometry())
  assert.deepEqual(fields.heat.coefficients(), heat.coefficients())
  const edit = flip(C, h)
  assert.throws(() => edit.conserve(heat), /no area/)
  assert.deepEqual(edit.interpolate(heat).coefficients(), heat.coefficients())

  // Rounding may leave a trace of area. That cannot hold the integral either.
  const nearly = triangleMesh({
    x: x.with(9, 1e-16).with(10, 1 + 1e-15),
    faces: Uint32Array.of(0, 1, 2, 1, 0, 3),
  })
  const almost = meshEdits(connectivity(nearly), { conserve: { heat: sample(nearly, x => 1 + x) } })
  assert.throws(() => almost.flip(h), /no area/)

  // With no area before or after, there is no integral to lose.
  const line = triangleMesh({
    x: x.map((v, i) => (i % 3 ? 0 : i)),
    faces: Uint32Array.of(0, 1, 2, 1, 0, 3),
  })
  const still = meshEdits(connectivity(line), { conserve: { heat: sample(line, x => x) } })
  still.flip(h)
  assert.deepEqual(still.finish().fields.heat.coefficients(), sample(line, x => x).coefficients())
})

test('edits that would break the surface, and fields from elsewhere, are refused', () => {
  const x = Float64Array.from({ length: 12 }, (_, i) => Math.cos(i * i))
  const closed = connectivity(
    triangleMesh({ x, faces: Uint32Array.of(0, 1, 2, 1, 0, 3, 2, 1, 3, 0, 2, 3) }),
  )
  assert.equal(closed.flippable(0), false)
  assert.throws(() => flip(closed, 0), /already an edge/)
  const square = triangleMesh({ x, faces: Uint32Array.of(0, 1, 2, 0, 2, 3) }),
    C = connectivity(square)
  assert.throws(() => flip(C, C.find(0, 1)), /boundary/)
  assert.throws(() => flip(C, 99), /halfedge/)
  assert.throws(() => split(C, -1), /halfedge/)
  const u = sample(square, x => x),
    other = sample(closed.mesh, x => x)
  assert.throws(() => meshEdits(C, { conserve: { other } }), /this mesh/)
  assert.throws(() => meshEdits(C, { conserve: { u }, interpolate: { u } }), /one way/)
  const work = meshEdits(C, { conserve: { u } })
  assert.throws(() => work.position(4), /vertex/)
  // Walking a changing surface is not a place to start other edits.
  assert.throws(() => flip(work.connectivity, 0))
})
