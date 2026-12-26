import { compile, compileLinearization, type Formula } from '../functions/index.ts'
import { check, type Vector } from './rows.ts'

/** A formula prepared for solving equations: its value, and the rows of its
 * derivative, one for each output. */
export function equations(F: Formula) {
  const n = F.source.size
  const m = F.target.size
  const run = compile(F)
  const linearize = compileLinearization(F)

  function value(x: Vector) {
    const out = new Float64Array(m)
    run(check(x, n), out)
    return out
  }

  /** Each row is one pass of reverse differentiation. */
  function jacobian(x: Vector) {
    const { value, pull } = linearize(check(x, n))
    const output = new Float64Array(m)
    const rows = Array.from({ length: m }, (_, i) => {
      output.fill(0)
      output[i] = 1
      const row = new Float64Array(n)
      pull(output, row)
      return row
    })
    return { value, rows }
  }

  return { value, jacobian }
}

export type Equations = ReturnType<typeof equations>
