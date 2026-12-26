import type { Pair } from '../domain.ts'
import { asComplex, complex, I, type Complex, type Scalar } from '../complex/complex.ts'
import { exp, sqrt } from '../complex/elementary.ts'
import { checkPeriods } from './lattice.ts'
import { reduceBasis } from './reduce.ts'

/** Terms used on each side of the largest. At a reduced τ the next one is
 * smaller than it by e^{−4.5² π√3/2} < 10⁻²³. */
const REACH = 4

/**
 * The theta function with real characteristics a and b, as a function of z:
 *
 *   θ[a, b](z, τ) = Σₙ exp(πiτ(n + a)² + 2πi(n + a)(z + b)).
 *
 * It is evaluated at a reduced τ′ = (Aτ + B)/(Cτ + D), where a few terms are
 * enough. There θ[a, b](z, τ) = K exp(−πiCz²/(Cτ + D)) θ[a′, b′](z/(Cτ + D), τ′).
 * The laws for τ ↦ τ + 1 and τ ↦ −1/τ are in Mumford, Tata Lectures on Theta I,
 * §§5 and 7.
 */
export function theta(tau: Complex, characteristics: Pair = [0, 0]) {
  const periods = checkPeriods(complex(1), tau)
  const {
    tau: reduced,
    periods: [denominator],
    matrix: [, [c]],
    shifts,
  } = reduceBasis(periods)
  const { a, b, factor } = transform(tau, characteristics, shifts)
  const curvature = complex(-c).div(denominator)

  return (z: Scalar) => {
    const original = asComplex(z)
    const u = original.div(denominator)
    const growth = original.mul(original).mul(curvature)
    // |term| is largest where n + a = −Im u / Im τ.
    const middle = Math.round(-u.im / reduced.im - a)
    let sum = complex(0)
    for (let n = middle - REACH; n <= middle + REACH; n++) {
      const k = n + a
      const exponent = reduced
        .mul(k * k)
        .add(u.add(b).mul(2 * k))
        .add(growth)
      sum = sum.add(exp(exponent.mul(I).mul(Math.PI)))
    }
    return sum.mul(factor)
  }
}

/** Follow the characteristics through the steps of the reduction, and collect
 * the constant factors. */
function transform(tau: Complex, [a, b]: Pair, shifts: readonly number[]) {
  let first = complex(1)
  let second = tau
  let factor = complex(1)
  for (const [step, n] of shifts.entries()) {
    // θ[a, b](z, τ + n) = e^{−πi n a(a+1)} θ[a, b + n(a + ½)](z, τ).
    factor = factor.mul(turn((-n * a * (a + 1)) / 2))
    b += n * (a + 0.5)
    second = second.sub(first.mul(n))
    // θ[a, b + 1] = e^{2πia} θ[a, b].
    const whole = Math.round(b)
    factor = factor.mul(turn(a * whole))
    b -= whole
    if (step === shifts.length - 1) break
    // θ[a, b](z, τ) = √(−iτ′) e^{2πiab} e^{πiz²τ′} θ[−b, a](z/τ, τ′) with τ′ = −1/τ.
    const inverted = first.neg().div(second)
    factor = factor.mul(sqrt(inverted.mul(I).neg())).mul(turn(a * b))
    ;[a, b] = [-b, a]
    ;[first, second] = [second, first.neg()]
  }
  return { a, b, factor }
}

/** e^{2πix} for a real number of turns. */
function turn(x: number) {
  return complex(Math.cos(2 * Math.PI * x), Math.sin(2 * Math.PI * x))
}
