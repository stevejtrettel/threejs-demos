// Lawson's Möbius strip in the 3-sphere, after World/worlds/topology/sudaneseMobius.
import { chart } from 'kit/math'
import { formula, space, surfaceFromFormula } from 'kit/math/functions'
import { project, turn } from '../_shared/studies/three-sphere.ts'

const across = space('across and around', 2)
const xyz = space('space', 3)

// One half twist can run the full half circle, where its edge is a great
// circle. More half twists would cross themselves there, so those strips stop
// on the Clifford torus, where the edge is a (2, k) torus knot.
const around = [0, 2 * Math.PI] as const
const wide = chart([-Math.PI / 2, Math.PI / 2], around)
const narrow = chart([-Math.PI / 4, Math.PI / 4], around)

/** The great circle at angle v swings k half turns as v goes once around. */
export function strip(halfTwists: number, angle: number, reach = 20) {
  return surfaceFromFormula(
    halfTwists === 1 ? wide : narrow,
    formula(across, xyz, (u, v) => {
      const swing = v.mul(halfTwists / 2)
      const [x, y, z, w] = turn(
        [
          u.cos().mul(v.cos()),
          u.cos().mul(v.sin()),
          u.sin().mul(swing.cos()),
          u.sin().mul(swing.sin()),
        ],
        angle,
        2 * angle,
        0,
      )
      return project(x, [y, z, w], reach)
    }),
  )
}
