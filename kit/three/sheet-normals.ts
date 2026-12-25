// Unit normals X_u × X_v on a grid, three numbers per sample. A zero vector
// marks a sample with no normal: a hole, or a point where the tangents fail.
import { EvaluationError, type GridPlan, type Pair, type Surface, type Triple } from 'kit/math'

/** A surface with its first derivatives. A FormulaSurface is one. */
export interface SmoothSurface extends Surface {
  partials(u: number, v: number): { u: Triple, v: Triple }
}

/** Write the normal at sample k from the tangents a and b. Scale each tangent
 * by the width of its chart, so that both are lengths in space. Rounding turns
 * the zero tangent at a pole into a tiny vector of either sign, so a
 * parallelogram this thin has no trustworthy normal. A nonfinite tangent
 * fails the same comparison. */
export function writeNormal(normals: Float32Array, k: number,
  ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const x = ay*bz - az*by
  const y = az*bx - ax*bz
  const z = ax*by - ay*bx
  const area = Math.sqrt(x*x + y*y + z*z)
  const squares = ax*ax + ay*ay + az*az + bx*bx + by*by + bz*bz
  const thin = !(area > 1e-12*squares)
  normals[3*k] = thin ? 0 : x/area
  normals[3*k + 1] = thin ? 0 : y/area
  normals[3*k + 2] = thin ? 0 : z/area
}

/** Fill in the normals that X determines, and leave the others alone. */
export function sampleNormals(X: SmoothSurface, plan: GridPlan, valid: Uint8Array, normals: Float32Array) {
  const { u: U, v: V } = plan.domain
  const du = U.b - U.a
  const dv = V.b - V.a
  plan.forEach((u, v, k) => {
    if (!valid[k]) return
    try {
      const { u: a, v: b } = X.partials(u, v)
      writeNormal(normals, k, du*a[0], du*a[1], du*a[2], dv*b[0], dv*b[1], dv*b[2])
    } catch (error) {
      // A point can exist where its derivatives do not, such as √u at zero.
      if (!(error instanceof EvaluationError)) throw error
    }
  })
}

export function hasNormal(normals: Float32Array, k: number) {
  return normals[3*k] !== 0 || normals[3*k + 1] !== 0 || normals[3*k + 2] !== 0
}

/** Give a drawn point without a normal, such as the pole of a sphere, the
 * limit of the normals along a grid line. Extend the nearest two linearly. */
export function continueNormals([nu, nv]: Pair, valid: Uint8Array, normals: Float32Array) {
  const known = (k: number) => hasNormal(normals, k)

  function limit(k: number): Triple | undefined {
    const i = k % nu
    const j = Math.floor(k/nu)
    const directions = [
      { room: i + 2 < nu, step: 1 },
      { room: i >= 2, step: -1 },
      { room: j + 2 < nv, step: nu },
      { room: j >= 2, step: -nu },
    ]
    for (const { room, step } of directions) {
      const near = k + step
      const far = near + step
      if (!room || !known(near) || !known(far)) continue
      const x = 2*normals[3*near]! - normals[3*far]!
      const y = 2*normals[3*near + 1]! - normals[3*far + 1]!
      const z = 2*normals[3*near + 2]! - normals[3*far + 2]!
      // At least 1, because both normals are unit vectors.
      const length = Math.hypot(x, y, z)
      return [x/length, y/length, z/length]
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
  for (const [k, n] of limits) normals.set(n, 3*k)
}
