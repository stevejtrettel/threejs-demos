// The sphere, the cylinder around it and the flat map, after
// World/worlds/maps/mercatorMap, archimedesMap and equirectangularMap.
import { chart, type Chart } from 'kit/math'
import { formula, space, surfaceFromFormula, type Expr } from 'kit/math/functions'

const lonlat = space('longitude and latitude', 2)
const xyz = space('space', 3)

export interface Projection {
  readonly name: string
  readonly domain: Chart
  /** Height on the cylinder over latitude φ. */
  height(phi: Expr): Expr
}

const allLongitudes = [-Math.PI, Math.PI] as const
const poleToPole = chart(allLongitudes, [-Math.PI / 2, Math.PI / 2])
/** Mercator sends the poles to infinity. At this latitude, about 85°, its
 * height is π, which makes the map a square. */
export const mercatorEdge = 2 * Math.atan(Math.exp(Math.PI)) - Math.PI / 2

export const projections: readonly Projection[] = [
  // log tan(π/4 + φ/2), whose derivative 1/cos φ matches the stretching east to west.
  {
    name: 'Mercator',
    domain: chart(allLongitudes, [-mercatorEdge, mercatorEdge]),
    height: phi => phi.sin().add(1).div(phi.cos()).log(),
  },
  { name: 'Archimedes', domain: poleToPole, height: phi => phi.sin() },
  { name: 'Equirectangular', domain: poleToPole, height: phi => phi },
]

/** Push the sphere out to the cylinder as wrap goes from 0 to 1, then open the
 * cylinder as unroll goes from 0 to 1. Radius and height move separately, so
 * no point is lost on the way. */
export function map({ domain, height }: Projection, wrap: number, unroll: number) {
  return surfaceFromFormula(
    domain,
    formula(lonlat, xyz, (theta, phi) => {
      const radius = phi
        .cos()
        .mul(1 - wrap)
        .add(wrap)
      const y = phi
        .sin()
        .mul(1 - wrap)
        .add(height(phi).mul(wrap))
      // An arc of the same length on a circle of radius 1/bend, touching the front.
      const bend = 1 - unroll
      if (bend < 1e-9) return [radius.mul(theta), y, radius]
      const x = theta.mul(bend).sin().div(bend)
      const depth = theta
        .mul(bend / 2)
        .sin()
        .square()
        .mul(-2 / bend)
        .add(1)
      return [radius.mul(x), y, radius.mul(depth)]
    }),
  )
}
