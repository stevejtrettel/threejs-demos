import { maxCoefficients, ownedJet, type Jet } from './jet.ts'
import { monomials, type Monomials } from './monomials.ts'

const maxWork = 5e7

/** Substitute inner increments into an already computed outer jet. When both
 * definitions are available prefer jet(compose(g,f),x,k) for a single pass. */
export function composeJets(outer: Jet, inner: Jet): Jet {
  if (inner.target !== outer.source) throw new TypeError('Intermediate spaces differ')
  const center = inner.value
  if (outer.point.some((x, i) => x !== center[i])) throw new RangeError('Jet centers do not match')

  const order = Math.min(inner.order, outer.order)
  const terms = monomials(inner.source.size, order)
  const outerTerms = monomials(outer.source.size, order)
  const size = terms.alpha.length
  const count = outerTerms.alpha.length
  const outputs = outer.target.size
  if (size * (count + outputs) > maxCoefficients || terms.left.length * count > maxWork)
    throw new RangeError('Jet composition budget exceeded')

  const powers = incrementPowers(inner, terms, outerTerms)
  const result = new Float64Array(size * outputs)
  outerTerms.alpha.forEach((alpha, k) => {
    const c = outer.coefficient(...alpha)
    for (let i = 0; i < outputs; i++) {
      if (c[i] === 0) continue
      for (let j = 0; j < size; j++) result[i * size + j]! += c[i]! * powers[k * size + j]!
    }
  })
  if (!result.every(Number.isFinite)) throw new RangeError('Jet composition overflow')
  return ownedJet(inner.source, outer.target, inner.point, order, result, terms)
}

/** The series of δᵅ for each outer monomial, one block after another, where δ is
 * the inner jet without its value. Each is a component δᵢ times an earlier one,
 * so it costs one product. */
function incrementPowers(inner: Jet, terms: Monomials, outerTerms: Monomials) {
  const { alpha, left, right, offsets } = terms
  const size = alpha.length
  const inputs = alpha.map(powers => inner.coefficient(...powers))
  const series = new Float64Array(size * outerTerms.alpha.length)
  series[0] = 1
  for (let k = 1; k < outerTerms.alpha.length; k++) {
    const powers = outerTerms.alpha[k]!.slice()
    const axis = powers.findIndex(r => r > 0)
    powers[axis]! -= 1
    const lower = outerTerms.slot(...powers) * size
    for (let j = 1; j < size; j++) {
      let sum = 0
      // The products leave out β = 0, where δ vanishes.
      for (let p = offsets[j]!; p < offsets[j + 1]!; p++) {
        sum += inputs[left[p]!]![axis]! * series[lower + right[p]!]!
      }
      series[k * size + j] = sum
    }
  }
  return series
}
