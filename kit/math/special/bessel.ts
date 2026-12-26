import { checkOrder, finite } from './orders.ts'

/** Beyond this the Hankel expansion of J₀ and J₁ reaches double precision. */
const FAR = 25

/**
 * The Bessel function J_n(x) of the first kind, for an integer n and real x.
 *
 * Every method rests on J_{k−1}(x) + J_{k+1}(x) = (2k/x) J_k(x), DLMF 10.6.1.
 * Running it upward is stable while k < x. Beyond that J_k decays, rounding
 * errors grow like Y_k, and it must run downward.
 */
export function besselJ(n: number, x: number): number {
  checkOrder('Bessel order', n, -Number.MAX_SAFE_INTEGER)
  finite(x, 'besselJ', n, x)
  // J₋ₙ(x) = Jₙ(−x) = (−1)ⁿ Jₙ(x).
  if (n < 0) return besselJ(-n, -x)
  if (x < 0) return n % 2 === 0 ? besselJ(n, -x) : -besselJ(n, -x)

  if (x < 1e-8) return leadingTerm(n, x)
  if (x >= FAR && n <= x) return upward(n, x)
  return downward(n, x)
}

// (x/2)ⁿ/n!. The next term of the series is smaller by x²/4(n+1).
function leadingTerm(n: number, x: number) {
  let term = 1
  for (let k = 1; k <= n && term > 0; k++) term *= x / (2 * k)
  return term
}

function upward(n: number, x: number) {
  let previous = hankel(0, x)
  if (n === 0) return previous
  let current = hankel(1, x)
  for (let k = 1; k < n; k++) {
    const next = ((2 * k) / x) * current - previous
    previous = current
    current = next
  }
  return current
}

/**
 * Miller's algorithm, DLMF §3.6(iii). Start well above both n and x, where
 * J_k is negligible, with an arbitrary scale. Fix the scale at the end using
 * J₀² + 2(J₁² + J₂² + …) = 1, DLMF 10.23.3, whose terms cannot cancel.
 */
function downward(n: number, x: number) {
  let above = 0
  let current = 1
  let wanted = 0
  let squares = 0
  for (let k = startingOrder(Math.max(n, x)); k > 0; k--) {
    if (k === n) wanted = current
    squares += 2 * current * current
    const below = ((2 * k) / x) * current - above
    above = current
    current = below
    if (Math.abs(current) > 1e100) {
      above *= 1e-100
      current *= 1e-100
      wanted *= 1e-100
      squares *= 1e-200
    }
  }
  if (n === 0) wanted = current
  return wanted / Math.sqrt(squares + current * current)
}

// Past order m ≥ x the values J_k(x) fall off on the scale (m/2)^(1/3) of the
// Airy function in the transition region, DLMF §10.19(iii). Ten of those
// lengths put the neglected tail below double precision.
export function startingOrder(m: number) {
  return Math.ceil(m + 10 * Math.cbrt(m) + 20)
}

// DLMF 10.17.3 for orders 0 and 1. The terms a_k(ν)/xᵏ are summed until they
// stop mattering, long before they begin to grow at k ≈ 2x.
function hankel(order: 0 | 1, x: number) {
  const mu = 4 * order * order
  let term = 1
  let even = 1
  let odd = 0
  for (let k = 1; Math.abs(term) > 1e-17; k++) {
    term *= (mu - (2 * k - 1) ** 2) / (8 * k * x)
    const sign = k % 4 < 2 ? 1 : -1
    if (k % 2 === 0) even += sign * term
    else odd += sign * term
  }
  // cos and sin of ω = x − νπ/2 − π/4, expanded so that a large x is reduced
  // exactly by Math.sin and Math.cos rather than rounded in a subtraction.
  const c = Math.cos(x)
  const s = Math.sin(x)
  const cosine = order === 0 ? c + s : s - c
  const sine = order === 0 ? s - c : -(s + c)
  return (even * cosine - odd * sine) / Math.sqrt(Math.PI * x)
}
