import type { Pair } from 'kit/math'
import { evaluate } from 'kit/math/functions'
import {
  projectTraces,
  remark,
  tracesFromSimplex,
  type MarkedTorus,
} from 'kit/subjects/stable-norm'

/** The point of the plane with simplex coordinates α, β and γ = 1 − α − β. */
export function fromSimplex(alpha: number, beta: number): Pair {
  const [x, y, z] = evaluate(tracesFromSimplex, [alpha, beta])
  return projectTraces([x!, y!, z!])
}

/** Edges of the fundamental domain 1/2 ≥ α ≥ β ≥ γ. In simplex coordinates it is
 * a triangle, with corners at the hexagonal torus, the square torus and the cusp.
 * Each edge is followed for t in [0,1], and the last two stop short of the cusp
 * at γ = end. */
export function domainEdges(end: number) {
  const hexToSquare = (t: number) => fromSimplex(1 / 3 + t / 6, 1 / 3 - t / 12)
  const squareToCusp = (t: number) => fromSimplex(1 / 2, 1 / 4 + t * (1 / 4 - end))
  const hexToCusp = (t: number) => {
    const gamma = 1 / 3 + t * (end - 1 / 3)
    return fromSimplex((1 - gamma) / 2, (1 - gamma) / 2)
  }
  return { hexToSquare, squareToCusp, hexToCusp }
}

/** Where the other markings of a torus appear within a disk of the plane. */
export function copies(torus: MarkedTorus, radius: number): Pair[] {
  const range = [-4, -3, -2, -1, 0, 1, 2, 3, 4]
  const classes = range.flatMap(p => range.map((q): Pair => [p, q]))
  const found = new Map<string, Pair>()
  for (const u of classes) {
    for (const v of classes) {
      if (u[0] * v[1] - u[1] * v[0] !== 1) continue
      const point = projectTraces(remark(torus, u, v).traces)
      if (Math.hypot(...point) <= radius) found.set(point.map(c => c.toFixed(6)).join(), point)
    }
  }
  return [...found.values()]
}
