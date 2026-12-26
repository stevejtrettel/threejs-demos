import { triangleMesh, type MeshField, type MeshPoint, type TriangleMesh } from 'kit/mesh-fields'
import type { Triple } from '../math/domain.ts'
import { clip, sample, type Scalar } from './clip.ts'
import { interpolate, position } from './crossing.ts'
import { join } from './lines.ts'
import { requireOrientation } from './orientation.ts'

export { triangulate } from './grid.ts'
export { boundary } from './lines.ts'
export { triangleMesh, type MeshField, type MeshPoint, type TriangleMesh }

/** The squared distance from the center minus r². A cut knows it only at the
 * vertices, and interpolates. */
export function insideBall(radius: number, [a, b, c]: Triple = [0, 0, 0]): Scalar {
  if (!(radius > 0) || ![radius, a, b, c].every(Number.isFinite))
    throw new RangeError('Invalid ball')
  return (x, y, z) => (x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2 - radius ** 2
}

/** The part of a mesh where a function is ≤ level. The function is linear on each
 * face, with the given values at the vertices. The rim is the part of the boundary
 * on the level. For the whole boundary use `boundary(piece.mesh)`.
 *
 * Throws if a new triangle is too thin to keep its orientation in Float64. */
export function cut(mesh: TriangleMesh, field: MeshField | Scalar, level = 0) {
  const samples = sample(mesh, field)
  const region = clip(samples, level, true)
  const { points, border, plateaus, corners, parents } = region
  const rim = join(border, i => position(points[i]!, samples.x))

  const x = new Float64Array(points.flatMap(p => position(p, samples.x)))
  requireOrientation(samples, region, x)
  const faces = new Uint32Array(corners.map(corner => corner.id))
  const piece = triangleMesh({ x, faces })

  /** The same point on the original mesh. */
  function source(p: MeshPoint) {
    if (p.mesh !== piece) throw new TypeError('Point on another mesh')
    const weight = (k: number) =>
      p.weights.reduce((sum, w, j) => sum + w * corners[3 * p.face + j]!.weights[k]!, 0)
    return mesh.point(parents[p.face]!, [weight(0), weight(1), weight(2)])
  }

  /** A field on the original mesh, interpolated at the new vertices. */
  function restrict(u: MeshField) {
    if (u.mesh !== mesh) throw new TypeError('Field on another mesh')
    const values = u.coefficients()
    return piece.field(Float64Array.from(points, p => interpolate(p, values)))
  }

  return { mesh: piece, source, restrict, rim, plateaus }
}

/** The contours of a field: for each level, the boundary of the region where the
 * field is ≤ level. Faces where it equals the level are listed as plateaus. A
 * single point on the level gives no line. */
export function sections(field: MeshField, levels: readonly number[]) {
  const samples = sample(field.mesh, field)
  return levels.map(level => {
    const { points, border, plateaus } = clip(samples, level, false)
    const lines = join(border, i => position(points[i]!, samples.x))
    return { level, lines, plateaus }
  })
}
