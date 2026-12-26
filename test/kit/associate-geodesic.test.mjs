import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three-study/webgpu'
import { D, initial, method, study } from '../../demos/associate-geodesic/model.ts'
import { drawing } from '../../demos/associate-geodesic/drawing.ts'

const near = (x, y, tol = 1e-10) => assert.ok(Math.abs(x - y) < tol, x + ' vs ' + y)
const position = mesh => mesh.geometry.getAttribute('position')
const vec = ({ x, y, z }) => new Vector3(x, y, z)

test('bend, relaunch and combined edits publish one complete shared answer', () => {
  const launches = []
  const run = study(initial, {
    solve(problem) {
      launches.push(problem.initial.slice())
      return method.solve(problem)
    },
  })
  const first = run.current
  const saved = first.probe(0.89),
    lifted = vec(first.lifted.evaluate(0.89))
  const bent = run.update({ angle: Math.PI / 2 })
  assert.equal(bent.shot, first.shot)
  assert.ok(vec(bent.lifted.evaluate(0.89)).distanceTo(lifted) > 0.5)
  const changed = run.update({ dv: -0.24 })
  assert.equal(changed.X, bent.X)
  assert.notEqual(changed.shot, bent.shot)
  const both = run.update({ angle: 0, dv: 0.31 })
  assert.equal(launches.length, 3)
  assert.equal(launches[2][3], 0.31)
  assert.equal(run.update({ ...both.inputs }), both)
  const { u, v, position: p } = both.probe(0.88)
  near(p.z, v)
  near(p.x, Math.cosh(v) * Math.cos(u))
  assert.deepEqual(vec(p), vec(both.lifted.evaluate(0.88)))
  assert.deepEqual(first.probe(0.89), saved)
  assert.deepEqual(vec(first.lifted.evaluate(0.89)), lifted)
  assert.throws(() => run.update({ dv: 0.321 }), RangeError)
  assert.equal(run.current, both)
  assert.equal(run.solves, 3)
})

test('a failed integration leaves the published answer intact', () => {
  let fail = false
  const run = study(initial, {
    solve(problem) {
      return fail ? { kind: 'failed', reason: 'step limit' } : method.solve(problem)
    },
  })
  const saved = run.current
  fail = true
  assert.throws(() => run.update({ angle: 0, dv: -0.3 }), /step limit/)
  assert.equal(run.current, saved)
  assert.equal(run.update({ angle: 0 }).shot, saved.shot)
  assert.equal(run.solves, 2)
})

test('the full cut stays open, the waist is exact, and stretching defeats bend reuse', () => {
  const run = study()
  for (const angle of [0, 0.53, Math.PI / 2]) {
    const answer = run.update({ dv: 0, angle })
    for (const t of [0, 0.25, 0.5, 0.87, 1]) {
      const { u, v, position: p } = answer.probe(t)
      near(u, -1.5 + 3 * t)
      near(v, 0)
      near(p.z, Math.sin(angle) * u)
      near(Math.hypot(p.x, p.y), Math.cos(angle))
    }
    near(
      answer.X.evaluate(Math.PI, 0).z - answer.X.evaluate(-Math.PI, 0).z,
      2 * Math.PI * Math.sin(angle),
    )
  }
  const first = run.update(initial)
  const stretched = run.update({ stretch: 1.4 })
  const both = run.update({ angle: Math.PI / 2, dv: 0.32 })
  assert.equal(run.solves, 5)
  assert.ok(Math.abs(first.probe(1).v - stretched.probe(1).v) > 0.1)
  assert.ok(Math.abs(stretched.probe(1).v - both.probe(1).v) > 0.1)
  const bent = run.update({ angle: 0 })
  assert.ok(Math.abs(bent.probe(1).v - both.probe(1).v) > 0.1)
  assert.equal(run.solves, 6)
})

