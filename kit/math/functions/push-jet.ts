import { real, type Formula, type Space } from './formula.ts'
import { blankJet, makeJet, ownedJet, type Jet } from './jet.ts'
import type { MathMap } from './maps.ts'
import { maxJetVariables } from './monomials.ts'
import { seededTaylor, taylor } from './taylor.ts'

/** One owned multivariate jet. Prepare taylor(f,k) once when sampling many points. */
export function jet(f: MathMap, point: ArrayLike<number>, k: number): Jet {
  if ('nodes' in f) return taylor(f, k).at(point)
  return pushJet(f, seedJet(f.source, point, k))
}

/** Taylor series of t ↦ f(point + t direction), centered at t=0. */
export function series(
  f: MathMap,
  point: ArrayLike<number>,
  direction: ArrayLike<number>,
  k: number,
): Jet {
  return pushJet(f, seedJet(f.source, point, k, direction))
}

/** The jet of the identity at a point, or of the line t ↦ point + t direction. */
function seedJet(
  target: Space,
  point: ArrayLike<number>,
  order: number,
  direction?: ArrayLike<number>,
) {
  if (point.length !== target.size || (direction && direction.length !== target.size))
    throw new RangeError('Wrong seed dimension')
  const source = direction ? real : target
  if (source.size > maxJetVariables) throw new RangeError('Use a path for large inputs')
  const { terms, size, data } = blankJet(source, target, order)
  for (let i = 0; i < target.size; i++) {
    data[i * size] = point[i]!
    if (order === 0) continue
    if (direction) data[i * size + 1] = direction[i]!
    else data[i * size + 1 + i] = 1
  }
  if (!data.every(Number.isFinite)) throw new RangeError('Nonfinite seed')
  return ownedJet(source, target, direction ? [0] : point, order, data, terms)
}

/** Push an entire input germ through a map, retaining the independent
 * variables, center and order. A first differential can only supply order 1. */
export function pushJet(f: MathMap, input: Jet): Jet {
  if (input.target !== f.source) throw new TypeError('Intermediate spaces differ')
  if ('nodes' in f) return pushThroughFormula(f, input)

  const { source, point, order } = input
  if (order === 0) {
    const out = new Float64Array(f.target.size)
    f.run(input.value, out)
    return makeJet(source, f.target, point, 0, () => out)
  }
  if (order === 1 && f.linearize) {
    const L = f.linearize(input.value)
    const out = new Float64Array(f.target.size)
    return makeJet(source, f.target, point, 1, (...alpha) => {
      if (alpha.every(r => r === 0)) return L.value
      L.push(input.coefficient(...alpha), out)
      return out
    })
  }
  if (!f.pushJet) throw new TypeError('Taylor rule unavailable at order ' + order)
  const result = f.pushJet(input)
  if (
    result.source !== source ||
    result.target !== f.target ||
    result.order !== order ||
    result.point.length !== point.length ||
    point.some((x, i) => x !== result.point[i])
  )
    throw new TypeError('Taylor rule changed spaces, center or order')
  return result
}

function pushThroughFormula(f: Formula, input: Jet) {
  const plan = seededTaylor(f, input)
  const packed = new Float64Array(plan.inputSize)
  plan.alpha.forEach((powers, j) => {
    const c = input.coefficient(...powers)
    for (let i = 0; i < c.length; i++) packed[i * plan.size + j] = c[i]!
  })
  const data = new Float64Array(plan.outputSize)
  plan.run(packed, data)
  return ownedJet(input.source, f.target, input.point, input.order, data, plan)
}
