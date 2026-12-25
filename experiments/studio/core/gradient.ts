// Steepest descent on f = cos u + cos ωv over [0, 2π]², in two metrics.
// Separate from web/gradient.ts only so that Node can import it.
import { Dop853, record } from 'kit/math'
export type Pair = readonly [number, number]

export const side = [0, 2*Math.PI] as const, horizon = 4
export const f = (w: number, u: number, v: number) => Math.cos(u) + Math.cos(w*v)
const slope = (w: number, u: number, v: number): Pair => [-Math.sin(u), -w*Math.sin(w*v)]

/** Velocity is −∇f times a factor of |∇f|²: 1 for the flat metric, 1/(1+|∇f|²) for the graph. */
const factor = { flat: () => 1, graph: (s: number) => 1/(1 + s) }
function follow(w: number, start: Pair, metric: keyof typeof factor) {
  const run = record(new Dop853({ dimension: 2, rhs(_t, y, out) {
    const [a, b] = slope(w, y[0]!, y[1]!), c = factor[metric](a*a + b*b)
    out[0] = -c*a; out[1] = -c*b
  } }, { rtol: 1e-11, atol: 1e-12 }), start, { from: 0, to: horizon })
  if (run.status !== 'ok' || !run.trajectory) throw new Error('Descent stopped: ' + run.status)
  const path = run.trajectory
  // For most ω the edge v = 2π is not a flow line, so a path can leave the square.
  const inside = (x: number) => x >= side[0] - 1e-9 && x <= side[1] + 1e-9
  const at = (t: number): Pair | null => { const [u, v] = path.evaluate(t) as unknown as Pair; return inside(u) && inside(v) ? [u, v] : null }
  /** As at, but also null where the point has all but stopped. A tube needs distinct samples. */
  const moving = (t: number) => { const q = at(t); return q && Math.hypot(...slope(w, ...q)) > 1e-3 ? q : null }
  return { at, moving }
}
export const descend = (w: number, u: number, v: number) => ({ flat: follow(w, [u, v], 'flat'), graph: follow(w, [u, v], 'graph') })
