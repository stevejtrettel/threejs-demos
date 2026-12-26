import { scalar, space } from 'kit/math/functions'
import { implicitSurface } from 'kit/math/implicit'
import { drawing } from '../_shared/implicit/draw.ts'

const xyz = space('position', 3)
const golden = (1 + Math.sqrt(5)) / 2
const radius = 2.1

// W. Barth, Two projective surfaces with many nodes, 1996. Six planes through
// the origin and a doubled sphere: 4 P₆ = (1 + 2φ)(|p|² − 1)².
const F = scalar(xyz, (x, y, z) => {
  const [a, b, c] = [x.square(), y.square(), z.square()]
  const k = golden ** 2
  const planes = a.mul(k).sub(b).mul(b.mul(k).sub(c)).mul(c.mul(k).sub(a))
  const sphere = a.add(b).add(c).sub(1)
  return planes.mul(4).sub(sphere.square().mul(1 + 2 * golden))
})
const ball = scalar(xyz, (x, y, z) =>
  x
    .square()
    .add(y.square())
    .add(z.square())
    .sub(radius ** 2),
)

export function barth(spacing: number) {
  const surface = implicitSurface(F, { inside: ball })
  const side = [-radius, radius] as const
  // Growth stops at every node, so each piece needs its own seed.
  const seeds = surface.scan([side, side, side], 30)
  const atlas = surface.grow(seeds, { spacing, finest: 0.008 })
  const distance = (i: number) => Math.hypot(...atlas.charts[i]!.point)
  return drawing(atlas, atlas.mesh(), i => (distance(i) - 0.7) / 1.3, atlas.missed(seeds).length)
}
