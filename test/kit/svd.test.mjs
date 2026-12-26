import assert from 'node:assert/strict'
import test from 'node:test'
import { matrix, Matrix, svd, Vector, Vec2 } from 'kit/math'

function near(a, b, tol = 2e-12) {
  assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`)
}
function close(A, B, tol = 2e-12) {
  near(Vector.view(A.sub(B).data).norm(), 0, tol)
}
function check(A, F) {
  const m = A.rows,
    n = A.cols,
    d = Math.min(m, n)
  const U = F.U(),
    V = F.V()
  assert.equal(F.values.length, d)
  assert.ok(F.values.every((x, i) => x >= 0 && (!i || F.values[i - 1] >= x)))
  close(U.transpose().mul(U), Matrix.identity(d))
  close(V.transpose().mul(V), Matrix.identity(d))
  close(U.mul(F.S()).mul(V.transpose()), A)
  for (const x of F.kernel()) near(A.mul(x).norm(), 0)
  for (const y of F.leftKernel()) near(A.transpose().mul(y).norm(), 0)
  assert.equal(F.kernel().length, n - F.rank)
  assert.equal(F.leftKernel().length, m - F.rank)
  const P = F.pseudoinverse(),
    AP = A.mul(P),
    PA = P.mul(A)
  close(AP.mul(A), A)
  close(PA.mul(P), P)
  close(AP, AP.transpose())
  close(PA, PA.transpose())
}

test('thin factors, orthogonal complements and all four Penrose identities', () => {
  for (const A of [
    matrix([[-3]]),
    matrix([[1, 2, 3]]),
    matrix([
      [1, 2],
      [3, 4],
      [5, 6],
    ]),
    matrix([
      [1, 2, 3],
      [4, 5, 6],
      [0, 0, 0],
    ]),
    matrix([
      [1, 2, 3],
      [2, 4, 6],
      [-3, -6, -9],
    ]),
    matrix([
      [0, 0, 2],
      [0, 0, 0],
      [0, 1, 0],
      [0, 0, 0],
    ]),
    new Matrix(4, 3),
    Matrix.identity(5),
  ]) {
    check(A, svd(A))
    const B = A.transpose()
    check(B, B.svd())
  }
})

test('a structurally deficient column must not stall at subnormal magnitude', () => {
  for (const s of [1e-280, 1, 1e280]) {
    const A = matrix([
      [1, 2, 3],
      [4, 5, 6],
      [0, 0, 0],
    ]).scale(s)
    const F = A.svd()
    assert.equal(F.rank, 2)
    near(F.values[0] / s, 9.508032000695724)
    near(F.values[1] / s, 0.772869635673484)
    near(F.values[2] / s, 0)
    near(
      F.solve([s, 2 * s, 0])
        .sub(A.qr().solve([s, 2 * s, 0]))
        .norm(),
      0,
    )
  }
})

test('many exact zero rows at large scale leave room for cancellation to converge', () => {
  const A = matrix(
    Array.from({ length: 80 }, (_, i) =>
      Array.from({ length: 80 }, (_, j) => (i < 40 ? 1e280 * Math.cos((i + 7) * (j + 3)) : 0)),
    ),
  )
  const F = A.svd()
  assert.equal(F.rank, 40)
  for (const v of F.kernel()) near(A.mul(v).norm() / F.values[0], 0)
  close(F.U().transpose().mul(F.U()), Matrix.identity(80))
})

test('resolved small singular values survive when normal equations lose the direction', () => {
  const A = matrix([
    [1, 1],
    [0, 1e-12],
  ])
  assert.equal(A.transpose().mul(A).det(), 0)
  const F = A.svd()
  near(F.values[1] / 1e-12, Math.SQRT1_2)
  assert.equal(F.rank, 2)
  const B = matrix([
    [1e280, 1e-280],
    [0, 1e-280],
  ])
  const G = B.svd({ rtol: 0 })
  near(G.values[0] / 1e280, 1)
  near(G.values[1] / 1e-280, 1)
  assert.equal(G.rank, 2)
})

test('Kahan example separates QR diagonal threshold from singular value threshold', () => {
  const n = 32
  const A = matrix(
    Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => 0.6 ** i * (j < i ? 0 : j === i ? 1 + 1e-12 : -0.8)),
    ),
  )
  const F = A.svd({ atol: 1e-10, rtol: 0 })
  assert.equal(A.rank({ atol: 1e-10, rtol: 0 }), 32)
  assert.equal(F.rank, 31)
  assert.ok(F.values[30] > 1e-7 && F.values[31] < 1e-13)
  near(A.mul(F.right(31)).norm(), 0, 1e-13)
  close(F.U().mul(F.S()).mul(F.V().transpose()), A)
})

test('truncation reuses factors and changes only inverse operations and kernels', () => {
  const A = matrix([
    [0, 2, 0],
    [1e-8, 0, 0],
  ])
  const F = A.svd(),
    G = F.atTolerance({ rtol: 1e-6 })
  assert.equal(F.values, G.values)
  assert.equal(G.rank, 1)
  assert.equal(G.threshold, 2e-6)
  const b = new Vec2(4, 3)
  near(F.solve(b).sub([3e8, 2, 0]).norm(), 0)
  near(G.solve(b).sub([0, 2, 0]).norm(), 0)
  near(G.leastSquares(b).residualNorm, 3)
  close(
    G.pseudoinverse(),
    matrix([
      [0, 0],
      [0.5, 0],
      [0, 0],
    ]),
  )
  close(A.pseudoinverse(), F.pseudoinverse())
  close(G.U().mul(G.S()).mul(G.V().transpose()), A)
  A.data.fill(0)
  F.right(1).data.fill(0)
  G.kernel()[0].data.fill(0)
  F.S().data.fill(0)
  near(G.atTolerance({ rtol: 0 }).leastSquares(b).residualNorm, 0)
  assert.equal(F.rank, 2)
})

test('minimum norm for inconsistent measurements and explicit validation failures', () => {
  const A = matrix([
    [1, 2],
    [2, 4],
    [1, 2],
  ])
  const F = A.svd(),
    b = [1, 2, 3]
  const fit = F.leastSquares(b)
  near(fit.x.sub([4 / 15, 8 / 15]).norm(), 0)
  near(A.transpose().mul(fit.residual).norm(), 0)
  near(fit.x.dot(F.kernel()[0]), 0)
  assert.throws(() => A.svd({ maxSweeps: 1 }), /converge/)
  for (const bad of [
    () => A.svd({ maxSweeps: 0 }),
    () => F.atTolerance({ atol: -1 }),
    () => A.svd({ rtol: 1 }),
    () => matrix([[NaN]]).svd(),
    () => F.solve([1]),
    () => F.solve([1, 2, Infinity]),
    () => F.left(3),
    () => F.right(-1),
  ])
    assert.throws(bad, RangeError)
})
