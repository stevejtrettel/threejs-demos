import {
  chart,
  curve,
  geodesic,
  graphFrame,
  parallelGuide,
  surface,
  type Pair,
  type Triple,
} from 'kit/math'

export const extent = chart([-3.7, 3.7], [-2.6, 2.6])
export const count = 23
export const middle = (count - 1) / 2
export type Pattern = 'stripes' | 'fan'
export type Terrain = 'ridge' | 'hill' | 'plane'

// Center, height, inverse squared widths. Analytic continuation outside
// the visible rectangle lets RK stages bracket the first edge crossing.
type Hill = readonly [number, number, number, number, number]
export const hills: Record<Terrain, Hill[]> = {
  ridge: [
    [-0.95, 0.35, 1.68, 0.75, 0.74],
    [1.65, -1.36, 1.13, 0.93, 1.27],
    [1.65, 1.5, -0.68, 0.85, 0.94],
    [-2.7, -1.86, -0.42, 0.65, 0.95],
  ],
  hill: [[0, 0, 1.85, 0.6, 0.6]],
  plane: [],
}

export function board(kind: Terrain) {
  const peaks = hills[kind]
  function height(x: number, y: number) {
    let z = 0
    for (const p of peaks) z += p[2] * Math.exp(-p[3] * (x - p[0]) ** 2 - p[4] * (y - p[1]) ** 2)
    return z
  }
  function frame(x: number, y: number) {
    let u = 0,
      v = 0,
      uu = 0,
      uv = 0,
      vv = 0
    for (const p of peaks) {
      const a = p[3],
        b = p[4],
        dx = x - p[0],
        dy = y - p[1]
      const z = p[2] * Math.exp(-a * dx * dx - b * dy * dy)
      const du = -2 * a * dx,
        dv = -2 * b * dy
      u += du * z
      v += dv * z
      uu += (du * du - 2 * a) * z
      uv += du * dv * z
      vv += (dv * dv - 2 * b) * z
    }
    return graphFrame(u, v, uu, uv, vv)
  }
  const xyz = (u: number, v: number): Triple => [u, v, height(u, v)]
  const patch = surface(extent, xyz)
  const guide = parallelGuide(frame, extent.v, v => ({ point: [extent.u.a, v], velocity: [0, 1] }))
  // Refer all angles to the frame at the middle of the full left edge.
  const reference = guide.atDistance(guide.length / 2).turn
  function launch(pattern: Pattern, origin: Pair, degrees: number, width: number) {
    const stripe = pattern === 'stripes',
      angle = (degrees * Math.PI) / 180
    const half = (width * guide.length) / 2
    const center = Math.max(
      half + 0.025,
      Math.min(guide.length - half - 0.025, guide.trajectory.evaluate(origin[1])[0]!),
    )
    return Array.from({ length: count }, (_, i) => {
      const fraction = (i - middle) / middle
      const seed = stripe ? guide.atDistance(center + half * fraction) : undefined
      const point = seed?.point ?? origin
      const theta = angle + (seed ? seed.turn - reference : fraction * width * Math.PI)
      const jacobi: Pair = seed ? [Math.sin(seed.tangent - theta), 0] : [0, 1]
      const r = geodesic(frame, point, theta, 14, {
        bounds: extent,
        jacobi,
        tolerance: 2e-9,
        maxStep: 0.32,
      })
      const buffer = new Float64Array(5)
      const path = curve([0, r.length], s => {
        r.trajectory.evaluateInto(buffer, s)
        return xyz(buffer[0]!, buffer[1]!)
      })
      return { ...r, point, theta, path }
    })
  }
  return { patch, frame, guide, launch, xyz }
}
export type Board = ReturnType<typeof board>
export type Rays = ReturnType<Board['launch']>
