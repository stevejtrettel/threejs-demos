import { grid } from '../math/sampling.ts'
import { EvaluationError, type Pair, type Problem } from '../math/domain.ts'
import type { Surface } from '../math/maps.ts'
import { triangleMesh, type MeshPoint } from 'kit/mesh-fields'

/** Count distinct samples. Joined axes reuse the first vertex along the seam.
 * Chart interpolation keeps the upper coordinate on the last cell's corners. */
export function triangulate(
  X: Surface,
  {
    samples,
    periodic,
  }: {
    samples: Pair
    periodic?: 'u' | 'v' | 'both'
  },
) {
  if (periodic !== undefined && !['u', 'v', 'both'].includes(periodic))
    throw new RangeError('Invalid periodic axis')
  const [nu, nv] = samples
  const u = periodic === 'u' || periodic === 'both',
    v = periodic === 'v' || periodic === 'both'
  if ((u && nu < 3) || (v && nv < 3))
    throw new RangeError('A periodic axis needs at least three samples')
  if (!Number.isSafeInteger(nu) || !Number.isSafeInteger(nv))
    throw new RangeError('Invalid sample count')
  const cols = u ? nu : nu - 1,
    rows = v ? nv : nv - 1
  const plan = grid(X.domain, { samples: [cols + 1, rows + 1] })
  const coordinate = (i: number, j: number) => plan.coordinate(i, j)
  const data = new Float64Array(nu * nv * 3)
  const issues = new Map<number, Problem>()
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const k = i + nu * j
      try {
        X.evaluateInto(X.codomain.view(data, 3 * k), ...coordinate(i, j))
      } catch (error) {
        if (!(error instanceof EvaluationError)) throw error
        issues.set(k, error.problem)
      }
    }
  const indices: number[] = [],
    corners: number[] = [],
    vertices: number[] = []
  const ids = new Uint32Array(nu * nv)
  function corner(i: number, j: number) {
    const k = (i % nu) + nu * (j % nv)
    ids[k] = 1
    indices.push(k)
    corners.push(...coordinate(i, j))
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * nu,
        b = ((j + 1) % nv) * nu,
        k = (i + 1) % nu
      if (issues.has(a + i) || issues.has(a + k) || issues.has(b + i) || issues.has(b + k)) continue
      corner(i, j)
      corner(i + 1, j)
      corner(i, j + 1)
      corner(i, j + 1)
      corner(i + 1, j)
      corner(i + 1, j + 1)
    }
  // Compact only after marking every corner, preserving u-fastest order.
  for (let k = 0; k < ids.length; k++)
    if (ids[k]) {
      ids[k] = vertices.length
      vertices.push(k)
    }
  const x =
    vertices.length === ids.length
      ? data
      : Float64Array.from(
          { length: 3 * vertices.length },
          (_, i) => data[3 * vertices[Math.floor(i / 3)]! + (i % 3)]!,
        )
  const mesh = triangleMesh({ x, faces: Uint32Array.from(indices, k => ids[k]!) })
  function coordinates(p: MeshPoint): Pair {
    if (p.mesh !== mesh) throw new TypeError('Point on another mesh')
    const at = (k: number) =>
      p.weights.reduce((s, w, j) => s + w * corners[6 * p.face + 2 * j + k]!, 0)
    return [at(0), at(1)]
  }
  function sampleField(f: (u: number, v: number) => number) {
    return mesh.field(
      Float64Array.from(vertices, k => f(...coordinate(k % nu, Math.floor(k / nu)))),
    )
  }
  return { mesh, coordinates, sampleField, issues }
}
