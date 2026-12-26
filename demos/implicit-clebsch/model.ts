import { scalar, space } from 'kit/math/functions'
import { implicitSurface } from 'kit/math/implicit'
import { drawing } from '../_shared/implicit/draw.ts'

const xyz = space('position', 3)

// 270 Σx³ − (189 s + 72) Σx² + 54 xyz + 63 s² − 9 s + 1 with s = x + y + z.
const F = scalar(xyz, (x, y, z) => {
  const s = x.add(y).add(z)
  const squares = x.square().add(y.square()).add(z.square())
  const cubes = x.square().mul(x).add(y.square().mul(y)).add(z.square().mul(z))
  return cubes
    .mul(270)
    .sub(s.mul(189).add(72).mul(squares))
    .add(x.mul(y).mul(z).mul(54))
    .add(s.square().mul(63))
    .sub(s.mul(9))
    .add(1)
})
const ball = scalar(xyz, (x, y, z) =>
  x
    .square()
    .add(y.square())
    .add(z.square())
    .sub(1.2 ** 2),
)

export function clebsch(spacing: number) {
  const surface = implicitSurface(F, { inside: ball })
  const atlas = surface.grow([[0, 0, -1 / 3]], { spacing })
  // A smooth function of K alone: 1 where K = 0 and near 0 at the tight necks.
  const tone = (i: number) =>
    1 / (1 + Math.sqrt(Math.abs(surface.curvature(atlas.charts[i]!.point).gauss) / 2))
  return drawing(atlas, atlas.mesh(), tone)
}
