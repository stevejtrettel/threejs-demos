import type { Triple } from '../domain.ts'
import { add, dot, scale } from '../lie/triple.ts'
import { aroundAxis, type Random } from './random.ts'
import { checkUnit, unit } from './ray.ts'

// Directions and normals are unit vectors. A direction points the way the light
// travels. The normal may point to either side of the surface.

/** Mirror reflection, d - 2(d·n)n. */
export function reflect(direction: Triple, normal: Triple): Triple {
  checkUnit(direction, normal)
  return unit(add(direction, scale(-2 * dot(direction, normal), normal)))
}

/** Cosine of the angle of refraction, or undefined for total internal reflection. */
function refractedCosine(cosine: number, from: number, to: number) {
  if (!(from > 0 && to > 0 && Number.isFinite(from / to)))
    throw new RangeError('Expected positive refractive indices')
  const sineSquared = (from / to) ** 2 * (1 - cosine * cosine)
  return sineSquared < 1 ? Math.sqrt(1 - sineSquared) : undefined
}

/** Snell's law, from sin θ = to sin θ′, between media with these refractive
 * indices. Undefined when all the light is reflected. */
export function refract(
  direction: Triple,
  normal: Triple,
  from: number,
  to: number,
): Triple | undefined {
  checkUnit(direction, normal)
  const along = dot(direction, normal)
  const cosine = Math.min(1, Math.abs(along))
  const refracted = refractedCosine(cosine, from, to)
  if (refracted === undefined) return undefined
  const ratio = from / to
  const ahead = along < 0 ? -1 : 1
  return unit(add(scale(ratio, direction), scale(ahead * (refracted - ratio * cosine), normal)))
}

/** The share of unpolarized light that is reflected, by Fresnel's formulas. It
 * is the average over the two polarizations, and 1 for total internal reflection. */
export function fresnel(direction: Triple, normal: Triple, from: number, to: number): number {
  checkUnit(direction, normal)
  const cosine = Math.min(1, Math.abs(dot(direction, normal)))
  const refracted = refractedCosine(cosine, from, to)
  if (refracted === undefined) return 1
  const perpendicular = (from * cosine - to * refracted) / (from * cosine + to * refracted)
  const parallel = (to * cosine - from * refracted) / (to * cosine + from * refracted)
  return (perpendicular ** 2 + parallel ** 2) / 2
}

/** A direction leaving a matte surface on the side of the normal. By Lambert's
 * law its density is cos θ / π. */
export function diffuse(normal: Triple, random: Random): Triple {
  checkUnit(normal)
  return aroundAxis(normal, Math.sqrt(1 - random()), random)
}

/**
 * The normal of the facet that a ray meets on a rough surface.
 *
 * A rough surface is made of small flat facets. Its roughness is their median
 * slope: half of them are tilted by an angle of tangent less than the roughness.
 * This is the GGX distribution of Walter et al., Microfacet models for
 * refraction through rough surfaces (2007). A ray sees more of the facets that
 * face it, and the choice here allows for that, by the method of Dupuy and
 * Benyoub, Sampling visible GGX normals with spherical caps (2023).
 *
 * The normal must be on the side the ray comes from. */
export function facet(
  direction: Triple,
  normal: Triple,
  roughness: number,
  random: Random,
): Triple {
  if (!(roughness >= 0 && Number.isFinite(roughness)))
    throw new RangeError('Roughness must be at least 0')
  checkUnit(direction, normal)
  // Shrinking the horizontal directions by the roughness makes the facets a hemisphere.
  function shrink(v: Triple) {
    return unit(add(scale(roughness, v), scale((1 - roughness) * dot(v, normal), normal)))
  }
  const toward = shrink(scale(-1, direction))
  const lowest = -dot(toward, normal)
  const cap = aroundAxis(normal, 1 - random() * (1 - lowest), random)
  return shrink(add(cap, toward))
}

/** A new direction after scattering in a cloudy medium. forward is the mean
 * cosine of the angle turned: near 1 light barely turns, at 0 every direction
 * is equally likely, and near -1 it turns back.
 * L. G. Henyey and J. L. Greenstein, Astrophysical Journal 93 (1941). */
export function scatter(direction: Triple, forward: number, random: Random): Triple {
  const g = forward
  if (!(Math.abs(g) < 1)) throw new RangeError('forward must be between -1 and 1')
  checkUnit(direction)
  const s = 2 * random() - 1
  // The usual inverse divides by g. This is the same function, multiplied out.
  const top = 2 * s + g * (3 + s * s) + 2 * g * g * s + g ** 3 * (s * s - 1)
  return aroundAxis(direction, top / (2 * (1 + g * s) ** 2), random)
}
