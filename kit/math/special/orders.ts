import { EvaluationError } from '../domain.ts'

export function checkOrder(name: string, n: number, least: number, most = Number.MAX_SAFE_INTEGER) {
  if (Number.isInteger(n) && n >= least && n <= most) return
  const range = most === Number.MAX_SAFE_INTEGER ? `at least ${least}` : `from ${least} to ${most}`
  throw new RangeError(`Expected an integer ${name} ${range}, received ${n}`)
}

/** Reject an infinite argument or an overflowed result at the point that caused it. */
export function finite(value: number, operation: string, ...at: number[]) {
  if (!Number.isFinite(value)) throw new EvaluationError('nonfinite', operation, ...at)
  return value
}
