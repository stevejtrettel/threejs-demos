import { complex, type Complex, type SpherePoint } from 'kit/math/complex'
import { classify, halfPlane, SL2R, type Matrix2 } from 'kit/math/lie'

/** Coordinates (h, e, f) in the basis diag(1, -1), upper and lower unipotent. */
export function velocity(h: number, e: number, f: number): Matrix2 {
  return [
    [h, e],
    [f, -h],
  ]
}

export const examples = {
  Elliptic: [0, 0.4, -0.4],
  Parabolic: [0, 0.5, 0],
  Hyperbolic: [0.6, 0, 0],
} as const

export const seeds: readonly Complex[] = [
  complex(-2.5, 0.6),
  complex(-1, 0.4),
  complex(0, 1.5),
  complex(1, 0.6),
  complex(2.5, 0.9),
  complex(-1.5, 2),
  complex(1.5, 2.6),
]

/** z under exp(tX) for |t| ≤ reach. */
export function flowLine(X: Matrix2, z: Complex, reach: number, samples = 600): SpherePoint[] {
  return Array.from({ length: samples + 1 }, (_, i) => {
    const t = reach * ((2 * i) / samples - 1)
    return halfPlane.act(SL2R.exp(X, t), z)
  })
}

/** z, gz, g²z, ... */
export function orbit(g: SL2R, z: Complex, count: number): SpherePoint[] {
  const points: SpherePoint[] = [z]
  while (points.length < count) points.push(halfPlane.act(g, points.at(-1)!))
  return points
}

/** The geodesic with real endpoints p < q, or the vertical line at p. */
export function geodesic(p: number, q = Infinity, samples = 160): SpherePoint[] {
  // Move the imaginary axis onto it.
  const root = Math.sqrt(q - p)
  const g: SL2R =
    q === Infinity
      ? [
          [1, p],
          [0, 1],
        ]
      : [
          [q / root, p / root],
          [1 / root, 1 / root],
        ]
  return Array.from({ length: samples + 1 }, (_, i) => {
    const s = 24 * (i / samples - 0.5)
    return halfPlane.act(g, complex(0, Math.exp(s)))
  })
}

export function describe(X: Matrix2) {
  const g = SL2R.exp(X)
  return { g, type: classify(g), trace: g[0][0] + g[1][1], fixed: halfPlane.fixedPoints(g) }
}
