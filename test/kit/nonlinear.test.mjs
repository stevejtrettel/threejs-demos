import assert from 'node:assert/strict'
import test from 'node:test'
import { newton, nonlinearLeastSquares, correctLevelSet, matrix, EvaluationError } from 'kit/math'
import { emit, formula, compile, systemFromFormula, real, scalar, space } from 'kit/math/functions'

test('interpreted and standalone formulas classify the same invalid Newton trial', async () => {
  const f = scalar(real, x => x.log())
  const generated = await import('data:text/javascript,' + encodeURIComponent(emit(f)))
  for (const run of [compile(f), generated.default]) {
    function system(x, size = 1) {
      const residual = new Float64Array(size)
      run(x, residual)
      return { residual, jacobian: matrix([[1 / x[0]]]) }
    }
    const result = newton(system, [3], { backtracking: true })
    assert.equal(result.kind, 'complete')
    assert.equal(result.invalidTrials, 1)
    assert.ok(Math.abs(result.x.get(0) - 1) < 1e-10)
    assert.throws(
      () => newton(system, [-1], { backtracking: true }),
      error => {
        assert.ok(error instanceof EvaluationError)
        assert.deepEqual(error.problem, { kind: 'nonfinite', operation: 'log', coordinates: [-1] })
        return true
      },
    )
    const broken = x => system(x, x[0] === 3 ? 1 : 2)
    assert.throws(() => newton(broken, [3], { backtracking: true }), /Wrong buffer size/)
  }
})

test('a full Newton step can leave the chart while a shorter trial succeeds', () => {
  const line = space('positive', 1)
  const F = systemFromFormula(formula(line, line, x => [x.log()]))
  assert.throws(() => newton(F, [10]), EvaluationError)
  for (const solve of [newton, correctLevelSet, nonlinearLeastSquares]) {
    let calls = 0
    const run = solve(x => ({ ...Fcount(x), value: x[0] }), [10], { backtracking: true })
    function Fcount(x) {
      calls++
      return F(x)
    }
    assert.equal(run.kind, 'complete')
    assert.equal(calls, run.evaluations)
    assert.equal(run.evaluations, run.iterations + 1 + run.rejected)
    assert.ok(run.rejected >= run.invalidTrials && run.invalidTrials > 0)
    assert.ok(Math.abs(run.x.get(0) - 1) < 1e-9)
    assert.equal(run.x.get(0), run.evaluation.value)
    assert.throws(() => solve(F, [-1]), EvaluationError)
    const broken = ([x]) => {
      if (x !== 10) throw new RangeError('callback bug')
      return F(Float64Array.of(x))
    }
    assert.throws(() => solve(broken, [10], { backtracking: true }), /callback bug/)
  }
})

test('failed searches retain the last accepted evaluation', () => {
  const F = ([x]) => ({ residual: [x * x - 1], jacobian: matrix([[2 * x]]), original: x })
  for (const run of [
    newton(F, [0.01], { backtracking: true, maxBacktracks: 0 }),
    nonlinearLeastSquares(F, [0.01], { maxRetries: 0 }),
  ]) {
    assert.ok(['line-search-failed', 'no-progress'].includes(run.reason))
    assert.equal(run.x.get(0), 0.01)
    assert.equal(run.evaluation.original, 0.01)
    assert.equal(run.iterations, 0)
    assert.equal(run.rejected, 1)
    assert.equal(run.evaluations, 2)
  }
})

test('a stationary point can be a strict maximum of the least-squares objective', () => {
  const F = ([x]) => ({ residual: [x * x - 1, 1], jacobian: matrix([[2 * x], [0]]) })
  const fit = nonlinearLeastSquares(F, [0])
  assert.deepEqual([fit.kind, fit.exact], ['complete', false])
  assert.equal(fit.rank, 0)
  assert.ok(fit.error > 1)
  assert.equal(fit.gradientNorm, 0)
})

test('rank-deficient inconsistent linear data agree with the SVD fit', () => {
  const A = matrix([
      [1, 2],
      [2, 4],
      [1, 2],
    ]),
    b = [1, 2, 3]
  const F = x => ({ residual: A.mul(x).sub(b), jacobian: A })
  for (const method of ['gauss-newton', 'levenberg-marquardt']) {
    const fit = nonlinearLeastSquares(F, [0, 0], { method })
    assert.deepEqual([fit.kind, fit.exact], ['complete', false])
    assert.equal(fit.rank, 1)
    assert.ok(fit.x.sub(A.svd().solve(b)).norm() < 1e-9)
  }
})

test('regular level correction preserves the kernel component on an affine plane', () => {
  const J = matrix([[1, 2, 3]])
  const F = x => ({ residual: J.mul(x).sub([2]), jacobian: J })
  const run = correctLevelSet(F, [4, 1, 0])
  assert.equal(run.kind, 'complete')
  assert.equal(run.iterations, 1)
  assert.ok(run.x.sub([4 - 4 / 14, 1 - 8 / 14, -12 / 14]).norm() < 1e-12)
  const bad = correctLevelSet(
    () => ({
      residual: [1, 2],
      jacobian: matrix([
        [1, 2, 3],
        [2, 4, 6],
      ]),
    }),
    [0, 0, 0],
  )
  assert.equal(bad.reason, 'singular')
  assert.equal(bad.rank, 1)
})

test('shapes, trial dimensions and options are checked', () => {
  const wide = () => ({ residual: [1], jacobian: matrix([[1, 1]]) })
  const tall = () => ({ residual: [1, 1], jacobian: matrix([[1], [1]]) })
  assert.throws(() => nonlinearLeastSquares(wide, [1, 2]), RangeError)
  assert.throws(() => correctLevelSet(tall, [1]), RangeError)
  assert.throws(() => nonlinearLeastSquares(tall, [1], { damping: 0 }), RangeError)
  assert.throws(() => newton(tall, [1], { maxBacktracks: -1 }), RangeError)
  assert.throws(
    () =>
      nonlinearLeastSquares(
        ([x]) => (x === 1 ? tall() : { residual: [1], jacobian: matrix([[1]]) }),
        [1],
      ),
    /shape/,
  )
})
