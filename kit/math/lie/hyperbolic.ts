import type { Triple } from '../domain.ts'
import { abs, add, type Complex, divide, infinity, isInfinite, mul, scale, sub } from './complex.ts'
import { riemannSphere } from './mobius.ts'
import { checkSL2C, type SL2C } from './sl2c.ts'
import { checkSL2R, SL2R } from './sl2r.ts'

// The curvature is -1 in every model. The boundary of the plane is included in
// the actions and coordinate changes, so they also move ideal points. Distances
// use sinh(distance/2), which stays accurate for nearby points.

/** z ↦ (az + b)/(cz + d) for Im z ≥ 0 or z = infinity. */
function actOnHalfPlane(g: SL2R, z: Complex): Complex {
  checkSL2R(g)
  checkHalfPlane(z)
  const [[a, b], [c, d]] = g
  if (isInfinite(z)) return divide([a, 0], [c, 0])
  const denominator: Complex = [c * z[0] + d, c * z[1]]
  const image = divide([a * z[0] + b, a * z[1]], denominator)
  if (isInfinite(image)) return infinity
  // The formula Im gz = Im z / |cz + d|² keeps the image on the right side of the boundary.
  const size = abs(denominator)
  return [image[0], z[1] / size / size]
}

function checkHalfPlane(z: Complex): void {
  if (!(z[1] >= 0) || Number.isNaN(z[0])) {
    throw new RangeError(`Expected a point with y ≥ 0, received (${z})`)
  }
}

function halfPlaneDistance(z: Complex, w: Complex): number {
  if (!(z[1] > 0 && w[1] > 0) || ![...z, ...w].every(Number.isFinite)) {
    throw new RangeError('Expected finite points with y > 0')
  }
  return 2 * Math.asinh(abs(sub(z, w)) / (2 * Math.sqrt(z[1]) * Math.sqrt(w[1])))
}

/** The Cayley transform w = (z - i)/(z + i), taking i to 0 and infinity to 1. */
function toDisk(z: Complex): Complex {
  checkHalfPlane(z)
  if (isInfinite(z)) return [1, 0]
  return divide([z[0], z[1] - 1], [z[0], z[1] + 1])
}

/** The fixed points in the closed half-plane: one inside if g is elliptic,
 * otherwise one or two on the boundary, and none if g is ±1. */
function fixedPoints(g: SL2R): Complex[] {
  return riemannSphere.fixedPoints(SL2R.toSL2C(g)).filter(([, y]) => y >= 0)
}

/** The hyperbolic plane as Im z > 0. */
export const halfPlane = {
  act: actOnHalfPlane,
  distance: halfPlaneDistance,
  toDisk,
  fixedPoints,
}

/** The same isometry as halfPlane.act(g, z), in the coordinate w = (z - i)/(z + i).
 * Conjugating g by the Cayley transform gives w ↦ (αw + β)/(β̄w + ᾱ). */
function actOnDisk(g: SL2R, w: Complex): Complex {
  checkSL2R(g)
  checkDisk(w)
  const [[a, b], [c, d]] = g
  const alpha: Complex = [(a + d) / 2, (b - c) / 2]
  const beta: Complex = [(a - d) / 2, -(b + c) / 2]
  const image = divide(add(mul(alpha, w), beta), add(mul(conjugate(beta), w), conjugate(alpha)))
  // Rounding can push a boundary point outside.
  const size = abs(image)
  return size > 1 ? scale(1 / size, image) : image
}

function conjugate([x, y]: Complex): Complex {
  return [x, -y]
}

function checkDisk(w: Complex): void {
  if (!(abs(w) <= 1 + 1e-9)) throw new RangeError(`Expected a point with |w| ≤ 1, received (${w})`)
}

function diskDistance(z: Complex, w: Complex): number {
  const p = 1 - abs(z)
  const q = 1 - abs(w)
  if (!(p > 0 && q > 0)) throw new RangeError('Expected points with |w| < 1')
  // 1 - |z|² = p (2 - p)
  return 2 * Math.asinh(abs(sub(z, w)) / Math.sqrt(p * (2 - p) * q * (2 - q)))
}

/** The inverse Cayley transform z = i(1 + w)/(1 - w). */
function toHalfPlane(w: Complex): Complex {
  checkDisk(w)
  const size = abs(sub([1, 0], w))
  if (size === 0) return infinity
  const height = Math.max(0, (1 - abs(w)) * (1 + abs(w)))
  return [(-2 * w[1]) / size / size, height / size / size]
}

/** The hyperbolic plane as |w| < 1. */
export const disk = { act: actOnDisk, distance: diskDistance, toHalfPlane }

function checkHalfSpace(p: Triple): void {
  if (!(p[2] > 0) || !p.every(Number.isFinite)) {
    throw new RangeError(`Expected a point with t > 0, received (${p})`)
  }
}

/** The isometry of the point (z, t) that extends the Möbius map of the boundary
 * t = 0. Its image is ((az + b)(cz + d)* + ac* t², t) / (|cz + d|² + |c|²t²), where
 * the star is complex conjugation. */
function actOnHalfSpace(g: SL2C, p: Triple): Triple {
  checkSL2C(g)
  checkHalfSpace(p)
  const [[a, b], [c, d]] = g
  const z: Complex = [p[0], p[1]]
  const t = p[2]
  const numerator = add(mul(a, z), b)
  const denominator = add(mul(c, z), d)
  const size = abs(denominator) ** 2 + (abs(c) * t) ** 2
  const [x, y] = add(mul(numerator, conjugate(denominator)), scale(t * t, mul(a, conjugate(c))))
  return [x / size, y / size, t / size]
}

function halfSpaceDistance(p: Triple, q: Triple): number {
  checkHalfSpace(p)
  checkHalfSpace(q)
  const chord = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
  return 2 * Math.asinh(chord / (2 * Math.sqrt(p[2]) * Math.sqrt(q[2])))
}

/** The Poincaré ball, with (0, 0, 1) at the center. The boundary t = 0 goes to the
 * unit sphere by riemannSphere.toSphere. SU(2) acts on the ball by rotations. */
function toBall(p: Triple): Triple {
  checkHalfSpace(p)
  const [x, y, t] = p
  const size = x * x + y * y + (t + 1) ** 2
  return [(2 * x) / size, (2 * y) / size, (x * x + y * y + (t - 1) * (t + 1)) / size]
}

function fromBall(p: Triple): Triple {
  const radius = Math.hypot(...p)
  if (!(radius < 1)) throw new RangeError(`Expected a point with |p| < 1, received (${p})`)
  const [x, y, z] = p
  const size = x * x + y * y + (1 - z) ** 2
  return [(2 * x) / size, (2 * y) / size, ((1 - radius) * (1 + radius)) / size]
}

/** Hyperbolic space as the points (x, y, t) with t > 0, where SL(2,C) acts by
 * isometries. */
export const halfSpace = { act: actOnHalfSpace, distance: halfSpaceDistance, toBall, fromBall }
