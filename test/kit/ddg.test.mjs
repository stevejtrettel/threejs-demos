import test from 'node:test'
import assert from 'node:assert/strict'
import { sphere, torus, assemble, curvature } from '../../demos/ddg/mesh.ts'
import { distance, impulse, diffuse, harmonics, reconstruct } from '../../demos/ddg/fields.ts'
import { fit, staged, target, lengths, linearize, chordErrors } from '../../demos/ddg/embedding.ts'
import { dot, relative } from '../../demos/laplacian/solve.ts'
const sum = (v) => v.reduce((a, b) => a + b, 0)
const norm = (v) => Math.sqrt(dot(v, v))
for (const [name, mesh, chi] of [
  ['sphere', sphere(2), 2],
  ['torus', torus(12), 0],
]) {
  const s = assemble(mesh)
  test(name + ' · Gauss–Bonnet, mass and weak gradient identity', () => {
    assert.equal(s.chi, chi)
    assert.ok(Math.abs(sum(s.defect) - 2 * Math.PI * chi) < 1e-10)
    const one = new Float64Array(s.n).fill(1),
      u = one.map((_, i) => Math.sin(13 * i)),
      out = one.slice()
    s.consistent(one, out)
    assert.ok(relative(out, s.mass) < 1e-14)
    s.stiffness(one, out)
    assert.equal(norm(out), 0)
    s.stiffness(u, out)
    assert.ok(dot(u, out) > 0)
    assert.ok(relative(s.adjoint(s.gradient(u)), out) < 1e-13)
    const c = curvature(s)
    if (chi) assert.ok(Math.abs(dot(c.mean, s.mass) / s.area - 1) < 0.01)
    else assert.ok(Math.min(...c.gaussian) < 0 && Math.max(...c.gaussian) > 0)
  })
  test(name + ' · implicit diffusion conserves mass with either metric', () => {
    for (const full of [true, false]) {
      const a = diffuse(s, impulse(s, 7), 0.08, 8, full)
      assert.ok(Math.abs(a.integral - 1) < 1e-9)
      assert.ok(a.error < 1e-10)
    }
  })
  test(name + ' · mass-orthogonal positive modes and spectral projection', () => {
    const modes = harmonics(s)
    for (const [i, m] of modes.entries()) {
      assert.ok(m.error < 1e-6)
      const Mu = m.u.map((v, k) => v * s.mass[k])
      assert.ok(Math.abs(sum(Mu)) < 1e-9)
      modes.forEach(({ u }, j) => assert.ok(Math.abs(dot(u, Mu) - Number(i === j)) < 1e-10))
      if (chi) assert.ok(Math.abs(m.lambda - (i < 3 ? 2 : 6)) < 0.15)
    }
    let previous = Infinity
    for (let j = 1; j <= 8; j++) {
      const err = reconstruct(s, modes, j).map((v, i) => v - mesh.x[i])
      const energy = sum(err.map((v, i) => v * v * s.mass[Math.floor(i / 3)]))
      assert.ok(energy <= previous + 1e-11)
      previous = energy
    }
  })
}
test('heat method converges to great-circle distance on the sphere', () => {
  let last = 0.2
  for (const level of [1, 2, 3, 4]) {
    const s = assemble(sphere(level)),
      { x } = s.mesh,
      { u, error } = distance(s, 0)
    assert.equal(u[0], 0)
    assert.ok(error < 1e-9)
    const err = u.map(
      (d, i) =>
        d -
        Math.acos(
          Math.max(-1, Math.min(1, x[0] * x[3 * i] + x[1] * x[3 * i + 1] + x[2] * x[3 * i + 2])),
        ),
    )
    const rms = norm(err) / Math.sqrt(s.n)
    assert.ok(rms < 0.6 * last)
    last = rms
  }
})
test('edge Jacobian agrees with differences, its transpose and infinitesimal rigid motions', () => {
  const s = assemble(sphere(2)),
    x = s.mesh.x,
    v = x.map((_, i) => Math.cos(i)),
    r = s.weights.map((_, i) => Math.sin(i))
  const { forward, transpose } = linearize(s, x),
    y = r.slice(),
    z = x.slice()
  forward(v, y)
  transpose(r, z)
  assert.ok(Math.abs(dot(v, z) - dot(y, r)) < 1e-10)
  const plus = lengths(
      s,
      x.map((a, i) => a + 1e-6 * v[i]),
    ),
    minus = lengths(
      s,
      x.map((a, i) => a - 1e-6 * v[i]),
    )
  assert.ok(
    relative(
      plus.map((a, i) => (a - minus[i]) / 2e-6),
      y,
    ) < 1e-8,
  )
  forward(
    x.map((_, i) => (i % 3 === 0 ? -x[i + 1] : i % 3 === 1 ? x[i - 1] : 1)),
    y,
  )
  assert.ok(norm(y) < 1e-12)
})
test('small edge residual can hide an incorrect shape, staged fit recovers the target', () => {
  const s = assemble(sphere(3)),
    t = target(s),
    goal = lengths(s, t)
  const direct = fit(s, goal),
    path = staged(s, goal)
  assert.ok(direct.every((f, i) => !i || f.error < direct[i - 1].error))
  assert.ok(direct.at(-1).error < 1e-8)
  assert.ok(Math.max(...chordErrors(s, direct.at(-1).x, t)) > 0.01)
  assert.ok(path.at(-1).error < 1e-8)
  assert.ok(Math.max(...chordErrors(s, path.at(-1).x, t)) < 1e-7)
})
test('reject open, collapsed and inconsistently oriented inputs', () => {
  const mesh = sphere(1),
    f = mesh.faces.slice()
  assert.throws(() => assemble({ ...mesh, faces: f.slice(3) }), /Boundary/)
  ;[f[0], f[1]] = [f[1], f[0]]
  assert.throws(() => assemble({ ...mesh, faces: f }), /winding/)
  f[0] = f[1]
  assert.throws(() => assemble({ ...mesh, faces: f }), /Degenerate/)
})
