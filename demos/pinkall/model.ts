import { hopfTorus, hopfWindow, type SphereLoop, type SU2 } from 'kit/math/lie'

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

/** Turn S³ by an angle, mixing 1 with j and k with i, and look through the Hopf window. */
export function project([w, x, y, z]: SU2, angle: number) {
  const s = Math.sin(angle),
    r = Math.cos(angle)
  return hopfWindow([r * w + s * y, r * x - s * z, r * y - s * w, r * z + s * x])
}
