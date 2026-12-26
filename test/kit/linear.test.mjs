import assert from 'node:assert/strict'
import test from 'node:test'
import { matrix, Matrix, vector, Vector, Vec2, Vec3, newton } from 'kit/math'
import { root } from './types/dense.ts'

function near(a, b, tol = 1e-12) {
  assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`)
}

test('contiguous views and owned values interoperate with geometry', () => {
  const storage = Float64Array.of(90, 1, 2, 3, 4, 5, 6, 99)
  const A = Matrix.view(storage, 2, 3, 1)
  const x = Vec3.view(storage, 1)
  const v = Vector.from(x)
  A.row(0).set(1, 7)
  assert.equal(x.y, 7)
  assert.equal(v.get(1), 2)
  assert.deepEqual([...v.add(x)], [2, 9, 6])
  assert.deepEqual([...v.sub(x)], [0, -5, 0])
  assert.equal(v.dot(x), 24)
  const M = matrix([x, v])
  assert.deepEqual([...M.mul([1, 1, 1]).add(new Vec2(2, 3))], [13, 9])
  assert.deepEqual([...M.mul(M.transpose()).data], [59, 24, 24, 14])
  assert.deepEqual([...M.scale(2).sub(M).data], [...M.data])
  assert.deepEqual([...M.add(M).data], [...M.scale(2).data])
  A.mulInto(storage.subarray(1, 3), x)
  assert.deepEqual([...storage], [90, 59, 57, 3, 4, 5, 6, 99])
  assert.equal(M.get(0, 0), 1)
  for (const k of [1e-200, 1e200]) near(vector(3 * k, 4 * k).norm() / k, 5)
})

test('two pivot swaps, snapshot reuse, transpose and overlapping solves', () => {
  const A = matrix([
    [0, 4, 2],
    [1, 1, 1],
    [3, 1, 4],
  ])
  const f = A.lu()
  near(f.det(), -8)
  near(f.rcond1(), 1 / 28)
  const b = vector(2, 5, 4),
    c = vector(1, -3, 2)
  const x = f.solve(b),
    y = f.solveTranspose(c)
  near(x.sub([7, 3, -5]).norm(), 0)
  near(c.dot(x), b.dot(y))
  near(A.backwardError(x, b), 0, 2e-16)
  near(A.transpose().backwardError(y, c), 0, 2e-16)
  A.data.fill(0)
  const data = Float64Array.of(1, -3, 2, 7)
  f.solveInto(data.subarray(1), data.subarray(0, 3), true)
  assert.deepEqual([...data.subarray(1)], [...y])
  near(f.solve(b).sub(x).norm(), 0)
  assert.equal(A.det(), 0)
})

test('known solutions, changes of scale, conditioning, singularity and log determinant', () => {
  for (const k of [1e-300, 1e-15, 1, 1e150, 1e300]) {
    const A = Matrix.identity(3).scale(k)
    const lu = A.lu()
    near(lu.rcond1(), 1)
    near(lu.logAbs, 3 * Math.log(k))
    near(A.solve([k, -k, k]).sub([1, -1, 1]).norm(), 0)
  }
  const d = 2 ** -38
  const A = matrix([
    [1, 1],
    [1, 1 + d],
  ])
  near(A.lu().rcond1(), d / (2 + d) ** 2, 1e-25)
  near(A.backwardError([1, -1], [0, -d]), 0)
  near(A.backwardError([0, 0], [0, 1]), 1)
  const singular = matrix([
    [0, 4, 2],
    [1, 1, 1],
    [3, 1, 2],
  ]).lu()
  assert.equal(singular.zeroPivot, 2)
  assert.equal(singular.rcond1(), 0)
  assert.equal(singular.logAbs, -Infinity)
  assert.throws(() => singular.solve([0, 0, 0]), /Singular/)
  near(
    matrix([
      [0, 1],
      [1, 0],
    ]).det(),
    -1,
  )
})

test('vary dimension and verify many solves against known inputs', () => {
  for (const n of [1, 2, 3, 8, 17, 48]) {
    const A = new Matrix(n, n)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        A.set(i, j, (j === (i + 3) % n ? 3 * n : 0) + Math.cos(3 * i + 2 * j))
    const f = A.lu()
    for (const k of [1, 2, 3]) {
      const x = Vector.from(Array.from({ length: n }, (_, i) => Math.sin(i + k)))
      const b = A.mul(x)
      near(f.solve(b).sub(x).norm(), 0)
      near(f.solveTranspose(A.transpose().mul(x)).sub(x).norm(), 0)
      near(A.backwardError(f.solve(b), b), 0, 2e-15)
    }
  }
})

test('invalid shapes, storage, arithmetic and solver input fail explicitly', () => {
  const A = Matrix.identity(2)
  for (const bad of [
    () => matrix([]),
    () => matrix([[1], [2, 3]]),
    () => new Matrix(2, -1),
    () => Vector.view(A.data, 3, 2),
    () => Matrix.view(A.data, 2, 2, 1),
    () => A.get(0, 2),
    () => A.row(-1),
    () => A.add(new Matrix(1, 4)),
    () => A.mul([1]),
    () => A.mul(new Matrix(3, 2)),
    () => A.solve([0]),
    () => new Matrix(2, 3).lu(),
    () => matrix([[NaN]]).lu(),
    () => A.solve([0, Infinity]),
    () =>
      matrix([
        [1e308, 1e308],
        [-1e308, 1e308],
      ]).lu(),
  ])
    assert.throws(bad, RangeError)
})

test('Newton consumes the existing row-major AD Jacobian and retains accepted evaluation', () => {
  assert.equal(root.status, 'converged')
  near(root.x.sub([2, 1]).norm(), 0, 1e-10)
  near(root.evaluation.jacobian.get(0, 1), 2, 1e-10)
  let calls = 0
  const result = newton(
    ([x]) => ({
      residual: [x * x - 2],
      jacobian: matrix([[2 * x]]),
      value: x,
      count: ++calls,
    }),
    [1],
  )
  assert.equal(result.status, 'converged')
  assert.equal(calls, result.iterations + 1)
  assert.equal(result.evaluation.value, result.x.get(0))
  near(result.x.get(0), Math.SQRT2, 1e-10)
})

test('Newton distinguishes singular, ill-conditioned, stagnant and exhausted steps', () => {
  const run = (J, opts) => newton(() => ({ residual: [1, 1], jacobian: J }), [0, 0], opts)
  assert.equal(
    run(
      matrix([
        [1, 0],
        [0, 0],
      ]),
    ).status,
    'singular',
  )
  assert.equal(
    run(
      matrix([
        [1, 0],
        [0, 1e-14],
      ]),
      { minRcond: 1e-12 },
    ).status,
    'ill-conditioned',
  )
  assert.equal(run(Matrix.identity(2), { maxIterations: 2 }).status, 'limit')
  assert.equal(newton(() => ({ residual: [1], jacobian: matrix([[1]]) }), [1e30]).status, 'stalled')
  assert.throws(() => run(new Matrix(2, 3)), /square/)
  assert.throws(() => run(Matrix.identity(2), { tolerance: NaN }), /options/)
})

test('dense numerical Jacobians use one linearization and match symbolic rectangular maps', async () => {
  const { formula, numerical, prepareSystem, space } = await import('kit/math/functions')
  const line = space('line', 1),
    plane = space('plane', 2)
  for (const f of [
    formula(line, plane, x => [x.square(), x.mul(3)]),
    formula(plane, line, (x, y) => [x.mul(y)]),
  ]) {
    const map = numerical(f)
    let calls = 0
    const system = prepareSystem({
      ...map,
      linearize(x) {
        calls++
        return map.linearize(x)
      },
    })
    const p = Float64Array.of(2, 5).slice(0, f.source.size)
    const a = system(p)
    assert.equal(calls, 1)
    system(p.map(x => x + 1))
    const b = prepareSystem(f)(p)
    assert.deepEqual(a.residual, b.residual)
    assert.deepEqual(a.jacobian.data, b.jacobian.data)
  }
})
