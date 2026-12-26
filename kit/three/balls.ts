import * as T from 'three-study/webgpu'
import { coordinates, type Triple } from 'kit/math'
import type { SU2 } from 'kit/math/lie'
import { copies, type ListOptions } from './copies.ts'
import { drawing } from './mesh.ts'
import { defaults, paint, recolor } from './paint.ts'

export interface BallsOptions extends ListOptions {
  radius?: number
}

/** Draw a list of small balls, all of one size. */
export function balls(centers: readonly (Triple | null)[], options: BallsOptions = {}) {
  const { radius = 0.05 } = options
  if (!(radius > 0)) throw new RangeError('Balls need a positive radius')
  return copies(centers, {
    standard: defaults.line,
    ...options,
    noun: 'Ball',
    shapes: [new T.SphereGeometry(1, 32, 20)],
    place: (center, [matrix]) => matrix!.makeScale(radius, radius, radius).setPosition(...center),
  })
}

export interface BallOptions {
  radius?: number
  color?: T.ColorRepresentation
  /** Yours to dispose of. It has its own color. */
  material?: T.Material
  /** Turns the pattern of the material, as a unit quaternion [w, x, y, z]. */
  turn?: SU2
}

/** One smooth ball, large enough to look at closely. `update` moves it, and may
 * also change its radius and turn. */
export function ball(center: Triple, options: BallOptions = {}) {
  const { color = defaults.line, material } = options
  const mesh = drawing(new T.SphereGeometry(1, 96, 64), material ?? paint(color), !material)
  let { radius = 0.05, turn = [1, 0, 0, 0] } = options

  function update(center: Triple, changes: Omit<BallOptions, 'material'> = {}) {
    const next = { radius, turn, ...changes }
    if (!(next.radius > 0 && Number.isFinite(next.radius)))
      throw new RangeError(`A ball needs a positive radius, received ${next.radius}`)
    if (!(Math.abs(Math.hypot(...next.turn) - 1) < 1e-6))
      throw new RangeError(`A ball turns by a unit quaternion, received (${next.turn})`)
    if (!coordinates(center).every(Number.isFinite))
      throw new RangeError(`Ball cannot be drawn: (${center})`)
    ;({ radius, turn } = next)
    const [w, x, y, z] = turn
    mesh.position.set(...center)
    mesh.scale.setScalar(radius)
    mesh.quaternion.set(x, y, z, w)
    recolor(mesh, changes.color)
  }
  update(center)
  return Object.assign(mesh, { update })
}
