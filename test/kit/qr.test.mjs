import assert from 'node:assert/strict'
import test from 'node:test'
import { matrix, Matrix, qr, Vec2, vector, Vector } from 'kit/math'

function near(actual, expected, tol = 2e-12) {
  assert.ok(Math.abs(actual - expected) <= tol, `${actual} vs ${expected}`)
}

test('full Q and R reconstruct the column permutation, even with deliberate truncation', () => {
  for (const [m, n] of [
    [1, 1],
    [1, 5],
    [6, 1],
    [7, 4],
    [4, 7],
    [11, 11],
  ]) {
    const A = new Matrix(m, n)
    for (let i = 0; i < m; i++)
      for (let j = 0; j < n; j++) A.set(i, j, (j + 1) * Math.cos((i + 1) * (j + 1)))
    const F = qr(A, { rtol: 0.95 })
    const Q = F.Q(),
      R = F.R(),
      AP = Q.mul(R)
    const b = Vector.from(Array.from({ length: m }, (_, i) => i + 1))
    near(F.applyQ(b).sub(Q.mul(b)).norm(), 0)
    near(F.applyQT(b).sub(Q.transpose().mul(b)).norm(), 0)
    near(F.applyQ(F.applyQT(b)).sub(b).norm(), 0)
    for (const entry of Q.transpose().mul(Q).sub(Matrix.identity(m)).data) near(entry, 0)
    for (let i = 0; i < m; i++)
      for (let j = 0; j < n; j++) {
        if (i > j) assert.equal(R.get(i, j), 0)
        near(AP.get(i, j), A.get(i, F.permutation[j]))
      }
  }
})

test('reuse a snapshot on noisy tall fits and check orthogonality of the residual', () => {
  const A = matrix([
    [1, -2],
    [1, -1],
    [1, 0],
    [1, 1],
    [1, 2],
  ])
  const F = A.qr()
  const fit = F.leastSquares([0, 0, 3, 4, 8])
  assert.deepEqual(F.permutation, [1, 0])
  near(fit.x.sub([3, 2]).norm(), 0)
  near(fit.residualNorm, 2)
  near(A.transpose().mul(fit.residual).norm(), 0)
  A.data.fill(0)
  F.R().data.fill(0)
  near(F.solve([-2, -1, 0, 1, 2]).sub([0, 1]).norm(), 0)
  near(F.leastSquares([1, 1, 1, 1, 1]).residualNorm, 0)
})

test('all equations contribute to a rank-deficient inconsistent fit', () => {
  const A = matrix([
    [1, 2],
    [2, 4],
    [1, 2],
  ])
  const b = [1, 2, 3]
  const { rank, x, residual } = A.leastSquares(b)
  assert.equal(rank, 1)
  near(x.sub([4 / 15, 8 / 15]).norm(), 0)
  near(A.transpose().mul(residual).norm(), 0)
  near(x.dot(A.kernel()[0]), 0)
})

test('prescribed singular values and minimum norm for tall, wide and deficient systems', () => {
  // Rotated orthonormal factors from discrete cosine bases.
  function basis(n, k) {
    return Vector.from(
      Array.from(
        { length: n },
        (_, j) => Math.sqrt((k ? 2 : 1) / n) * Math.cos((Math.PI * (j + 0.5) * k) / n),
      ),
    )
  }
  for (const [m, n, r] of [
    [5, 11, 5],
    [8, 6, 3],
    [4, 7, 2],
    [8, 5, 5],
    [6, 6, 0],
  ]) {
    const A = new Matrix(m, n)
    let expected = new Vector(n),
      b = r < m ? basis(m, r) : new Vector(m)
    for (let k = 0; k < r; k++) {
      const u = basis(m, k),
        v = basis(n, k),
        sigma = 2 ** (-2 * k)
      expected = expected.add(v.scale(k + 1))
      b = b.add(u.scale((k + 1) * sigma))
      for (let i = 0; i < m; i++)
        for (let j = 0; j < n; j++) A.set(i, j, A.get(i, j) + sigma * u.get(i) * v.get(j))
    }
    const F = A.qr({ rtol: 1e-11 })
    assert.equal(F.rank, r)
    assert.equal(F.rankDiagnostics().separated, true)
    const solution = F.solve(b)
    near(solution.sub(expected).norm(), 0)
    const kernel = F.kernel()
    assert.equal(kernel.length, n - r)
    for (const [i, x] of kernel.entries()) {
      near(A.mul(x).norm(), 0)
      near(solution.dot(x), 0)
      for (const [j, y] of kernel.entries()) near(x.dot(y), Number(i === j))
    }
  }
})

test('relative and absolute rank decisions, actual residual under truncation', () => {
  const A = matrix([
    [0, 1],
    [1e-9, 0],
  ])
  assert.equal(A.rank({ rtol: 1e-12 }), 2)
  assert.equal(A.rank({ atol: 1e-8 }), 1)
  const F = A.qr({ rtol: 1e-8 })
  assert.equal(F.rank, 1)
  near(F.threshold, 1e-8)
  near(F.rankDiagnostics().discardedUpper, 1e-9)
  const fit = F.leastSquares(new Vec2(2, 3))
  near(fit.x.sub([0, 2]).norm(), 0)
  near(fit.residualNorm, 3)
  const zero = A.qr({ atol: 2 })
  near(zero.solve([1, 1]).norm(), 0)
  assert.equal(zero.kernel().length, 2)
})

test('scaling the observations and matrix together preserves rank and answer', () => {
  for (const s of [1e-280, 1e-160, 1, 1e160, 1e280]) {
    const A = matrix([
      [1, 2, 0],
      [0, 1, 1],
    ]).scale(s)
    const F = A.qr()
    assert.equal(F.rank, 2)
    assert.ok(F.rankDiagnostics().separated)
    near(
      F.solve(vector(2 * s, 4 * s))
        .sub([-2 / 3, 4 / 3, 8 / 3])
        .norm(),
      0,
    )
  }
})

test('Kahan-type example exposes a misleading diagonal rank estimate', () => {
  const n = 32
  const A = matrix(
    Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => 0.6 ** i * (j < i ? 0 : j === i ? 1 + 1e-12 : -0.8)),
    ),
  )
  const F = A.qr({ rtol: 1e-10 })
  assert.equal(F.rank, n)
  const x = A.solve(Array.from({ length: n }, (_, i) => Number(i === n - 1)))
  assert.ok(A.mul(x.scale(1 / x.norm())).norm() < 1e-13)
  assert.equal(F.rankDiagnostics().separated, false)
})

test('invalid tolerances, dimensions and nonfinite arithmetic are explicit failures', () => {
  const A = Matrix.identity(2)
  for (const bad of [
    () => A.qr({ rtol: 1 }),
    () => A.qr({ rtol: -1 }),
    () => A.rank({ atol: NaN }),
    () => A.qr().solve([0]),
    () => A.qr().applyQ([1, Infinity]),
    () => A.leastSquares([0, NaN]),
    () => matrix([[NaN]]).qr(),
    () => matrix([[1.6e308], [1.6e308]]).qr(),
  ])
    assert.throws(bad, RangeError)
})