test('analytic metric and oriented normal agree with centered immersion differences', () => {
  const run = study(),
    h = 1e-5
  for (const stretch of [1, 1.4])
    for (const angle of [0, 0.71, Math.PI / 2]) {
      const { X, shot, probe } = run.update({ angle, stretch })
      const f = (u, v) => vec(X.evaluate(u, v))
      for (const t of [0, 0.3, 0.8, 1]) {
        const { u, v, normal } = probe(t)
        const U = f(u + h, v)
          .sub(f(u - h, v))
          .multiplyScalar(0.5 / h)
        const V = f(u, v + h)
          .sub(f(u, v - h))
          .multiplyScalar(0.5 / h)
        const [E, F, G] = shot.metric.first(v)
        near(E, U.lengthSq(), 2e-9)
        near(F, U.dot(V), 2e-9)
        near(G, V.lengthSq(), 2e-9)
        near(
          0,
          U.cross(V)
            .normalize()
            .distanceTo(new Vector3(...normal)),
          2e-9,
        )
      }
    }
})

test('launch extremes stay inside the cut and conserve affine speed and cyclic momentum', () => {
  const run = study()
  for (const stretch of [1, 1.15, 1.4])
    for (const dv of [-0.32, 0.26, 0.32])
      for (let j = 0; j <= 12; j++) {
        const angle = (j * Math.PI) / 24
        const { shot } = run.update({ stretch, dv, angle })
        const [E0, F0, G0] = shot.metric.first(0)
        for (let i = 0; i <= 50; i++) {
          const {
            point: [u, v],
            velocity: [a, b],
          } = shot.curve.at(i / 50)
          assert.ok(D.contains(u, v) && Math.abs(u) < 2.74 && Math.abs(v) < 1.1)
          const [E, F, G] = shot.metric.first(v)
          near(E * a + F * b, 3 * E0 + F0 * dv, 1e-10)
          near(E * a * a + 2 * F * a * b + G * b * b, 9 * E0 + 6 * F0 * dv + G0 * dv * dv, 2e-10)
        }
      }
})

test('only resolution replaces the sheet, only new lifts rewrite the tube', () => {
  const run = study(),
    art = drawing(run.current, 48)
  const sheet = position(art.patch),
    tube = position(art.path)
  const versions = () => [sheet.version, tube.version]
  const original = versions()
  const data = [sheet.array.slice(), tube.array.slice()]
  art.recolor('indigo')
  art.mark(run.current.probe(0.421))
  art.show(run.current, 48)
  assert.deepEqual(versions(), original)
  assert.deepEqual([sheet.array, tube.array], data)
  assert.deepEqual(art.counts, { sheetPoints: 2450, blends: 1, tubePasses: 1, replacements: 0 })
  art.show(run.update({ dv: -0.3 }), 48)
  assert.deepEqual(versions(), [original[0], original[1] + 1])
  art.show(run.update({ angle: 0.34 }), 48)
  art.show(run.update({ angle: 0.6, dv: 0.24 }), 48)
  assert.deepEqual(versions(), [original[0] + 2, original[1] + 3])
  art.show(run.update({ stretch: 1.4 }), 48)
  assert.deepEqual(versions(), [original[0] + 2, original[1] + 4])
  assert.equal(position(art.patch), sheet)
  assert.equal(position(art.path), tube)
  assert.equal(art.counts.sheetPoints, 2450)
  art.patch.plan.forEach((u, v, k) => {
    const p = new Vector3().fromBufferAttribute(sheet, k).multiply(art.patch.scale)
    near(0, p.distanceTo(vec(run.current.X.evaluate(u, v))), 1e-6)
  })
  const solves = run.solves
  let disposed = 0
  art.patch.geometry.addEventListener('dispose', () => disposed++)
  art.show(run.current, 160)
  assert.equal(disposed, 1)
  assert.notEqual(position(art.patch), sheet)
  assert.equal(position(art.path), tube)
  assert.deepEqual(art.counts, { sheetPoints: 28532, blends: 4, tubePasses: 5, replacements: 1 })
  assert.equal(run.solves, solves)
  art.dispose()
})
