import type { Apply, Grid, Vector } from './grid.ts'
export { grid } from './grid.ts'
export { sine } from './sine.ts'

import { iteration } from './iteration.ts'
export { dot, iteration, relative } from './iteration.ts'
export { jacobi } from './jacobi.ts'
export { lowest, type BlockSettings, type BlockStep } from './block.ts'

export function iterationPlan(
  g: Grid,
  A: Apply,
  inverse: { apply: Apply; bytes: number } | null,
  direct = false,
) {
  const { length, n } = g
  function check(b: Vector) {
    for (let i = 0; i < g.w; i++)
      if (b[i] !== 0 || b[length - 1 - i] !== 0 || b[i * g.w] !== 0 || b[i * g.w + n] !== 0)
        throw Error('Load outside grid')
    for (const i of g.excluded) if (b[i] !== 0) throw Error('Load inside excluded region')
  }
  const plan = iteration(length, A, inverse, { verify: g.apply, project: g.project, check, direct })
  return {
    bytes: plan.bytes,
    solve: (load: Vector, tol = 1e-8, limit = 5 * n) => plan.solve(load, tol, limit),
  }
}
