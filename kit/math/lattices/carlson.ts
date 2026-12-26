import { EvaluationError } from '../domain.ts'
import { complex, sqrt, type Complex } from '../complex/index.ts'

/**
 * Carlson's integral R_F(x, y, z) = ½ ∫₀^∞ dt / (√(t+x) √(t+y) √(t+z)), DLMF 19.16.1,
 * with principal square roots. It diverges when two arguments are 0.
 *
 * Replacing each argument by (it + λ)/4 leaves the integral alone and brings the
 * three together. Then a short Taylor series finishes. Carlson, Numerical
 * computation of real or complex elliptic integrals, Numer. Algorithms 10 (1995).
 */
export function carlsonRF(x: Complex, y: Complex, z: Complex): Complex {
  if ([x, y, z].filter(a => a.abs() === 0).length > 1) {
    throw new EvaluationError('outside', 'carlsonRF', x.re, x.im, y.re, y.im, z.re, z.im)
  }
  let mean = x.add(y).add(z).div(3)
  // The series drops terms of sixth order in the spread, so this is (3 × 10⁻¹⁷)^{1/6}.
  while (Math.max(x.sub(mean).abs(), y.sub(mean).abs(), z.sub(mean).abs()) > 1.7e-3 * mean.abs()) {
    const [a, b, c] = [sqrt(x), sqrt(y), sqrt(z)]
    const lambda = a.mul(b).add(b.mul(c)).add(c.mul(a))
    ;[x, y, z] = [x, y, z].map(v => v.add(lambda).mul(0.25)) as [Complex, Complex, Complex]
    mean = x.add(y).add(z).div(3)
  }
  const X = complex(1).sub(x.div(mean))
  const Y = complex(1).sub(y.div(mean))
  const Z = X.add(Y).neg()
  const e2 = X.mul(Y).sub(Z.mul(Z))
  const e3 = X.mul(Y).mul(Z)
  // DLMF 19.36.1.
  const series = e2
    .mul(
      e2
        .div(24)
        .sub(0.1)
        .sub(e3.mul(3 / 44)),
    )
    .add(e3.div(14))
    .add(1)
  return series.div(sqrt(mean))
}
