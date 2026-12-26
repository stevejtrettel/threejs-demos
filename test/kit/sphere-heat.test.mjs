import test from 'node:test'
import assert from 'node:assert/strict'
import { backwardEulerHeat, meshMetric, sample } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { prepare, solve, requireComplete } from 'kit/math/problems'
import { assemble, sphere } from '../../demos/ddg/mesh.ts'
import { diffuse, harmonics } from '../../demos/ddg/fields.ts'
import { unitSphere, evolve, error } from '../../demos/sphere-heat/model.ts'
import { patch, flip } from '../../demos/sphere-heat/edit.ts'

function near(x, y, tol = 1e-11) {
  assert.ok(Math.abs(x - y) < tol, x + ' vs ' + y)
}
const data = (x, y, z) => 1 + x + 0.4 * y * z

test('a metric owns its mesh and pairs only fields on it', () => {
  const mesh = sphere(1),
    S = meshMetric(triangleMesh(mesh))
  mesh.x.fill(NaN)
  mesh.faces.fill(0)
  S.mesh.geometry().x.fill(0)
  const u = sample(S.mesh, data),
    v = sample(S.mesh, (x, y, z) => x * z + y * y)
  const coefficients = u.coefficients(),
    copy = S.mesh.field(coefficients)
  coefficients.fill(0)
  assert.deepEqual(copy.coefficients(), u.coefficients())
  const one = sample(S.mesh, () => 1)
  near(S.integral(one), S.area)
  near(S.inner(u, one), S.integral(u))
  near(S.dirichlet(u, one), 0)
  near(S.dirichlet(u, v), S.dirichlet(v, u))
  assert.ok(S.dirichlet(u, u) > 0)
  assert.throws(() => S.inner(u, sample(unitSphere(1).mesh, data)), /field/)
  assert.throws(() => S.mesh.field(new Float64Array(1)), /field values/)
  assert.throws(() => sample(S.mesh, () => Infinity), /field values/)
})

test('heat preserves constants, total heat and retained answers across repeated solves', () => {
  const S = unitSphere(2),
    B = prepare(S, backwardEulerHeat({ dt: 0.025 }))
  const initial = sample(S.mesh, data),
    one = sample(S.mesh, () => 1)
  const run = solve({ initial, steps: 16 }, B),
    u = requireComplete(run)
  const saved = u.coefficients()
  const constant = requireComplete(solve({ initial: one, steps: 16 }, B))
  near(error(S, constant, one), 0)
  near(S.integral(u), S.integral(initial))
  assert.ok(S.inner(u, u) < S.inner(initial, initial))
  assert.deepEqual(saved, u.coefficients())
  assert.ok(run.report.maxResidual <= 1e-12)
  assert.equal(run.report.completed, 16)
  assert.equal(B.workspaceBytes, 7 * 8 * S.mesh.vertices)
  const old = assemble(S.mesh.geometry())
  const reference = diffuse(
    old,
    old.mass.map((m, i) => m * initial.at(i)),
    0.4,
    16,
  )
  near(error(S, u, S.mesh.field(reference.u)), 0)
  assert.throws(() => solve({ initial: sample(unitSphere(2).mesh, data), steps: 2 }, B), /field/)
  assert.throws(() => solve({ initial, steps: 0 }, B), /step/)
  const limited = prepare(S, backwardEulerHeat({ dt: 0.025, maxIterations: 1 }))
  const failed = solve({ initial, steps: 1 }, limited)
  assert.equal(failed.kind, 'failed')
  assert.equal(failed.reason, 'limit')
  assert.throws(() => requireComplete(failed), /Incomplete/)
  const tiny = sample(S.mesh, () => Number.MIN_VALUE)
  assert.equal(solve({ initial: tiny, steps: 1 }, B).kind, 'failed')
})

