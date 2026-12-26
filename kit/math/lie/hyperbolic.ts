import type { Triple } from '../domain.ts'
import { complex, type Complex } from '../complex/complex.ts'
import { homogeneous, infinity, ratio, type SpherePoint } from '../complex/sphere.ts'
import { riemannSphere } from './mobius.ts'
import { checkSL2C, type SL2C } from './sl2c.ts'
import { checkSL2R, SL2R } from './sl2r.ts'

// The curvature is -1 in every model. The boundary of the plane is included in
// the actions and coordinate changes, so they also move ideal points. Distances
// use sinh(distance/2), which stays accurate for nearby points.

/** z ↦ (az + b)/(cz + d) for Im z ≥ 0 or z = infinity. */
function actOnHalfPlane(g: SL2R, p: SpherePoint): SpherePoint {
  checkSL2R(g)
  checkHalfPlane(p)
  const [[a, b], [c, d]] = g
  const [w, z] = homogeneous(p)
  const denominator = w.mul(c).add(z.mul(d))
  const image = ratio(w.mul(a).add(z.mul(b)), denominator)
  if (p === infinity || image === infinity) return image
  // The formula Im gp = Im p / |cp + d|² keeps the image on the right side of the
  // boundary. Here p = w/z with z real, so |cp + d| = |denominator| / z.
  const size = denominator.abs() / z.re
  return complex(image.re, p.im / size / size)
}

function checkHalfPlane(p: SpherePoint): void {
  if (p !== infinity && !(p.im >= 0)) {
    throw new RangeError(`Expected a point with y ≥ 0, received (${p.re}, ${p.im})`)
  }
}

function halfPlaneDistance(p: SpherePoint, q: SpherePoint): number {
  if (p === infinity || q === infinity || !(p.im > 0 && q.im > 0)) {
    throw new RangeError('Expected finite points with y > 0')
  }
  return 2 * Math.asinh(p.sub(q).abs() / (2 * Math.sqrt(p.im) * Math.sqrt(q.im)))
}

/** The Cayley transform w = (z - i)/(z + i), taking i to 0 and infinity to 1. */
function toDisk(p: SpherePoint): Complex {
  checkHalfPlane(p)
  if (p === infinity) return complex(1)
  return complex(p.re, p.im - 1).div(complex(p.re, p.im + 1))
}

/** The fixed points in the closed half-plane: one inside if g is elliptic,
 * otherwise one or two on the boundary, and none if g is ±1. */
function fixedPoints(g: SL2R): SpherePoint[] {
  return riemannSphere.fixedPoints(SL2R.toSL2C(g)).filter(p => p === infinity || p.im >= 0)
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
  const alpha = complex((a + d) / 2, (b - c) / 2)
  const beta = complex((a - d) / 2, -(b + c) / 2)
  const image = alpha.mul(w).add(beta).div(beta.conj().mul(w).add(alpha.conj()))
  // Rounding can push a boundary point outside.
  const size = image.abs()
  return size > 1 ? image.mul(1 / size) : image
}

function checkDisk(w: Complex): void {
  if (!(w.abs() <= 1 + 1e-9))
    throw new RangeError(`Expected a point with |w| ≤ 1, received (${w.re}, ${w.im})`)
}

function diskDistance(z: Complex, w: Complex): number {
  const p = 1 - z.abs()
  const q = 1 - w.abs()
  if (!(p > 0 && q > 0)) throw new RangeError('Expected points with |w| < 1')
  // 1 - |z|² = p (2 - p)
  return 2 * Math.asinh(z.sub(w).abs() / Math.sqrt(p * (2 - p) * q * (2 - q)))
}

/** The inverse Cayley transform z = i(1 + w)/(1 - w). */
function toHalfPlane(w: Complex): SpherePoint {
  checkDisk(w)
  const size = complex(1).sub(w).abs()
  if (size === 0) return infinity
  const x = (-2 * w.im) / size / size
  // This overflows for boundary points within about 10⁻³⁰⁸ of 1.
  if (!Number.isFinite(x)) return infinity
  const height = Math.max(0, (1 - w.abs()) * (1 + w.abs()))
  return complex(x, height / size / size)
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
  const z = complex(p[0], p[1])
  const t = p[2]
  const numerator = a.mul(z).add(b)
  const denominator = c.mul(z).add(d)
  // Dividing every factor by the root of |cz + d|² + |c|²t² before multiplying
  // keeps very large and very small heights in range.
  const size = Math.hypot(denominator.abs(), c.abs() * t)
  const s = t / size
  const horizontal = numerator.div(size).mul(denominator.div(size).conj())
  const { re, im } = horizontal.add(a.mul(s).mul(c.mul(s).conj()))
  return [re, im, s / size]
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
