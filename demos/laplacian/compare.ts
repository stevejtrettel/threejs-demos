import { grid, problem } from './grid.ts'
import { methods, plan, relative } from './solve.ts'

export type Request = { n: number; hole: boolean; source: Parameters<typeof problem>[1] }
export function* compare({ n, hole, source }: Request, slow = false) {
  const g = grid(n, hole),
    { b, exact } = problem(g, source)
  for (const method of methods) {
    if (hole ? method === 'Sine inverse' : method === 'Sine CG' || method === 'Masked V-cycle CG')
      continue
    if (n > 256 && method.endsWith(' CG') && !method.includes('V-cycle') && !slow) continue
    const start = performance.now(),
      solver = plan(g, method),
      setup = performance.now() - start
    let result = solver.solve(b)
    const times = []
    for (let i = 0; i < 3; i++) {
      const t = performance.now()
      result = solver.solve(b)
      times.push(performance.now() - t)
    }
    const { x, residual, iterations, status } = result
    yield {
      method,
      active: g.active,
      setup,
      ms: times.sort((a, b) => a - b)[1]!,
      iterations,
      bytes: solver.bytes,
      residual,
      error: exact ? relative(x, exact) : null,
      status,
      x,
    }
  }
}
export type Row = ReturnType<typeof compare> extends Generator<infer R> ? R : never
