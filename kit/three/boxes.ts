import * as T from 'three-study/webgpu'
import { mix, uv, vec3 } from 'three-study/tsl'
import type { Triple } from 'kit/math'
import { copies, thickness, type ItemColor } from './copies.ts'
import { gridInk } from './sheet.ts'

/** Two opposite corners, in either order. The sides are parallel to the axes. */
export type Box = readonly [corner: Triple, opposite: Triple]

/** The centers of the two faces, and the radius. */
export type Disk = readonly [face: Triple, opposite: Triple, radius: number]

export interface SolidOptions {
  /** One color, or a color for each index in the list. */
  color?: ItemColor
  /** Multiplies the color. Yours to dispose of if you supply it. */
  material?: T.Material
}

/** Draw a list of boxes: the bars of a sum, slabs or cells of a grid. */
export function boxes(list: readonly Box[], options: SolidOptions = {}) {
  return copies(list, {
    noun: 'Box',
    shapes: [new T.BoxGeometry(1, 1, 1)],
    place: placeBox,
    color: options.color ?? 0x35a5a9,
    material: options.material ?? outlined(),
    ownsMaterial: !options.material,
  })
}

function placeBox([p, q]: Box, [matrix]: readonly T.Matrix4[]) {
  const side = (i: 0 | 1 | 2) => thickness(Math.abs(q[i] - p[i]))
  const middle = (i: 0 | 1 | 2) => (p[i] + q[i])/2
  matrix!.makeScale(side(0), side(1), side(2)).setPosition(middle(0), middle(1), middle(2))
}

/** Darken the edges, which tell neighbors of the same height apart. The lines
 * fade when the faces are only a few pixels wide. */
function outlined() {
  const material = new T.MeshPhysicalNodeMaterial({ roughness: 0.4, clearcoat: 0.2 })
  material.colorNode = mix(vec3(1), vec3(0.2), gridInk(uv()))
  return material
}

/** Draw a list of solid disks, such as the slices of a solid of revolution.
 * They may face in any direction. */
export function disks(list: readonly Disk[], options: SolidOptions = {}) {
  return copies(list, {
    noun: 'Disk',
    shapes: [new T.CylinderGeometry(1, 1, 1, 64)],
    place: placeDisk,
    color: options.color ?? 0x35a5a9,
    material: options.material ?? new T.MeshPhysicalNodeMaterial({ roughness: 0.4, clearcoat: 0.2 }),
    ownsMaterial: !options.material,
  })
}

const upright = new T.Vector3(0, 1, 0)
const axis = new T.Vector3()
const middle = new T.Vector3()
const turn = new T.Quaternion()
const size = new T.Vector3()

function placeDisk([p, q, radius]: Disk, [matrix]: readonly T.Matrix4[]) {
  axis.set(q[0] - p[0], q[1] - p[1], q[2] - p[2])
  const length = axis.length()
  if (length === 0) throw new RangeError(`A disk needs two different faces, received (${p}) twice`)
  if (radius < 0) throw new RangeError(`A disk needs a radius that is not negative, received ${radius}`)
  middle.set(...p).addScaledVector(axis, 0.5)
  turn.setFromUnitVectors(upright, axis.divideScalar(length))
  matrix!.compose(middle, turn, size.set(thickness(radius), length, thickness(radius)))
}
