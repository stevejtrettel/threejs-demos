// Match v and frame angle around a cycle of longitude sections.
// Unknowns are [v0, theta0, v1, theta1, ...]. Each arc has its own initial
// data. The final arc lands on the first section after one revolution.
import { Matrix, newton, type Pair } from 'kit/math'
import { segment, type torusMetric } from './closed.ts'

export function multipleShooting(g: ReturnType<typeof torusMetric>, seeds: readonly Pair[]) {
  const count = seeds.length
  if (count < 2) throw new RangeError('Expected at least two sections')
  const longitude = (i: number) => 2*Math.PI*(i/count)
  return newton(z => {
    const residual = new Float64Array(z.length)
    const jacobian = new Matrix(z.length, z.length)
    const arcs = []
    for (let i = 0; i < count; i++) {
      const j = 2*i, next = (j+2) % z.length
      const arc = segment(g, [z[j]!, z[j+1]!], longitude(i), longitude(i+1))
      arcs.push(arc)
      for (const k of [0, 1] as const) {
        residual[j+k] = arc.end[k] - z[next+k]!
        jacobian.set(j+k, j, arc.derivative[2*k]!)
        jacobian.set(j+k, j+1, arc.derivative[2*k+1]!)
        jacobian.set(j+k, next+k, -1)
      }
    }
    return { residual, jacobian, arcs }
  }, seeds.flat(), { minRcond: 1e-12, tolerance: 1e-12 })
}
