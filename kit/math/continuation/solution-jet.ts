import { makeJet, type Formula, type Jet } from '../functions/index.ts'
import { seededTaylor } from '../functions/taylor.ts'
import type { Vector } from './rows.ts'

/**
 * The jet of the solution x of F(x) = 0, G(x) = u, for a jet u and the value of
 * x at its center. `both` is (F, G), and `solve` inverts its derivative there.
 *
 * Find x one degree at a time. In degree k its unknown terms enter the equations
 * only through that derivative. The rest of the degree k part comes from the
 * lower terms, and evaluating the equations with the unknown terms zero gives it.
 */
export function solutionJet(both: Formula, input: Jet, x: Vector, solve: (rhs: Vector) => Vector) {
  const { run, size, inputSize, outputSize, degree, alpha, slot } = seededTaylor(both, input)
  const m = both.target.size - input.target.size
  // Each coordinate has `size` coefficients in a row, sorted by degree.
  const terms = new Float64Array(inputSize)
  const values = new Float64Array(outputSize)
  x.forEach((value, i) => (terms[i * size] = value))

  let j = 1
  for (let k = 1; k <= input.order; k++) {
    run(terms, values)
    for (; j < size && degree[j] === k; j++) {
      const wanted = new Float64Array(both.target.size)
      wanted.set(input.coefficient(...alpha[j]!), m)
      const term = solve(wanted.map((t, i) => t - values[i * size + j]!))
      term.forEach((t, i) => (terms[i * size + j] = t))
    }
  }
  return makeJet(input.source, both.source, input.point, input.order, (...powers) => {
    const j = slot(...powers)
    return x.map((_, i) => terms[i * size + j]!)
  })
}
