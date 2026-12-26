import { Matrix } from '../linear/matrix.ts'
import { jacobian, stack } from './formula.ts'
import { compile } from './execute.ts'
import { linearize, type MathMap } from './maps.ts'

/** Prepare a joint value and dense Jacobian callback for Newton and fitting.
 * Each result owns its storage. A numerical map is linearized once per call. */
export function systemFromFormula(f: MathMap) {
  const n = f.source.size,
    m = f.target.size
  if ('nodes' in f) {
    const run = compile(stack(f, jacobian(f)))
    return (x: Float64Array) => {
      const out = new Float64Array(m * (n + 1))
      run(x, out)
      return { residual: out.subarray(0, m), jacobian: Matrix.view(out, m, n, m) }
    }
  }
  if (!f.linearize) throw new TypeError('Differential unavailable')
  return (x: Float64Array) => {
    const L = linearize(f, x)
    const J = new Matrix(m, n)
    const seed = new Float64Array(Math.min(m, n))
    if (m <= n) {
      for (let i = 0; i < m; i++) {
        seed[i] = 1
        L.pull(seed, J.row(i).data)
        seed[i] = 0
      }
    } else {
      const column = new Float64Array(m)
      for (let j = 0; j < n; j++) {
        seed[j] = 1
        L.push(seed, column)
        for (let i = 0; i < m; i++) J.set(i, j, column[i]!)
        seed[j] = 0
      }
    }
    return { residual: L.value.slice(), jacobian: J }
  }
}
