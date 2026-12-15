import { complexFamily, monodromy, type ComplexBranch } from 'kit/math/continuation'
import { space, type Jet } from 'kit/math/functions'

const F = complexFamily(space('z', 2), space('w', 2), (z, w) => z.pow(3).sub(z.mul(3)).sub(w))
const seed = F.branch([0, 0], [0, 0])
const loop = [
  [0, 0],
  [-2, 1],
  [-3, 0],
  [-2, -1],
  [0, 0],
]
const lift = seed.transport(loop)
if (lift.complete) {
  const end: ComplexBranch = lift.arrival
  end.jet(4)
} else {
  // @ts-expect-error A partial lift has no endpoint branch.
  lift.arrival.jet(4)
}
export const result: Jet = monodromy(seed, [loop]).route([0]).arrival(0).jet(3)
// @ts-expect-error Only holomorphic expressions support this jet expansion.
complexFamily(space('x', 2), space('y', 2), (z, w) => z.conjugate().sub(w))
// @ts-expect-error A single complex variable requires a coordinate pair.
complexFamily(space('x', 1), space('w', 2), (z, w) => z.sub(w))
