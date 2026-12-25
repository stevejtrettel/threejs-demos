import type { Triple } from '../domain.ts'
import { dot } from '../lie/triple.ts'
import { diffuse, facet, fresnel, reflect, refract } from './optics.ts'
import type { Random } from './random.ts'

/** Light reaching a surface. */
export interface Arrival {
  readonly point: Triple
  readonly direction: Triple
  /** The unit normal on the side the light comes from. */
  readonly normal: Triple
  /** Whether the light is outside the body, about to enter. */
  readonly entering: boolean
}

/** What a surface does with light: the direction it leaves in, or undefined if
 * it is absorbed. A direction on the far side of the normal crosses the surface. */
export type SurfaceLaw = (arrival: Arrival, random: Random) => Triple | undefined

export const absorb: SurfaceLaw = () => undefined

/** Light goes straight through. Use it around a cloudy medium. */
export const clear: SurfaceLaw = ({ direction }) => direction

/** Diffuse scattering, the same from wherever the light came. */
export const matte: SurfaceLaw = ({ normal }, random) => diffuse(normal, random)

/** Reflection to the side of the normal. When a ray skims a surface, rounding can
 * make it seem to be leaving already. Reflecting it would send it through. */
function bounce(direction: Triple, normal: Triple) {
  return dot(direction, normal) < 0 ? reflect(direction, normal) : direction
}

/** A perfect mirror, or one made of many small facets. See facet for roughness. */
export function mirror(roughness = 0): SurfaceLaw {
  if (roughness === 0) return ({ direction, normal }) => bounce(direction, normal)
  return ({ direction, normal }, random) => {
    for (;;) {
      const next = bounce(direction, facet(direction, normal, roughness, random))
      // Into the surface: it would meet another facet, so take another.
      if (dot(next, normal) >= 0) return next
    }
  }
}

/** A clear body with a refractive index relative to its surroundings. Each ray
 * is reflected or refracted, with the probability given by Fresnel. */
export function glass(index: number, roughness = 0): SurfaceLaw {
  return ({ direction, normal, entering }, random) => {
    const from = entering ? 1 : index
    const to = entering ? index : 1
    for (;;) {
      const n = roughness === 0 ? normal : facet(direction, normal, roughness, random)
      const reflects = random() < fresnel(direction, n, from, to)
      const next = reflects ? bounce(direction, n) : refract(direction, n, from, to)!
      const height = dot(next, normal)
      if (roughness === 0 || (reflects ? height >= 0 : height <= 0)) return next
    }
  }
}
