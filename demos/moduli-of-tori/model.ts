import { EvaluationError, type Pair } from 'kit/math'
import { complex, I, infinity, phaseColor, type Complex } from 'kit/math/complex'
import { halfPlane, SL2R } from 'kit/math/lie'
import { kleinJ, lattice, weierstrass, type Weierstrass } from 'kit/math/lattices'

export const corner = complex(-0.5, Math.sqrt(3) / 2)

/** The lattice ℤ + ℤτ, scaled to area 1. */
export function torusOf(tau: Complex): Weierstrass {
  const size = Math.sqrt(tau.im)
  return weierstrass(lattice(1 / size, tau.div(size)))
}

/** The edge of the fundamental domain at constant hyperbolic speed, from height
 * `top` on the left to the same height on the right, for t from 0 to 1. On it j runs
 * through the real numbers up to 1728 and back. */
export function edge(t: number, top = 2.6): Complex {
  const wall = Math.log(top / corner.im)
  const halfArc = Math.log(3) / 2
  const s = (2 * t - 1) * (wall + halfArc)
  const beyond = Math.abs(s) - halfArc
  if (beyond > 0) return complex(Math.sign(s) / 2, corner.im * Math.exp(beyond))
  return complex(Math.tanh(s), 1 / Math.cosh(s))
}

/** The hue is the angle of j(τ). It is black where j = 0, at the corners of the domain,
 * full where |j| = 1728, and tends to white up the cusp. The fourth root slows that down. */
export function colorOfJ(x: number, y: number): readonly [number, number, number] | null {
  if (!(y > 0.004)) return null
  try {
    const j = kleinJ(complex(x, y)).div(1728)
    const [r, g, b] = phaseColor(j.abs() === 0 ? j : j.mul(j.abs() ** (-3 / 4)))
    return [255 * r, 255 * g, 255 * b]
  } catch (error) {
    // Beside a rational number j can pass the largest number, 10³⁰⁸.
    if (error instanceof EvaluationError) return [255, 255, 255]
    throw error
  }
}

const steps: readonly SL2R[] = [
  [
    [1, 1],
    [0, 1],
  ],
  [
    [1, -1],
    [0, 1],
  ],
  [
    [0, -1],
    [1, 0],
  ],
]

/** Images of the edge of the fundamental domain under `count` elements of
 * SL(2,ℤ)/±1, in order of the number of steps τ ± 1 and −1/τ. */
export function tiles(count: number): Pair[][] {
  const found = new Map<string, SL2R>([['1,0,0,1', SL2R.identity]])
  // A Map visits the elements added during the loop.
  for (const g of found.values()) {
    for (const step of steps) {
      if (found.size >= count) break
      const next = SL2R.mul(g, step)
      const key = signless(next)
      if (!found.has(key)) found.set(key, next)
    }
  }
  return [...found.values()].map(g =>
    Array.from({ length: 81 }, (_, k): Pair => {
      const z = halfPlane.act(g, edge(k / 80, 60))
      return z === infinity ? [0, 1e6] : [z.re, z.im]
    }),
  )
}

// g and −g are the same map. Adding 0 turns −0 into 0.
function signless(g: SL2R) {
  const entries = g.flat()
  const sign = Math.sign(entries.find(x => x !== 0)!)
  return entries.map(x => sign * x + 0).join()
}

/** The images under ℘ of the lines s = k/n and t = k/n of the parallelogram, one
 * list for each direction, as points of the x-plane divided by `size`. The curve is a
 * double cover of this plane, since ℘(z) = ℘(−z). */
export function gridOnCurve(E: Weierstrass, size: number, n = 8, samples = 300) {
  const L = E.lattice
  const trace = (at: (r: number) => Complex) =>
    Array.from({ length: samples + 1 }, (_, k) => {
      const [X, , W] = E.point(at(k / samples))
      // Far outside the picture, on the way to ∞.
      if (W.abs() * size * 50 < X.abs() || W.abs() === 0) return null
      const x = X.div(W).div(size)
      return [x.re, x.im] as Pair
    })
  const half = Array.from({ length: n / 2 + 1 }, (_, k) => k / n)
  return {
    first: half.map(t => trace(s => L.at(s, t))),
    second: half.map(s => trace(t => L.at(s, t))),
  }
}

/** The largest size of a branch point, to scale the picture of the x-plane. */
export function spread({ roots }: Weierstrass) {
  return Math.max(...roots.map(e => e.abs()))
}

/** One step of a walk through bases of the same lattice, up to scale. */
export const moves = {
  'τ + 1': (tau: Complex) => tau.add(1),
  'τ − 1': (tau: Complex) => tau.sub(1),
  '−1/τ': (tau: Complex) => complex(-1).div(tau),
  reduce: (tau: Complex) => lattice(1, tau).reduced.tau,
  square: () => I,
  hexagonal: () => corner,
}
