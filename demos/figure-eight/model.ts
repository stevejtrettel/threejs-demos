import { curve, Dop853, planarThreeBody, record, type Trajectory } from 'kit/math'

// Simó's figure eight on the collinear section. Units and initial data
// from choreographies@c93885a, src/sections/figure-eight.ts.
export const period = 1.67611892375927
export const problem = planarThreeBody([1 / 3, 1 / 3, 1 / 3])
export const tau = 2 * Math.PI

export function orbit() {
  const vx = 0.74944219107779222899,
    vy = 1.1501789857502275024
  const kinetic = (vx * vx + vy * vy) / 4
  const a = 5 / (18 * (kinetic + 0.5))
  const start = [-a, 0, a, 0, 0, 0, -vx / 2, -vy / 2, -vx / 2, -vy / 2, vx, vy]
  const solver = new Dop853(problem.system, { rtol: 1e-13, atol: 1e-13 })
  const run = record(solver, start, { from: 0, to: period, events: [problem.syzygy] })
  if (run.status !== 'ok' || !run.trajectory) throw new Error('Could not record figure eight')
  const motion = run.trajectory
  const closure = Math.max(...start.map((v, i) => Math.abs(v - run.y[i]!)))
  if (closure > 1e-9) throw new Error('Orbit does not close')
  // Own the periodic seam once at t = 0. A root just before T can be a
  // roundoff copy of that crossing.
  const times = [0, ...run.events.map(e => e.t).filter(t => t < period - 1e-9)]
  if (times.length !== 6) throw new Error('Expected six collinear configurations')
  const crossings = times.map(t => {
    const y = motion.evaluate(t)
    const r = [0, 1, 2].map(i => Math.hypot(y[2 * i]!, y[2 * i + 1]!))
    return { t, middle: r.indexOf(Math.min(...r)) }
  })
  function body(i: 0 | 1 | 2) {
    return curve(motion.domain, t => {
      const y = motion.evaluate(t)
      return [y[2 * i]!, y[2 * i + 1]!, 0]
    })
  }
  const shapes = curve(motion.domain, t => {
    const s = problem.shape(motion.evaluate(t))
    return [s.x, s.y, s.z]
  })
  return { motion, body, shapes, crossings, closure }
}

export type Orbit = ReturnType<typeof orbit>

// A fresh state buffer per viewer. All moving objects share a single query.
export function player(path: Trajectory) {
  const state = new Float64Array(path.dimension)
  const shape = problem.shape(path.evaluate(0))
  return (t: number) => {
    path.evaluateInto(state, t)
    problem.shape(state, shape)
    return { state, shape }
  }
}
