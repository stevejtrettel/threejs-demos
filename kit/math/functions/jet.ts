import type { Space } from './formula.ts'
import { maxJetVariables, monomials, type Monomials } from './monomials.ts'

/** The Taylor polynomial of a map at a point, truncated by total degree. */
export interface Jet {
  readonly source: Space
  readonly target: Space
  readonly point: readonly number[]
  readonly order: number
  readonly value: Float64Array
  /** The coefficient of hᵅ, which is the partial derivative divided by α!. */
  coefficient(...alpha: number[]): Float64Array
  partial(...alpha: number[]): Float64Array
  /** Evaluate the truncated polynomial at point + h, with no remainder estimate. */
  atOffset(h: ArrayLike<number>): Float64Array
}

/** Limits the numbers held at once, before allocating them. */
export const maxCoefficients = 4e6

/** Room for the coefficients of a jet, one block for each output. */
export function blankJet(source: Space, target: Space, order: number) {
  const terms = monomials(source.size, order)
  const size = terms.alpha.length
  if (size * target.size > maxCoefficients) throw new RangeError('Jet workspace budget exceeded')
  return { terms, size, data: new Float64Array(size * target.size) }
}

/** Construct an owned jet from ordinary Taylor coefficients. The zero
 * multi-index supplies the value. Copy each result before the next call. */
export function makeJet(
  source: Space,
  target: Space,
  point: ArrayLike<number>,
  order: number,
  coefficient: (...alpha: number[]) => ArrayLike<number>,
): Jet {
  if (
    point.length !== source.size ||
    source.size > maxJetVariables ||
    !Array.from(point).every(Number.isFinite)
  )
    throw new RangeError('Invalid jet center')
  const { terms, size, data } = blankJet(source, target, order)
  terms.alpha.forEach((powers, j) => {
    const c = coefficient(...powers)
    if (c.length !== target.size) throw new RangeError('Wrong coefficient dimension')
    for (let i = 0; i < target.size; i++) data[i * size + j] = c[i]!
  })
  if (!data.every(Number.isFinite)) throw new RangeError('Nonfinite Taylor coefficient')
  return ownedJet(source, target, point, order, data, terms)
}

/** Wrap checked coefficients. The jet takes ownership of `data`, and every
 * reading is a fresh copy. */
export function ownedJet(
  source: Space,
  target: Space,
  point: ArrayLike<number>,
  order: number,
  data: Float64Array,
  { alpha, slot }: Pick<Monomials, 'alpha' | 'slot'>,
): Jet {
  const size = alpha.length

  function read(j: number) {
    const result = new Float64Array(target.size)
    for (let i = 0; i < target.size; i++) result[i] = data[i * size + j]!
    return result
  }

  function partial(...powers: number[]) {
    const j = slot(...powers)
    const factorial = timesFactorial(1, powers)
    const result = read(j).map(c =>
      // From order 171 the factorial can overflow although the derivative does not.
      Number.isFinite(factorial) ? c * factorial : timesFactorial(c, powers),
    )
    if (!result.every(Number.isFinite)) throw new RangeError('Derivative overflow')
    return result
  }

  function atOffset(h: ArrayLike<number>) {
    if (h.length !== source.size) throw new RangeError('Wrong offset dimension')
    const result = read(0)
    for (let j = 1; j < size; j++) {
      let monomial = 1
      for (let i = 0; i < source.size; i++) monomial *= h[i]! ** alpha[j]![i]!
      for (let i = 0; i < target.size; i++) result[i]! += data[i * size + j]! * monomial
    }
    if (!result.every(Number.isFinite)) throw new RangeError('Taylor evaluation overflow')
    return result
  }

  return {
    source,
    target,
    point: Object.freeze(Array.from(point)),
    order,
    get value() {
      return read(0)
    },
    coefficient: (...powers) => read(slot(...powers)),
    partial,
    atOffset,
  }
}

/** c α!, where α! is the product of the factorials of the exponents. */
function timesFactorial(c: number, alpha: readonly number[]) {
  for (const r of alpha) for (let i = 2; i <= r; i++) c *= i
  return c
}
