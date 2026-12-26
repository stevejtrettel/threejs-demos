import { angle } from './execute.ts'
import type { Monomials } from './monomials.ts'

// Arithmetic of truncated power series. Each function writes the coefficients
// of z, lowest degree first, from those of x and y. Comparing the coefficients
// of hᵅ in an identity such as z y = x gives the next one from earlier ones.
//
// The sums run over α = β + γ with β ≠ 0. The term with β = 0 is written out,
// because it is where the unknown coefficient appears. For exp, log and the
// trigonometric functions the identity uses the Euler derivative E = Σ hᵢ ∂/∂hᵢ,
// which obeys the product and chain rules, and multiplies hᵅ by its degree |α|.

/** Coefficients in the order of the monomials. The value comes first. */
type Series = Float64Array

export function add(z: Series, x: Series, y: Series) {
  for (let j = 0; j < z.length; j++) z[j] = x[j]! + y[j]!
}

export function sub(z: Series, x: Series, y: Series) {
  for (let j = 0; j < z.length; j++) z[j] = x[j]! - y[j]!
}

/** z = x y. */
export function mul(z: Series, x: Series, y: Series, M: Monomials) {
  const { left, right, offsets } = M
  z[0] = x[0]! * y[0]!
  for (let j = 1; j < z.length; j++) {
    let sum = 0
    for (let p = offsets[j]!; p < offsets[j + 1]!; p++) {
      sum += x[left[p]!]! * y[right[p]!]!
    }
    z[j] = sum + x[0]! * y[j]!
  }
}

/** z = x / y, from y z = x. */
export function div(z: Series, x: Series, y: Series, M: Monomials) {
  const { left, right, offsets } = M
  z[0] = x[0]! / y[0]!
  for (let j = 1; j < z.length; j++) {
    let known = 0
    for (let p = offsets[j]!; p < offsets[j + 1]!; p++) {
      known += y[left[p]!]! * z[right[p]!]!
    }
    z[j] = (x[j]! - known) / y[0]!
  }
}

/** z = √x, from z z = x. */
export function sqrt(z: Series, x: Series, M: Monomials) {
  const { left, right, offsets } = M
  z[0] = Math.sqrt(x[0]!)
  for (let j = 1; j < z.length; j++) {
    let known = 0
    for (let p = offsets[j]!; p < offsets[j + 1]!; p++) {
      const gamma = right[p]!
      // The unknown also appears where γ = 0, hence the 2 z₀ below.
      if (gamma !== 0) known += z[left[p]!]! * z[gamma]!
    }
    z[j] = (x[j]! - known) / (2 * z[0]!)
  }
}

/** z = exp x, from E z = z E x. */
export function exp(z: Series, x: Series, M: Monomials) {
  const { left, right, offsets, degree } = M
  z[0] = Math.exp(x[0]!)
  for (let j = 1; j < z.length; j++) {
    let sum = 0
    for (let p = offsets[j]!; p < offsets[j + 1]!; p++) {
      const beta = left[p]!
      sum += degree[beta]! * x[beta]! * z[right[p]!]!
    }
    z[j] = sum / degree[j]!
  }
}

/** z = log x, from x E z = E x. */
export function log(z: Series, x: Series, M: Monomials) {
  const { left, right, offsets, degree } = M
  z[0] = Math.log(x[0]!)
  for (let j = 1; j < z.length; j++) {
    let known = 0
    for (let p = offsets[j]!; p < offsets[j + 1]!; p++) {
      const gamma = right[p]!
      known += x[left[p]!]! * degree[gamma]! * z[gamma]!
    }
    z[j] = (x[j]! - known / degree[j]!) / x[0]!
  }
}

/** z = sin x and w = cos x. */
export function sin(z: Series, w: Series, x: Series, M: Monomials) {
  z[0] = Math.sin(x[0]!)
  w[0] = Math.cos(x[0]!)
  oscillation(z, w, x, M)
}

/** z = cos x and w = −sin x. */
export function cos(z: Series, w: Series, x: Series, M: Monomials) {
  z[0] = Math.cos(x[0]!)
  w[0] = -Math.sin(x[0]!)
  oscillation(z, w, x, M)
}

// Both pairs obey E z = w E x and E w = −z E x, from different values.
function oscillation(z: Series, w: Series, x: Series, M: Monomials) {
  const { left, right, offsets, degree } = M
  for (let j = 1; j < z.length; j++) {
    let dz = 0
    let dw = 0
    for (let p = offsets[j]!; p < offsets[j + 1]!; p++) {
      const beta = left[p]!
      const gamma = right[p]!
      const dx = degree[beta]! * x[beta]!
      dz += dx * w[gamma]!
      dw -= dx * z[gamma]!
    }
    z[j] = dz / degree[j]!
    w[j] = dw / degree[j]!
  }
}

/** z = atan2(y, x), from s E z = x E y − y E x with s = x² + y². */
export function atan2(z: Series, s: Series, y: Series, x: Series, M: Monomials) {
  const { left, right, offsets, degree } = M
  z[0] = angle(y[0]!, x[0]!)
  s[0] = y[0]! * y[0]! + x[0]! * x[0]!
  // An infinite radius would divide every coefficient to a false zero.
  if (z.length > 1 && s[0] === Infinity) throw new RangeError('Nonfinite Taylor coefficient')
  for (let j = 1; j < z.length; j++) {
    let dz = 0
    let squares = 0
    for (let p = offsets[j]!; p < offsets[j + 1]!; p++) {
      const beta = left[p]!
      const gamma = right[p]!
      dz += degree[beta]! * (x[gamma]! * y[beta]! - y[gamma]! * x[beta]!)
      // The term with γ = 0 contains the unknown.
      if (gamma !== 0) dz -= s[gamma]! * degree[beta]! * z[beta]!
      squares += y[beta]! * y[gamma]! + x[beta]! * x[gamma]!
    }
    s[j] = squares + y[0]! * y[j]! + x[0]! * x[j]!
    z[j] = dz / (degree[j]! * s[0]!)
  }
}
