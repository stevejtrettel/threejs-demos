import { correctLevelSet, newton, nonlinearLeastSquares, Vector, type Pair, type Triple } from 'kit/math'
import { formula, systemFromFormula, space } from 'kit/math/functions'
import { ranging } from '../least-squares/examples.ts'

const plane = space('plane', 2)

// The three-cusp ray map at a = 1. At the fold (-1,0) two axial
// preimages coalesce. Near that fold the full Newton step can be huge.
export function rays(target: Pair = [-0.9999, 0], start: Pair = [-1+1e-8, 0]) {
  const F = systemFromFormula(formula(plane, plane, (x,y) => [
    x.square().sub(y.square()).add(x.mul(2)).sub(target[0]),
    x.mul(-2).add(2).mul(y).sub(target[1]),
  ]))
  return {
    full: newton(F, start),
    damped: newton(F, start, { backtracking: true }),
  }
}

// A nearly planar initial guess poorly resolves the vertical displacement.
// Both algorithms receive the same six noisy observations and Jacobian.
export function ranges(start: Triple = [1,0,1e-6]) {
  const { system, truth } = ranging()
  function F(p: Float64Array) {
    const { jacobian, mismatch } = system(p)
    return { jacobian, residual: mismatch.scale(-1) }
  }
  return {
    truth,
    gaussNewton: nonlinearLeastSquares(F, start, { method: 'gauss-newton' }),
    lm: nonlinearLeastSquares(F, start),
  }
}

// For an exterior q and A = diag(1/9,1), the nearest point on xᵀAx = 1
// satisfies (I + λA)x = q. For λ ≥ 0 its squared elliptic radius decreases
// strictly from > 1 to 0. The positive-definite Lagrangian proves optimality.
export function ellipse(query: Pair = [4,2]) {
  const q = Vector.from(query)
  const F = systemFromFormula(formula(plane, space('constraint',1), (x,y) => [
    x.square().div(9).add(y.square()).sub(1),
  ]))
  function at(lambda: number) {
    return Float64Array.of(query[0]/(1+lambda/9), query[1]/(1+lambda))
  }
  const outside = (lambda: number) => {
    const [x,y] = at(lambda)
    return x!*x!/9 + y!*y! > 1
  }
  if (!outside(0)) throw new RangeError('Choose a point outside the ellipse')
  let lo = 0, hi = 1
  while (outside(hi)) hi *= 2
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi)/2
    if (outside(mid)) lo = mid
    else hi = mid
  }
  const nearest = Vector.from(at(hi))
  // Record the actual unshortened steps for the sketch. The tangent
  // linearization of this convex quadratic underestimates the function,
  // so each full correction stays on or outside the ellipse.
  const path: Vector[] = []
  const corrected = correctLevelSet(x => {
    path.push(Vector.from(x))
    return F(x)
  }, q, { tolerance: 1e-13, backtracking: false })
  return { corrected, path, nearest, distance: q.sub(corrected.x).norm(), minimum: q.sub(nearest).norm() }
}
