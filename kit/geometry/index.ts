import { triangleMesh, type MeshField, type MeshPoint, type TriangleMesh } from 'kit/mesh-fields'
import type { Triple } from '../math/domain.ts'
import { edges, join, unit } from './lines.ts'

export { triangulate } from './grid.ts'
export { boundary } from './lines.ts'
export { triangleMesh, type MeshField, type MeshPoint, type TriangleMesh }

type Scalar = (x: number, y: number, z: number) => number

/** Sample squared distance minus r². The cut interpolates these samples. */
export function insideBall(radius: number, [a, b, c]: Triple = [0, 0, 0]): Scalar {
  if (!(radius > 0) || ![radius, a, b, c].every(Number.isFinite))
    throw new RangeError('Invalid ball')
  return (x, y, z) => (x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2 - radius ** 2
}

interface Corner {
  id: number
  weights: Triple
  on: boolean
}
interface Vertex {
  a: number
  b: number
  t: number
}

// A strict crossing may be much closer to one endpoint than one ulp of
// the full edge. Measure from that end so the small weight survives even
// when the other weight rounds to 1. Break distance ties by scalar value.
function crossing(i: number, j: number, values: Float64Array, level: number): Vertex {
  const u = values[i]!,
    v = values[j]!
  const di = Math.abs(level - u),
    dj = Math.abs(level - v)
  const [a, b] = di < dj || (di === dj && u < v) ? [i, j] : [j, i]
  const near = values[a]!,
    far = values[b]!
  const span = far - near
  const t = Number.isFinite(span)
    ? (level - near) / span
    : (level / 2 - near / 2) / (far / 2 - near / 2)
  if (!(t > 0 && t < 1)) throw new RangeError('Crossing weight outside Float64 precision')
  return { a, b, t }
}

// Compare the winding of a new triangle with its source. Normalize each
// edge separately so a change of coordinate units need not overflow the
// cross product. This checks the stored positions, not just the weights.
function normal(x: Float64Array, i: number, j: number, k: number): Triple {
  function direction(to: number): Triple {
    const a = x[to]! - x[i]!,
      b = x[to + 1]! - x[i + 1]!,
      c = x[to + 2]! - x[i + 2]!
    const scale = Math.max(Math.abs(a), Math.abs(b), Math.abs(c))
    if (!scale) return [0, 0, 0]
    return [a / scale, b / scale, c / scale]
  }
  const [a, b, c] = direction(j),
    [d, e, f] = direction(k)
  return [b * f - c * e, c * d - a * f, a * e - b * d]
}

function clip(mesh: TriangleMesh, field: MeshField | Scalar) {
  if (typeof field !== 'function' && field.mesh !== mesh)
    throw new TypeError('Field on another mesh')
  const { x, faces } = mesh.geometry()
  const values =
    typeof field === 'function'
      ? Float64Array.from({ length: mesh.vertices }, (_, i) =>
          field(x[3 * i]!, x[3 * i + 1]!, x[3 * i + 2]!),
        )
      : field.coefficients()
  if (!values.every(Number.isFinite)) throw new RangeError('Nonfinite scalar sample')

  return function at(level: number, keep: boolean) {
    if (!Number.isFinite(level)) throw new RangeError('Nonfinite level')
    const border = edges(),
      plateaus: number[] = []
    const vertices: Vertex[] = [],
      indices: number[] = [],
      parents: number[] = [],
      weights: Triple[] = []
    const original = new Map<number, number>(),
      crossings = new Map<string, number>()
    function vertex(i: number) {
      let id = original.get(i)
      if (id === undefined) {
        id = vertices.push({ a: i, b: i, t: 0 }) - 1
        original.set(i, id)
      }
      return id
    }
    // Use indices only for incidence. Both faces share one interpolation.
    function cross(i: number, j: number, k: number, l: number): Corner {
      const key = Math.min(i, j) + ':' + Math.max(i, j)
      let id = crossings.get(key)
      if (id === undefined) {
        id = vertices.push(crossing(i, j, values, level)) - 1
        crossings.set(key, id)
      }
      const { a, t } = vertices[id]!
      const w: [number, number, number] = [0, 0, 0]
      w[k] = i === a ? 1 - t : t
      w[l] = i === a ? t : 1 - t
      return { id, weights: w, on: true }
    }
    for (let f = 0; f < mesh.triangles; f++) {
      const offset = 3 * f
      const u = values[faces[offset]!]!,
        v = values[faces[offset + 1]!]!,
        w = values[faces[offset + 2]!]!
      if (
        (Math.min(u, v, w) >= level && Math.max(u, v, w) > level) ||
        (!keep && Math.max(u, v, w) < level)
      )
        continue
      if (u === level && v === level && w === level) plateaus.push(f)
      const polygon: Corner[] = []
      for (let k = 0; k < 3; k++) {
        const l = (k + 1) % 3,
          i = faces[offset + k]!,
          j = faces[offset + l]!
        const a = values[i]!,
          b = values[j]!
        if (a <= level) polygon.push({ id: vertex(i), weights: unit[k]!, on: a === level })
        if ((a < level && b > level) || (a > level && b < level)) polygon.push(cross(i, j, k, l))
      }
      if (polygon.length < 3) continue
      for (let k = 0; k < polygon.length; k++) {
        const a = polygon[k]!,
          b = polygon[(k + 1) % polygon.length]!
        if (a.on && b.on)
          border.add({
            a: a.id,
            b: b.id,
            start: mesh.point(f, a.weights),
            end: mesh.point(f, b.weights),
          })
      }
      if (keep)
        for (let j = 1; j + 1 < polygon.length; j++) {
          parents.push(f)
          for (const corner of [polygon[0]!, polygon[j]!, polygon[j + 1]!]) {
            indices.push(corner.id)
            weights.push(corner.weights)
          }
        }
    }
    function mix({ a, b, t }: Vertex, data: Float64Array, stride: number, k: number) {
      return (1 - t) * data[stride * a + k]! + t * data[stride * b + k]!
    }
    function position(i: number): Triple {
      const v = vertices[i]!
      return [mix(v, x, 3, 0), mix(v, x, 3, 1), mix(v, x, 3, 2)]
    }
    const lines = join(border.segments(), position)
    function piece() {
      const xyz = Float64Array.from({ length: vertices.length * 3 }, (_, i) =>
        mix(vertices[Math.floor(i / 3)]!, x, 3, i % 3),
      )
      for (let f = 0; f < parents.length; f++) {
        const i = 3 * f,
          parent = parents[f]!,
          j = 3 * parent
        const a = indices[i]!,
          b = indices[i + 1]!,
          c = indices[i + 2]!
        if (!vertices[a]!.t && !vertices[b]!.t && !vertices[c]!.t) continue
        const [u, v, w] = normal(x, 3 * faces[j]!, 3 * faces[j + 1]!, 3 * faces[j + 2]!)
        const [r, s, t] = normal(xyz, 3 * a, 3 * b, 3 * c)
        if (!(u * r + v * s + w * t > 0))
          throw new RangeError(
            'Cannot preserve cut triangle orientation in Float64 on source face ' + parent,
          )
      }
      const result = triangleMesh({ x: xyz, faces: Uint32Array.from(indices) })
      function source(p: MeshPoint) {
        if (p.mesh !== result) throw new TypeError('Point on another mesh')
        const at = (k: number) =>
          p.weights.reduce((s, w, j) => s + w * weights[3 * p.face + j]![k]!, 0)
        return mesh.point(parents[p.face]!, [at(0), at(1), at(2)])
      }
      function restrict(u: MeshField) {
        if (u.mesh !== mesh) throw new TypeError('Field on another mesh')
        const data = u.coefficients()
        return result.field(Float64Array.from(vertices, v => mix(v, data, 1, 0)))
      }
      return { mesh: result, source, restrict, rim: lines, plateaus }
    }
    return { level, lines, plateaus, piece }
  }
}

/** Keep the area where the piecewise linear interpolant is ≤ level.
 * Throws if a clipped triangle loses its orientation in Float64.
 * Rim edges lie on the level. Use boundary(piece.mesh) for all edges. */
export function cut(mesh: TriangleMesh, field: MeshField | Scalar, level = 0) {
  return clip(mesh, field)(level, true).piece()
}

/** The boundary of the sublevel region along each requested level.
 * Flat faces are listed separately. Isolated point contacts give no line. */
export function sections(field: MeshField, levels: readonly number[]) {
  const at = clip(field.mesh, field)
  return levels.map(level => {
    const { lines, plateaus } = at(level, false)
    return { level, lines, plateaus }
  })
}
