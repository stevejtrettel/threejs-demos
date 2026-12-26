// Unit normals X_u × X_v on a grid, three numbers per sample. A zero vector
// marks a sample with no normal: a hole, or a point where the tangents fail.
import { EvaluationError, type GridPlan, type Pair, type Surface, type Triple } from 'kit/math'

/** A surface with its first derivatives. A FormulaSurface is one. */
export interface SmoothSurface extends Surface {
  partials(u: number, v: number): { u: Triple; v: Triple }
}

/** Write the normal at sample k from the tangents a and b. Scale each tangent
 * by the width of its chart, so that both are lengths in space. Rounding turns
 * the zero tangent at a pole into a tiny vector of either sign, so a
 * parallelogram this thin has no trustworthy normal. A nonfinite tangent
 * fails the same comparison. */
export function writeNormal(
  normals: Float32Array,
  k: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
) {
  const x = ay * bz - az * by
  const y = az * bx - ax * bz
  const z = ax * by - ay * bx
  const area = Math.sqrt(x * x + y * y + z * z)
  const squares = ax * ax + ay * ay + az * az + bx * bx + by * by + bz * bz
  const thin = !(area > 1e-12 * squares)
  normals[3 * k] = thin ? 0 : x / area
  normals[3 * k + 1] = thin ? 0 : y / area
  normals[3 * k + 2] = thin ? 0 : z / area
}

/** Fill in the normals that X determines, and leave the others alone. */
export function sampleNormals(
  X: SmoothSurface,
  plan: GridPlan,
  valid: Uint8Array,
  normals: Float32Array,
) {
  const { u: U, v: V } = plan.domain
  const du = U.b - U.a
  const dv = V.b - V.a
  plan.forEach((u, v, k) => {
    if (!valid[k]) return
    try {
      const { u: a, v: b } = X.partials(u, v)
      writeNormal(normals, k, du * a[0], du * a[1], du * a[2], dv * b[0], dv * b[1], dv * b[2])
    } catch (error) {
      // A point can exist where its derivatives do not, such as √u at zero.
      if (!(error instanceof EvaluationError)) throw error
    }
  })
}

export function hasNormal(normals: Float32Array, k: number) {
  return normals[3 * k] !== 0 || normals[3 * k + 1] !== 0 || normals[3 * k + 2] !== 0
}

/** Give a drawn point without a normal the limit of the normals along a grid
 * line, extending the nearest two linearly. The pole of a sphere has a limit
 * from one side. A crease such as z = |x| has one from each, so average them. */
export function continueNormals([nu, nv]: Pair, valid: Uint8Array, normals: Float32Array) {
  const known = (k: number) => hasNormal(normals, k)

  function limitFrom(k: number, step: number): Triple | undefined {
    const near = k + step
    const far = near + step
    if (!known(near) || !known(far)) return undefined
    const x = 2 * normals[3 * near]! - normals[3 * far]!
    const y = 2 * normals[3 * near + 1]! - normals[3 * far + 1]!
    const z = 2 * normals[3 * near + 2]! - normals[3 * far + 2]!
    // At least 1, because both normals are unit vectors.
    const length = Math.hypot(x, y, z)
    return [x / length, y / length, z / length]
  }

  function limit(k: number) {
    const i = k % nu
    const j = Math.floor(k / nu)
    for (const [at, count, step] of [
      [i, nu, 1],
      [j, nv, nu],
    ] as const) {
      const before = at >= 2 ? limitFrom(k, -step) : undefined
      const after = at + 2 < count ? limitFrom(k, step) : undefined
      if (before && after) return bisect(before, after)
      if (before || after) return before ?? after
    }
    return undefined
  }

  // Find every limit before writing one, so that none is built from another.
  const limits = new Map<number, Triple>()
  for (let k = 0; k < valid.length; k++) {
    if (!valid[k] || known(k)) continue
    const n = limit(k)
    if (n) limits.set(k, n)
  }
  for (const [k, n] of limits) normals.set(n, 3 * k)
}

/** The unit vector halfway between a and b. At a cusp the two sides face
 * opposite ways and halfway means nothing, so keep b. The limits are only
 * estimates, so treat any two more than about 150° apart this way. */
function bisect(a: Triple, b: Triple): Triple {
  const x = a[0] + b[0]
  const y = a[1] + b[1]
  const z = a[2] + b[2]
  const length = Math.hypot(x, y, z)
  return length > 0.5 ? [x / length, y / length, z / length] : b
}
