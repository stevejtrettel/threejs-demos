import { kernels } from 'kit/math/discrete'
import { sparse, type Grid } from './grid.ts'
import { hierarchy } from './multigrid.ts'
import { sine } from './sine.ts'
export const methods = [
  'Stencil CG',
  'CSR CG',
  'V-cycle CG',
  'Masked V-cycle CG',
  'Sine inverse',
  'Sine CG',
] as const
export type Method = (typeof methods)[number]

export const { dot, relative } = kernels

// Buffers belong to a plan. Reuse them across solves, copying the returned
// solution if it needs to survive the next call.
export function plan(g: Grid, method: Method) {
  const { n } = g
  const direct = method === 'Sine inverse'
  if (direct && g.excluded.length)
    throw Error('The direct sine inverse requires the complete square')
  const csr = method === 'CSR CG' ? sparse(g) : null
  const A = csr?.apply ?? g.apply
  const inverse =
    method === 'Masked V-cycle CG'
      ? hierarchy(n, g.excluded)
      : method === 'V-cycle CG'
        ? hierarchy(n)
        : direct || method === 'Sine CG'
          ? sine(n)
          : null
  const solver = kernels.iterationPlan(g, A, inverse, direct)
  return { solve: solver.solve, bytes: solver.bytes + (csr?.bytes ?? 0) }
}
