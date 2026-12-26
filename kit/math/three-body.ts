import type { Triple } from './domain.ts'
import type { OdeSystem } from './integrate/types.ts'
import { Vec3 } from './values.ts'

// Planar Newtonian problem, G = 1. State is [q1,q2,q3,v1,v2,v3] in XY pairs.
// The coordinate conventions follow choreographies@c93885a, model/nbody.ts
// and coords/{shape,syzygy}.ts. This Cartesian system assumes no collisions.
export function planarThreeBody(masses: Triple) {
  if (masses.length !== 3 || !masses.every(m => Number.isFinite(m) && m > 0))
    throw new RangeError('Expected three finite positive masses')
  const [a, b, c] = masses
  const m: Triple = Object.freeze([a, b, c] as const)
  const system: OdeSystem = {
    dimension: 12,
    rhs(_t, y, out) {
      for (let i = 0; i < 6; i++) out[i] = y[i + 6]!
      out.fill(0, 6)
      for (let i = 0; i < 3; i++)
        for (let j = i + 1; j < 3; j++) {
          const dx = y[2 * j]! - y[2 * i]!,
            dy = y[2 * j + 1]! - y[2 * i + 1]!
          const r2 = dx * dx + dy * dy,
            inv = 1 / (r2 * Math.sqrt(r2))
          out[6 + 2 * i]! += m[j]! * dx * inv
          out[7 + 2 * i]! += m[j]! * dy * inv
          out[6 + 2 * j]! -= m[i]! * dx * inv
          out[7 + 2 * j]! -= m[i]! * dy * inv
        }
    },
  }

  // Hopf map of mass-weighted Jacobi vectors. Positive height means
  // counterclockwise orientation of the labeled triangle.
  const u = Math.sqrt((a * b) / (a + b)),
    v = Math.sqrt((c * (a + b)) / (a + b + c))
  function shape(q: Float64Array, out = new Vec3(0, 0, 0)) {
    const x = u * (q[0]! - q[2]!),
      y = u * (q[1]! - q[3]!)
    const X = v * (q[4]! - q[0]! + (b / (a + b)) * (q[0]! - q[2]!))
    const Y = v * (q[5]! - q[1]! + (b / (a + b)) * (q[1]! - q[3]!))
    const p = x * x + y * y,
      r = X * X + Y * Y
    if (!(p + r > 0 && Number.isFinite(p + r)))
      throw new RangeError('Shape undefined at this configuration')
    out.x = (p - r) / (p + r)
    out.y = (2 * (x * X + y * Y)) / (p + r)
    out.z = (2 * (y * X - x * Y)) / (p + r)
    return out
  }

  function area(q: Float64Array) {
    return 0.5 * ((q[2]! - q[0]!) * (q[5]! - q[1]!) - (q[3]! - q[1]!) * (q[4]! - q[0]!))
  }
  const syzygy = {
    name: 'syzygy',
    g: (_t: number, q: Float64Array) => area(q),
    slope: (_t: number, q: Float64Array) =>
      0.5 *
      ((q[8]! - q[6]!) * (q[5]! - q[1]!) -
        (q[9]! - q[7]!) * (q[4]! - q[0]!) +
        (q[2]! - q[0]!) * (q[11]! - q[7]!) -
        (q[3]! - q[1]!) * (q[10]! - q[6]!)),
  }
  function energy(y: Float64Array) {
    let kinetic = 0,
      potential = 0
    for (let i = 0; i < 3; i++) {
      kinetic += m[i]! * (y[6 + 2 * i]! ** 2 + y[7 + 2 * i]! ** 2)
      for (let j = i + 1; j < 3; j++) {
        const x = y[2 * i]! - y[2 * j]!,
          b = y[2 * i + 1]! - y[2 * j + 1]!
        potential += (m[i]! * m[j]!) / Math.sqrt(x * x + b * b)
      }
    }
    return 0.5 * kinetic - potential
  }
  return { system, masses: m, energy, shape, area, syzygy }
}

export type PlanarThreeBody = ReturnType<typeof planarThreeBody>
