// The space curve with a given curvature and torsion, after
// World/worlds/geometry/curvature-torsion.
import { curve, Dop853, record, type Triple } from 'kit/math'

export type RealFunction = (s: number) => number

/**
 * Solve the Frenet equations
 *
 *   X' = T,   T' = κN,   N' = -κT + τB,   B' = -τN
 *
 * both ways from s = 0, where X = 0 and T, N, B are the coordinate axes. The
 * curvature may be negative. Then N keeps to the same side of the curve
 * instead of jumping across it where κ passes zero.
 */
export function spaceCurve(curvature: RealFunction, torsion: RealFunction, reach: number) {
  const solver = new Dop853(
    {
      dimension: 12,
      rhs(s, y, out) {
        const kappa = curvature(s)
        const tau = torsion(s)
        for (let i = 0; i < 3; i++) {
          const [t, n, b] = [y[3 + i]!, y[6 + i]!, y[9 + i]!]
          out[i] = t
          out[3 + i] = kappa * n
          out[6 + i] = tau * b - kappa * t
          out[9 + i] = -tau * n
        }
      },
    },
    { rtol: 1e-10, atol: 1e-10 },
  )
  const start = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]

  function half(to: number) {
    const { status, trajectory } = record(solver, start, { from: 0, to })
    if (status !== 'ok' || !trajectory) throw new Error(`The calculation stopped early: ${status}`)
    return trajectory
  }
  const forward = half(reach)
  const backward = half(-reach)

  /** The point and the three unit vectors at arc length s. */
  function frame(s: number) {
    const y = (s < 0 ? backward : forward).evaluate(s)
    const triple = (i: number): Triple => [y[i]!, y[i + 1]!, y[i + 2]!]
    return { X: triple(0), T: triple(3), N: triple(6), B: triple(9) }
  }
  return { frame, path: curve([-reach, reach], s => frame(s).X) }
}

export type SpaceCurve = ReturnType<typeof spaceCurve>

/** A smooth hill or valley centered at one value of s. */
export interface Bump {
  at: number
  width: number
  height: number
}

export function withBumps(f: RealFunction, bumps: readonly Bump[]): RealFunction {
  return s =>
    bumps.reduce(
      (sum, { at, width, height }) => sum + height * Math.exp(-(((s - at) / width) ** 2)),
      f(s),
    )
}

export const examples = {
  Helix: { curvature: () => 1, torsion: () => 0.4 },
  Circle: { curvature: () => 1, torsion: () => 0 },
  'Euler spiral': { curvature: s => 0.4 * s, torsion: () => 0 },
  Wave: { curvature: () => 1.2, torsion: s => 1.5 * Math.sin(s) },
} satisfies Record<string, { curvature: RealFunction; torsion: RealFunction }>
