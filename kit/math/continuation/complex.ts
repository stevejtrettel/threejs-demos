import { components, holomorphicVariable, type ComplexExpr } from '../complex/formula.ts'
import { formula, space, type Jet, type Space } from '../functions/index.ts'
import type { Branch, BranchOptions, Coordinates } from './branch.ts'
import { family } from './family.ts'

export interface ComplexBranch extends Branch {
  /** The root as a jet in the real and imaginary parts of the parameter. */
  jet(order: number): Jet
}

/** The roots z of F(z, w) = 0 for complex z and w, where F is holomorphic. */
export function complexFamily(
  rootSpace: Space<2>,
  parameterSpace: Space<2>,
  build: (z: ComplexExpr, w: ComplexExpr) => ComplexExpr,
) {
  const both = space('root and parameter', 4)
  const equations = formula(both, space('complex residual', 2), (x, y, u, v) =>
    components(build(holomorphicVariable(x, y), holomorphicVariable(u, v))),
  )
  const roots = family(rootSpace, parameterSpace, equations, local =>
    Object.assign(local, {
      jet: (order: number) =>
        holomorphicJet(parameterSpace, local.base, local.series([1, 0], order)),
    }),
  )
  const branch = (z: Coordinates, w: Coordinates, options?: BranchOptions): ComplexBranch =>
    roots.branch(z, w, options)
  return { ...roots, branch }
}

/**
 * The jet of a holomorphic function Σ cₖhᵏ in the two real variables h = a + ib.
 * Its series along the real axis has the same coefficients cₖ, and by the
 * binomial theorem they give every mixed term. For k = m + n,
 *
 *     the coefficient of aᵐbⁿ is (k choose n) iⁿ cₖ, and ∂ᵏ/∂aᵐ∂bⁿ is k! iⁿ cₖ.
 */
function holomorphicJet(source: Space, center: Float64Array, series: Jet): Jet {
  const { order, target } = series
  const c = Array.from({ length: order + 1 }, (_, k) => series.coefficient(k))

  function term(powers: number[], multiple: (m: number, n: number) => number) {
    const [m, n] = powers as [number, number]
    const valid = powers.length === 2 && powers.every(r => Number.isInteger(r) && r >= 0)
    if (!valid || m + n > order) throw new RangeError('Expected two powers within the jet order')
    let [x, y] = c[m + n] as unknown as [number, number]
    for (let turns = 0; turns < n % 4; turns++) [x, y] = [-y, x]
    const s = multiple(m, n)
    return finitePair(s * x, s * y)
  }

  return {
    source,
    target,
    order,
    point: Object.freeze(Array.from(center)),
    get value() {
      return c[0]!.slice()
    },
    coefficient: (...powers) => term(powers, choices),
    partial: (...powers) => term(powers, (m, n) => factorial(m + n)),
    atOffset(h) {
      if (h.length !== 2) throw new RangeError('Expected a complex offset')
      const [a, b] = [h[0]!, h[1]!]
      let x = 0
      let y = 0
      for (let k = order; k >= 0; k--) {
        const [re, im] = c[k] as unknown as [number, number]
        ;[x, y] = [re + a * x - b * y, im + a * y + b * x]
      }
      return finitePair(x, y)
    },
  }
}

function finitePair(x: number, y: number) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new RangeError('Jet overflow')
  return Float64Array.of(x, y)
}

function factorial(k: number) {
  let product = 1
  for (let j = 2; j <= k; j++) product *= j
  return product
}

/** The binomial coefficient m + n choose n. */
function choices(m: number, n: number) {
  let count = 1
  for (let j = 1; j <= Math.min(m, n); j++) count = (count * (m + n - j + 1)) / j
  return count
}
