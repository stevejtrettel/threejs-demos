import type { MeshField, TriangleMesh } from 'kit/mesh-fields'
import type { Triple } from '../math/domain.ts'
import { cutPoints } from './crossing.ts'
import { boundaryChain, unit } from './lines.ts'

export type Scalar = (x: number, y: number, z: number) => number

/** A mesh and the values of a function at its vertices. */
export interface Samples {
  readonly mesh: TriangleMesh
  readonly x: Float64Array
  readonly faces: Uint32Array
  readonly values: Float64Array
}

export function sample(mesh: TriangleMesh, field: MeshField | Scalar): Samples {
  if (typeof field !== 'function' && field.mesh !== mesh)
    throw new TypeError('Field on another mesh')
  const { x, faces } = mesh.geometry()
  const values =
    typeof field !== 'function'
      ? field.coefficients()
      : Float64Array.from({ length: mesh.vertices }, (_, i) =>
          field(x[3 * i]!, x[3 * i + 1]!, x[3 * i + 2]!),
        )
  if (!values.every(Number.isFinite)) throw new RangeError('Nonfinite scalar sample')
  return { mesh, x, faces, values }
}

/** A corner of a clipped face. */
interface Corner {
  /** Which cut point it is. */
  readonly id: number
  /** Where it is in the original face. */
  readonly weights: Triple
  /** Whether it is on the level. */
  readonly on: boolean
}

/**
 * The region where a piecewise linear function is ≤ level, and the part of its
 * boundary on the level.
 *
 * A face that touches the level only along an edge belongs to the boundary from
 * below: the edge counts if the face beneath it is in the region. If both faces
 * are beneath, it cancels. A face that lies in the level is in the region, and
 * is listed in `plateaus`.
 *
 * The triangles of the region are needed for a cut but not for a contour. Without
 * them the many faces far below the level can be passed over.
 */
export function clip({ mesh, faces, values }: Samples, level: number, withTriangles: boolean) {
  if (!Number.isFinite(level)) throw new RangeError('Nonfinite level')
  const { points, vertex, between } = cutPoints(values, level)
  const border = boundaryChain()
  const plateaus: number[] = []
  // Triangle k of the region has corners 3k, 3k + 1, 3k + 2 and lies in face parents[k].
  const corners: Corner[] = []
  const parents: number[] = []

  /** The corners of the part of a face in the region, in order around it. */
  function clippedFace(f: number) {
    const polygon: Corner[] = []
    for (let k = 0; k < 3; k++) {
      const l = (k + 1) % 3
      const i = faces[3 * f + k]!
      const j = faces[3 * f + l]!
      const u = values[i]!
      const v = values[j]!
      if (u <= level) polygon.push({ id: vertex(i), weights: unit[k]!, on: u === level })
      if ((u < level && level < v) || (v < level && level < u)) {
        const id = between(i, j)
        const { a, t } = points[id]!
        const weights: [number, number, number] = [0, 0, 0]
        weights[k] = i === a ? 1 - t : t
        weights[l] = i === a ? t : 1 - t
        polygon.push({ id, weights, on: true })
      }
    }
    return polygon
  }

  for (let f = 0; f < mesh.triangles; f++) {
    const u = values[faces[3 * f]!]!
    const v = values[faces[3 * f + 1]!]!
    const w = values[faces[3 * f + 2]!]!
    const lowest = Math.min(u, v, w)
    const highest = Math.max(u, v, w)
    if (lowest >= level && highest > level) continue
    if (highest < level && !withTriangles) continue
    if (lowest === level) plateaus.push(f)

    const polygon = clippedFace(f)
    for (let k = 0; k < polygon.length; k++) {
      const a = polygon[k]!
      const b = polygon[(k + 1) % polygon.length]!
      if (!a.on || !b.on) continue
      const start = mesh.point(f, a.weights)
      const end = mesh.point(f, b.weights)
      border.add({ a: a.id, b: b.id, start, end })
    }
    if (!withTriangles) continue
    for (let k = 1; k + 1 < polygon.length; k++) {
      parents.push(f)
      corners.push(polygon[0]!, polygon[k]!, polygon[k + 1]!)
    }
  }
  return { points, border: border.segments(), plateaus, corners, parents }
}

export type Clipped = ReturnType<typeof clip>
