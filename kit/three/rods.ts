import * as T from 'three-study/webgpu'
import type { Triple } from 'kit/math'
import { copies, thickness, turnTo, type ItemColor, type ListOptions } from './copies.ts'
import { defaults } from './paint.ts'

export interface RodsOptions extends ListOptions {
  /** Radius of the rods. */
  radius?: number
  /** Radius of the balls at the points. Defaults to the radius of the rods. */
  joint?: number
  /** One color, or a color for each path. */
  color?: ItemColor
}

/** Points to join in order. A point that is null lifts the pen, and so does a
 * path that is null. */
export type RodPath = readonly (Triple | null)[]
type Paths = readonly (RodPath | null)[]

/** A point of a path, and the rod that ends there if one does. */
interface Joint {
  readonly from: Triple | null
  readonly to: Triple
  readonly path: number
  /** The number of points before it on its path. */
  readonly layer: number
}

const along = new T.Vector3()
const middle = new T.Vector3()
const turn = new T.Quaternion()
const size = new T.Vector3()

/**
 * Draw polygonal paths as straight rods with balls at their points. However many
 * paths there are, this takes two draw calls. Repeated points are allowed.
 */
export function rods(paths: Paths, options: RodsOptions = {}) {
  const { radius = 0.025, joint = radius, material } = options
  if (!(radius > 0 && joint > 0)) throw new RangeError('Rods and joints need a positive radius')
  let color: ItemColor = options.color ?? (material ? 'white' : defaults.line)
  let joints = inLayers(paths)
  let shown = Infinity

  function place({ from, to, layer }: Joint, [bar, ball]: readonly T.Matrix4[]) {
    // The last rod shown may be only partly grown.
    const part = layer === Math.ceil(shown) && shown % 1 > 0 ? shown % 1 : 1
    const start = from ?? to
    along.set(to[0] - start[0], to[1] - start[1], to[2] - start[2]).multiplyScalar(part)
    middle.set(...start).add(along)
    ball!.makeScale(joint, joint, joint).setPosition(middle)
    middle.addScaledVector(along, -0.5)
    const length = along.length()
    if (length > 0) turnTo(along.divideScalar(length), turn)
    bar!.compose(middle, turn, size.set(radius, thickness(length), radius))
  }

  const colorOf = (k: number) => (typeof color === 'function' ? color(joints[k]!.path) : color)
  const drawing = copies(joints, {
    standard: defaults.line,
    noun: 'The rod or joint',
    shapes: [new T.CylinderGeometry(1, 1, 1, 12, 1, true), new T.SphereGeometry(1, 16, 12)],
    has: ({ from }, shape) => shape === 1 || from !== null,
    number: ({ path }) => path,
    place,
    color: colorOf,
    ...(material && { material }),
  })

  const layerStart = (layer: number) => {
    const k = joints.findIndex(joint => joint.layer >= layer)
    return k < 0 ? joints.length : k
  }

  /** Draw only the first n rods of each path. If n is not whole, the last rod
   * is partly grown. */
  function showFirst(n: number) {
    if (!(n >= 0)) throw new RangeError('Expected a number of rods')
    const growing = [shown, n].filter(n => n % 1 > 0).map(Math.ceil)
    shown = n
    for (const layer of growing) drawing.replace(layerStart(layer), layerStart(layer + 1))
    drawing.limit(layerStart(Math.ceil(n) + 1))
  }

  const updateJoints = drawing.update
  /** Draw other paths instead. The part shown stays the same. */
  function update(next: Paths, changes: { color?: ItemColor } = {}) {
    const before = { joints, color }
    joints = inLayers(next)
    color = changes.color ?? color
    try {
      updateJoints(joints)
    } catch (error) {
      ;({ joints, color } = before)
      throw error
    }
    showFirst(shown)
  }
  return Object.assign(drawing, { update, showFirst })
}

/** The points of all the paths: every first point, then every second one, and so
 * on. Drawing the first part of each path is then a matter of drawing fewer. */
function inLayers(paths: Paths): Joint[] {
  const longest = paths.reduce((most, path) => Math.max(most, path?.length ?? 0), 0)
  const joints: Joint[] = []
  for (let layer = 0; layer < longest; layer++) {
    paths.forEach((points, path) => {
      const to = points?.[layer]
      if (to && !to.every(x => Number.isFinite(Math.fround(x))))
        throw new RangeError(`Point ${layer} of rod ${path} cannot be drawn: ${to}`)
      if (to) joints.push({ from: points[layer - 1] ?? null, to, path, layer })
    })
  }
  return joints
}
