import test from 'node:test'
import assert from 'node:assert/strict'
import { grid, problem, sparse } from '../../demos/laplacian/grid.ts'
import { plan, methods, dot, relative } from '../../demos/laplacian/solve.ts'
import { hierarchy } from '../../demos/laplacian/multigrid.ts'
import { sine } from '../../demos/laplacian/sine.ts'

test('five-point eigenvalues and sine inverse agree from coarse to high frequencies', () => {
  for (const n of [2, 8, 64, 256]) {
    const g = grid(n),
      solver = plan(g, 'Sine inverse')
    for (const [a, b] of [
      [1, 1],
      [n - 1, n / 2],
    ]) {
      const v = new Float64Array(g.length)
      const eigen =
        4 * (Math.sin((Math.PI * a) / (2 * n)) ** 2 + Math.sin((Math.PI * b) / (2 * n)) ** 2)
      for (let y = 1; y < n; y++)
        for (let x = 1; x < n; x++)
          v[y * g.w + x] = Math.sin((a * x * Math.PI) / n) * Math.sin((b * y * Math.PI) / n)
      const rhs = v.map(x => x * eigen),
        actual = new Float64Array(v.length)
      g.apply(v, actual)
      assert.ok(relative(actual, rhs) < 1e-10)
      assert.ok(relative(solver.solve(rhs).x, v) < 1e-10)
    }
  }
})
for (const hole of [false, true]) {
  test(
    'stencil and CSR agree, symmetric preconditioners on ' + (hole ? 'cut drum' : 'square'),
    () => {
      const g = grid(64, hole),
        a = problem(g, 'manufactured').exact,
        b = problem(g, 'uniform').b
      const x = new Float64Array(g.length),
        y = new Float64Array(g.length)
      g.apply(a, x)
      sparse(g).apply(a, y)
      assert.ok(relative(x, y) < 1e-13)
      for (const op of [hierarchy(64), hierarchy(64, g.excluded), sine(64)]) {
        op.apply(a, x)
        op.apply(b, y)
        assert.ok(dot(a, x) > 0)
        assert.ok(Math.abs(dot(a, y) / dot(x, b) - 1) < 1e-12)
      }
    },
  )
  test(
    'reused plans handle known fields, Green functions and zero loads on ' +
      (hole ? 'drum' : 'square'),
    () => {
      const g = grid(64, hole),
        { b, exact } = problem(g, 'manufactured')
      let ref
      for (const method of methods) {
        if (hole && method === 'Sine inverse') continue
        const s = plan(g, method),
          r = s.solve(b)
        assert.equal(r.status, 'converged')
        assert.ok(relative(r.x, exact) < 1e-6)
        const point = problem(g, 'point').b
        const green = s.solve(point)
        assert.equal(green.status, 'converged')
        ref ??= green.x.slice()
        assert.ok(relative(green.x, ref) < 1e-6)
        for (const i of g.excluded) assert.equal(green.x[i], 0)
        assert.equal(s.solve(new Float64Array(g.length)).residual, 0)
      }
    },
  )
}
test('multigrid keeps iteration counts bounded in the refinement study', () => {
  for (const hole of [false, true])
    for (const n of [32, 128, 256]) {
      const g = grid(n, hole),
        b = problem(g, 'manufactured').b
      const r = plan(g, hole ? 'Masked V-cycle CG' : 'V-cycle CG').solve(b)
      assert.equal(r.status, 'converged')
      assert.ok(r.iterations <= (hole ? 16 : 10))
    }
})
test('reject incompatible domains and report iteration limits', () => {
  assert.throws(() => grid(7))
  assert.throws(() => sine(7), /power of two/)
  const g = grid(32, true)
  assert.throws(() => plan(g, 'Sine inverse'))
  const s = plan(g, 'Stencil CG'),
    b = problem(g, 'uniform').b
  assert.equal(s.solve(b, 1e-10, 1).status, 'limit')
  b[g.excluded[0]] = 1
  assert.throws(() => s.solve(b))
})

test('R5: scale before squaring and reject overlapping previous solutions before clearing', () => {
  const g = grid(16),
    { b } = problem(g, 'uniform')
  for (const name of ['Sine CG', 'Sine inverse', 'Stencil CG']) {
    const p = plan(g, name)
    for (const scale of [1e-160, 1e160]) {
      const rhs = b.map(v => scale * v)
      if (name !== 'Sine inverse') {
        const stopped = p.solve(rhs, 1e-12, 0)
        assert.equal(stopped.status, 'limit')
        assert.equal(stopped.residual, 1)
      }
      const { x, status, residual } = p.solve(rhs, 1e-12)
      assert.equal(status, 'converged')
      const r = new Float64Array(g.length)
      g.apply(x, r)
      const actual = Math.hypot(...r.map((v, i) => v - rhs[i])) / Math.hypot(...rhs)
      assert.ok(actual < 1e-12 && Math.abs(actual - residual) < 1e-18)
    }
    const { x } = p.solve(b),
      original = x.slice()
    assert.throws(() => p.solve(x.subarray(0)), /overlap/)
    assert.deepEqual(x, original)
  }
})
