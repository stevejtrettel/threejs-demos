import { hopfTorus, type SphereLoop } from '../../kit/math/hopf-torus.ts'

export function model(wave: number, lobes: number, latitude: number) {
  const loop: SphereLoop = t => {
    const k = 2 * Math.PI,
      a = k * t,
      b = latitude + wave * Math.cos(lobes * a)
    const db = -lobes * k * wave * Math.sin(lobes * a)
    const x = Math.cos(a),
      y = Math.sin(a),
      r = Math.cos(b),
      z = Math.sin(b)
    return {
      point: [r * x, r * y, z],
      velocity: [-z * db * x - r * k * y, -z * db * y + r * k * x, r * db],
    }
  }
  const torus = hopfTorus(loop, Math.PI)
  return { ...torus, loop }
}

// Rotate the projection window in C², then use the Hopf chart of hopf-links.
export function project([a, b, c, d]: readonly number[], angle: number) {
  const s = Math.sin(angle),
    r = Math.cos(angle)
  const scale = 1 / (1 + r * b! + s * d!)
  return [(r * c! - s * a!) * scale, -(r * a! + s * c!) * scale, (r * d! - s * b!) * scale] as const
}
