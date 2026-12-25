import * as T from 'three-study/webgpu'
import type { Triple } from 'kit/math'
import { copies, thickness, type ItemColor } from './copies.ts'

/** A point and the vector to draw there. */
export type Arrow = readonly [point: Triple, vector: Triple]

export interface ArrowsOptions {
  /** Draw every arrow this long. By default each is as long as its vector. */
  length?: number
  /** What sits at the point: the tail, by default, or the middle of the arrow. */
  anchor?: 'tail' | 'middle'
  /** Radius of the shaft. The head is 2.5 times as wide. */
  radius?: number
  /** One color, or a color for each index in the list. */
  color?: ItemColor
  /** Multiplies the color. Yours to dispose of if you supply it. */
  material?: T.Material
}

// Sizes in units of the shaft's radius.
const HEAD_RADIUS = 2.5
const HEAD_LENGTH = 7
const DOT_RADIUS = 2
/** An arrow shorter than this is drawn smaller in every direction. */
const FULL_LENGTH = 1.5*HEAD_LENGTH

const upright = new T.Vector3(0, 1, 0)

/**
 * Draw a list of arrows. The tip is exactly at the end of the vector. A vector
 * of length zero has no direction, and is drawn as a dot.
 */
export function arrows(list: readonly Arrow[], options: ArrowsOptions = {}) {
  const { length, anchor = 'tail', radius = 0.02, color = 0xff5017 } = options
  if (!(radius > 0)) throw new RangeError('Arrows need a positive radius')
  if (length !== undefined && !(length > 0)) throw new RangeError('Arrows need a positive length')

  const direction = new T.Vector3()
  const tail = new T.Vector3()
  const place = new T.Vector3()
  const turn = new T.Quaternion()
  const size = new T.Vector3()

  function placeArrow([p, v]: Arrow, [shaft, head, ball]: readonly T.Matrix4[]) {
    const magnitude = Math.hypot(...v)
    const drawn = magnitude === 0 ? 0 : length ?? magnitude
    // The ball rounds the end of the shaft. For a zero vector it is all there is.
    const r = radius*Math.min(1, drawn/(FULL_LENGTH*radius))
    const ballRadius = magnitude === 0 ? DOT_RADIUS*radius : r

    direction.set(v[0]/magnitude, v[1]/magnitude, v[2]/magnitude)
    if (magnitude === 0) direction.copy(upright)
    turn.setFromUnitVectors(upright, direction)
    tail.set(...p)
    if (anchor === 'middle') tail.addScaledVector(direction, -drawn/2)

    const shaftLength = drawn - HEAD_LENGTH*r
    shaft!.compose(tail, turn, size.set(thickness(r), thickness(shaftLength), thickness(r)))
    place.copy(tail).addScaledVector(direction, shaftLength)
    size.set(thickness(HEAD_RADIUS*r), thickness(HEAD_LENGTH*r), thickness(HEAD_RADIUS*r))
    head!.compose(place, turn, size)
    ball!.compose(tail, turn, size.setScalar(thickness(ballRadius)))
  }

  return copies(list, {
    noun: 'Arrow',
    // Each stands on the origin and points up.
    shapes: [
      new T.CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, 0.5, 0),
      new T.ConeGeometry(1, 1, 16).translate(0, 0.5, 0),
      new T.SphereGeometry(1, 10, 6),
    ],
    place: placeArrow,
    color,
    material: options.material ?? new T.MeshPhysicalNodeMaterial({ roughness: 0.35, clearcoat: 0.3 }),
    ownsMaterial: !options.material,
  })
}