test('spatial convergence at fixed time step and independent temporal refinement', () => {
  // The regular icosahedron is exceptional: Kx=2Mx already holds.
  near(evolve(unitSphere(0), 0.4, 16).spaceError, 0)
  let last = Infinity
  for (const level of [1, 2, 3, 4]) {
    const { spaceError, timeError, report } = evolve(unitSphere(level), 0.4, 16)
    assert.ok(spaceError < 0.27 * last && spaceError > 1e-6)
    assert.ok(report.maxResidual <= 1e-12)
    near(timeError, ((1 + 0.8 / 16) ** -16 - Math.exp(-0.8)) / Math.sqrt(3))
    last = spaceError
  }
  assert.ok(last < 2.1e-5)
  const S = unitSphere(2)
  let previous = evolve(S, 0.4, 4),
    change = Infinity
  for (const steps of [8, 16, 32, 64, 128]) {
    const next = evolve(S, 0.4, steps)
    const delta = error(S, previous.field, next.field)
    assert.ok(delta < 0.55 * change && next.totalError < previous.totalError)
    change = delta
    previous = next
  }
  assert.ok(previous.totalError < 0.00076)
})

test('a flip changes the measure, invalidates picks and rejects a missing edit', () => {
  const S = unitSphere(2),
    first = flip(S, patch(S)),
    A = first.after
  const second = flip(A, first.faces[0])
  const u = evolve(S, 0.4, 16).field
  const v = first.transfer(u, 'interpolate'),
    w = first.transfer(u, 'conserve')
  assert.equal(S.mesh.vertices, A.mesh.vertices)
  assert.notDeepEqual(S.mesh.geometry().faces, A.mesh.geometry().faces)
  assert.deepEqual(u.coefficients(), v.coefficients())
  assert.ok(Math.abs(A.integral(v) - S.integral(u)) > 1e-4)
  near(A.integral(w), S.integral(u))
  assert.ok(error(A, w, v) > 1e-5)
  assert.ok(first.oldQuality > first.newQuality)
  assert.throws(() => second.transfer(u, 'conserve'), /predecessor/)
  const chained = second.transfer(w, 'conserve')
  near(second.after.integral(chained), S.integral(u))
  const B = prepare(S, backwardEulerHeat({ dt: 0.1 }))
  assert.throws(() => solve({ initial: v, steps: 1 }, B), /field/)
  const next = requireComplete(
    solve({ initial: w, steps: 2 }, prepare(A, backwardEulerHeat({ dt: 0.1 }))),
  )
  near(A.integral(next), S.integral(u))
  const p = S.mesh.point(0, [0.2, 0.3, 0.5])
  assert.equal(first.transport({ ...p, face: first.faces[0] }), undefined)
  assert.throws(() => v.evaluate(p), /another mesh/)
  assert.throws(() => u.evaluate({ ...p, weights: [1, 1, 1] }), /point/)
  near(v.evaluate(first.transport(p)), u.evaluate(p))
  const [a, b, c] = S.mesh.geometry().faces
  near(u.evaluate(p), 0.2 * u.at(a) + 0.3 * u.at(b) + 0.5 * u.at(c))
})

test('rotating the first spherical triplet leaves its mass projector invariant', () => {
  const S = unitSphere(2)
  const modes = harmonics(assemble(S.mesh.geometry()), 4)
  for (const m of modes.slice(0, 3)) {
    assert.ok(m.error < 1e-6)
    near(m.lambda, modes[0].lambda, 1e-9)
  }
  assert.ok(modes[3].lambda > 5)
  const [a, b, c] = modes.map(m => m.u)
  const basis = [a, b, c].map(v => S.mesh.field(v))
  const rotated = [
    a.map((v, i) => 0.6 * v + 0.8 * b[i]),
    a.map((v, i) => -0.8 * v + 0.6 * b[i]),
    c,
  ].map(v => S.mesh.field(v))
  const u = sample(S.mesh, data)
  function project(frame) {
    const weights = frame.map(v => S.inner(v, u))
    return S.mesh.field(
      u.coefficients().map((_, i) => frame.reduce((sum, v, k) => sum + weights[k] * v.at(i), 0)),
    )
  }
  near(error(S, project(basis), project(rotated)), 0, 1e-14)
  near(
    error(S, project(basis), project(basis.map(v => S.mesh.field(v.coefficients().map(x => -x))))),
    0,
  )
  assert.ok(error(S, project([basis[0]]), project([rotated[0]])) > 0.001)
})
