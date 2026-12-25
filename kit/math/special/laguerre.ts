import { checkOrder, finite } from './orders.ts'

/**
 * The generalized Laguerre polynomial L_n^{(α)}(x), for real α > −1, by the
 * recurrence in DLMF 18.9.1 and Table 18.9.1. L_n^{(0)} is the plain L_n.
 *
 * This is the modern normalization, L_n^{(α)}(0) = C(n + α, n). Older physics
 * books multiply it by (n + α)!.
 */
export function laguerre(n: number, alpha: number, x: number) {
  checkOrder('degree', n, 0)
  if (!(alpha > -1 && Number.isFinite(alpha))) throw new RangeError('Expected a finite α > −1')
  finite(x, 'laguerre', n, alpha, x)
  let previous = 0
  let current = 1
  for (let k = 0; k < n; k++) {
    const next = ((2 * k + 1 + alpha - x) * current - (k + alpha) * previous) / (k + 1)
    previous = current
    current = next
  }
  return finite(current, 'laguerre', n, alpha, x)
}
