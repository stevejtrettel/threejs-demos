// The real points of y² = 4x³ − g₂x − g₃, in the plane and in ℂ/Λ.
import { complex } from 'kit/math/complex'
import { lattice, periodLattice, weierstrass, type Lattice } from 'kit/math/lattices'

export type Pair = readonly [number, number]

/** A real point of the torus is sω₁ + tω₂ with t = 0, or t = ½ on the oval. */
export interface RealPoint {
  readonly s: number
  readonly t: number
  readonly at: Pair
}

/**
 * The lattice of a real curve in a basis that shows its real points: ω₁ is the least real period.
 * With two pieces the cell is a rectangle. With one, ω₂ lies above the middle of ω₁.
 */
export function realLattice(g2: number, g3: number): Lattice {
  const discriminant = g2 ** 3 - 27 * g3 ** 2
  if (Math.abs(discriminant) < 1e-9)
    throw new RangeError('the curve is singular, so it has no lattice')

  const [u, v] = periodLattice(g2, g3).periods
  const steps = [-2, -1, 0, 1, 2]
  const periods = steps.flatMap(m => steps.map(n => u.mul(m).add(v.mul(n))))
  // A reduced basis reaches the least real and imaginary periods in two steps.
  const least = (along: 're' | 'im', across: 're' | 'im') =>
    Math.min(
      ...periods
        .filter(w => w[along] > 0 && Math.abs(w[across]) < 1e-6 * w[along])
        .map(w => w[along]),
    )
  const real = least('re', 'im')
  const imaginary = least('im', 're')
  return lattice(real, discriminant > 0 ? complex(0, imaginary) : complex(real / 2, imaginary / 2))
}

export function realCurve(g2: number, g3: number) {
  const L = realLattice(g2, g3)
  const { wp, wpPrime } = weierstrass(L)
  const levels = g2 ** 3 > 27 * g3 ** 2 ? [0, 0.5] : [0]

  // At s = 0 the first piece passes through the point at infinity. Stop just short of it.
  const margin = 0.004
  const point = (s: number, t: number): RealPoint => {
    const turn = s - Math.floor(s)
    const kept = t === 0 ? Math.min(1 - margin, Math.max(margin, turn)) : turn
    const z = L.at(kept, t)
    return { s: kept, t, at: [wp(z).re, wpPrime(z).re] }
  }

  const count = 600
  const pieces = levels.map(t => Array.from({ length: count + 1 }, (_, k) => point(k / count, t)))

  /** The point of the curve nearest to a place in the plane, where one unit of x looks like `stretch` units of y. */
  function nearest([x, y]: Pair, stretch: number): RealPoint {
    const distance = ({ at }: RealPoint) => Math.hypot(at[0] - x, (at[1] - y) / stretch)
    const start = pieces.flat().reduce((a, b) => (distance(b) < distance(a) ? b : a))
    let best = start
    for (let step = 1 / count; step > 1e-13; step /= 2) {
      const sides = [point(best.s - step, best.t), point(best.s + step, best.t)]
      best = sides.reduce((a, b) => (distance(b) < distance(a) ? b : a), best)
    }
    return best
  }

  /** The real point nearest to z in the closed cell, whose top edge is the bottom edge again. */
  function nearestInCell([x, y]: Pair): RealPoint {
    const [, height] = L.coordinates(complex(x, y))
    const rows = [...levels, 1]
    const row = rows.reduce((a, b) => (Math.abs(b - height) < Math.abs(a - height) ? b : a))
    const s = L.coordinates(complex(x, 0).sub(L.at(0, row).re))[0]
    return point(s, row % 1)
  }

  return {
    g2,
    L,
    levels,
    point,
    pieces: pieces.map(piece => piece.map(({ at }) => at)),
    nearest,
    nearestInCell,
  }
}
export type RealCurve = ReturnType<typeof realCurve>

/** The direction of the line through two points of the curve, or of the tangent where they meet. */
export function chord([x1, y1]: Pair, [x2, y2]: Pair, g2: number): Pair {
  if (Math.hypot(x2 - x1, y2 - y1) > 1e-3) return [x2 - x1, y2 - y1]
  // The same direction, from (y₂ − y₁)(y₂ + y₁) = (x₂ − x₁)(4(x₁² + x₁x₂ + x₂²) − g₂).
  return [y1 + y2, 4 * (x1 * x1 + x1 * x2 + x2 * x2) - g2]
}

/** The third point on the line through two, or null if that is the point at infinity. */
export function third(p: Pair, q: Pair, g2: number): Pair | null {
  const [dx, dy] = chord(p, q, g2)
  if (Math.abs(dx) < 1e-9 * Math.abs(dy)) return null
  const slope = dy / dx
  const x = slope ** 2 / 4 - p[0] - q[0]
  return [x, p[1] + slope * (x - p[0])]
}

/** The straight way from a by d in the unit square with opposite sides glued, as [start, vector] pieces. */
export function wrapped(a: Pair, d: Pair): (readonly [Pair, Pair])[] {
  const crossings = [0, 1].map(i => (1 - a[i]!) / d[i]!).filter(u => u > 0 && u < 1)
  const cuts = [0, ...crossings.sort((u, v) => u - v), 1]
  return cuts.slice(1).flatMap((end, k) => {
    const from = cuts[k]!
    if (end - from < 1e-9) return []
    const place = (i: 0 | 1) => a[i] + from * d[i] - Math.floor(a[i] + ((from + end) / 2) * d[i])
    return [
      [
        [place(0), place(1)],
        [(end - from) * d[0], (end - from) * d[1]],
      ] as const,
    ]
  })
}
