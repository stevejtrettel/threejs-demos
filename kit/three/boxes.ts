import * as T from 'three-study/webgpu'
import { mix, uv, vec3 } from 'three-study/tsl'
import type { Triple } from 'kit/math'
import { copies, thickness, turnTo, type ListOptions } from './copies.ts'
import { defaults, paint } from './paint.ts'
import { gridInk } from './sheet.ts'

/** Two opposite corners, in either order. The sides are parallel to the axes. */
export type Box = readonly [corner: Triple, opposite: Triple]

/** The centers of the two faces, and the radius. */
export type Disk = readonly [face: Triple, opposite: Triple, radius: number]

/** Draw a list of boxes: the bars of a sum, slabs or cells of a grid. */
export function boxes(list: readonly (Box | null)[], options: ListOptions = {}) {
  return copies(list, {
    standard: defaults.surface,
    finish: outlined,
    ...options,
    noun: 'Box',
    shapes: [new T.BoxGeometry(1, 1, 1)],
    place: placeBox,
  })
}

function placeBox([p, q]: Box, [matrix]: readonly T.Matrix4[]) {
  const side = (i: 0 | 1 | 2) => thickness(Math.abs(q[i] - p[i]))
  const middle = (i: 0 | 1 | 2) => (p[i] + q[i]) / 2
  matrix!.makeScale(side(0), side(1), side(2)).setPosition(middle(0), middle(1), middle(2))
}

/** Darken the edges, which tell neighbors of the same height apart. The lines
 * fade when the faces are only a few pixels wide. */
function outlined() {
  const material = paint()
  material.colorNode = mix(vec3(1), vec3(0.2), gridInk(uv()))
  return material
}

/** Draw a list of solid disks, such as the slices of a solid of revolution.
 * They may face in any direction. */
export function disks(list: readonly (Disk | null)[], options: ListOptions = {}) {
  return copies(list, {
    standard: defaults.surface,
    ...options,
    noun: 'Disk',
    shapes: [new T.CylinderGeometry(1, 1, 1, 64)],
    place: placeDisk,
  })
}

const axis = new T.Vector3()
const middle = new T.Vector3()
const turn = new T.Quaternion()
const size = new T.Vector3()

function placeDisk([p, q, radius]: Disk, [matrix]: readonly T.Matrix4[], k: number) {
  axis.set(q[0] - p[0], q[1] - p[1], q[2] - p[2])
  const length = axis.length()
  if (length === 0)
    throw new RangeError(`Disk ${k} needs two different faces, received (${p}) twice`)
  if (radius < 0)
    throw new RangeError(`Disk ${k} needs a radius that is not negative, received ${radius}`)
  middle.set(...p).addScaledVector(axis, 0.5)
  turnTo(axis.divideScalar(length), turn)
  matrix!.compose(middle, turn, size.set(thickness(radius), length, thickness(radius)))
}
