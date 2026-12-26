import { triangleMesh, type MeshPoint } from 'kit/mesh-fields'
import { EvaluationError, type Pair, type Problem } from '../math/domain.ts'
import type { Surface } from '../math/maps.ts'
import { grid, type GridPlan } from '../math/sampling.ts'

interface GridOptions {
  /** How many different samples there are along u and along v. */
  samples: Pair
  /** The directions in which the last sample is joined to the first. */
  periodic?: 'u' | 'v' | 'both'
}

/**
 * Triangles on a grid of samples of a surface. The vertices go along u first.
 *
 * Where the surface has no value, the cells around that sample are left out, and
 * `issues` says why. In a periodic direction the two ends share their vertices,
 * and yet every face keeps coordinates of its own, so that on the last cell they
 * go up to the end of the domain and not back to the start.
 */
export function triangulate(X: Surface, { samples, periodic }: GridOptions) {
  if (periodic !== undefined && !['u', 'v', 'both'].includes(periodic))
    throw new RangeError('Invalid periodic axis')
  const [nu, nv] = samples
  const joinU = periodic === 'u' || periodic === 'both'
  const joinV = periodic === 'v' || periodic === 'both'
  if ((joinU && nu < 3) || (joinV && nv < 3))
    throw new RangeError('A periodic axis needs at least three samples')
  if (!Number.isSafeInteger(nu) || !Number.isSafeInteger(nv))
    throw new RangeError('Invalid sample count')
  const columns = joinU ? nu : nu - 1
  const rows = joinV ? nv : nv - 1
  const plan = grid(X.domain, { samples: [columns + 1, rows + 1] })
  const { positions, issues } = samplePositions(X, plan, [nu, nv])

  // The sample at each corner of each face, and the coordinates of that corner.
  const corners: number[] = []
  const coordinatesAt: number[] = []
  const sampleAt = (i: number, j: number) => (i % nu) + nu * (j % nv)
  const missing = (i: number, j: number) => issues.has(sampleAt(i, j))
  function corner(i: number, j: number) {
    corners.push(sampleAt(i, j))
    coordinatesAt.push(...plan.coordinate(i, j))
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      if (missing(i, j) || missing(i + 1, j) || missing(i, j + 1) || missing(i + 1, j + 1)) continue
      // Two triangles, both counterclockwise in the (u, v) plane.
      corner(i, j)
      corner(i + 1, j)
      corner(i, j + 1)
      corner(i, j + 1)
      corner(i + 1, j)
      corner(i + 1, j + 1)
    }
  }

  // Keep only the samples that some face uses, in the same order.
  const numbers = new Uint32Array(nu * nv)
  const vertices: number[] = []
  for (const k of corners) numbers[k] = 1
  numbers.forEach((used, k) => {
    if (used) numbers[k] = vertices.push(k) - 1
  })
  const x = vertices.flatMap(k => [positions[3 * k]!, positions[3 * k + 1]!, positions[3 * k + 2]!])
  const mesh = triangleMesh({
    x: new Float64Array(x),
    faces: new Uint32Array(corners.map(k => numbers[k]!)),
  })

  /** The chart coordinates of a point of the mesh, linear on its face. */
  function coordinates(p: MeshPoint): Pair {
    if (p.mesh !== mesh) throw new TypeError('Point on another mesh')
    const along = (axis: number) =>
      p.weights.reduce((sum, w, j) => sum + w * coordinatesAt[2 * (3 * p.face + j) + axis]!, 0)
    return [along(0), along(1)]
  }

  /** The field with the values of f(u, v) at the vertices. */
  function sampleField(f: (u: number, v: number) => number) {
    const values = vertices.map(k => f(...plan.coordinate(k % nu, Math.floor(k / nu))))
    return mesh.field(Float64Array.from(values))
  }

  return { mesh, coordinates, sampleField, issues }
}

function samplePositions(X: Surface, plan: GridPlan, [nu, nv]: Pair) {
  const positions = new Float64Array(3 * nu * nv)
  const issues = new Map<number, Problem>()
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const k = i + nu * j
      try {
        positions.set(X.evaluate(...plan.coordinate(i, j)), 3 * k)
      } catch (error) {
        if (!(error instanceof EvaluationError)) throw error
        issues.set(k, error.problem)
      }
    }
  }
  return { positions, issues }
}
