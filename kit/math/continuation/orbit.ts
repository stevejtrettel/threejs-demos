import type { Branch, Coordinates, Transport } from './branch.ts'
import { check, type Vector } from './rows.ts'
import type { TrackingOptions } from './transport.ts'

interface MatchingOptions {
  /** Stop with an error if the orbit has more roots than this. */
  maxSheets?: number
  /** Roots closer than this are the same. */
  tolerance?: number
}

/** A loop of parameters, and what transport around it does to each root. */
interface Generator<B extends Branch> {
  vertices: readonly Vector[]
  /** The lift that starts at each root. */
  lifts: Transport<B>[]
  /** The number of the root where each lift ends. */
  permutation: number[]
}

/**
 * The orbit of one root under transport around some loops, and the permutations
 * of the orbit that they make.
 *
 * This finds the roots that the loops connect to the seed. There may be others,
 * and nothing here can tell. Nor does it prove that the lifts were tracked well.
 */
export function monodromy<B extends Branch>(
  seed: B,
  loops: readonly (readonly Coordinates[])[],
  { maxSheets = 64, tolerance = 1e-8, ...tracking }: TrackingOptions & MatchingOptions = {},
) {
  requireBudget(maxSheets)
  if (!(tolerance > 0 && Number.isFinite(tolerance)))
    throw new RangeError('Invalid matching tolerance')
  const base = seed.base
  const generators: Generator<B>[] = loops.map(loop => ({
    vertices: basedLoop(loop, base),
    lifts: [],
    permutation: [],
  }))

  const branches = [seed]
  const roots = [seed.value]
  /** The number of the root where a branch arrived. A new root joins the list. */
  function numberOf(arrival: B) {
    const z = arrival.value
    const matches = [...roots.keys()].filter(i => distance(roots[i]!, z) <= tolerance)
    if (matches.length > 1) throw new RangeError('Ambiguous root match')
    if (matches.length === 1) return matches[0]!
    if (roots.length === maxSheets) throw new RangeError('Sheet budget exhausted')
    branches.push(arrival)
    return roots.push(z) - 1
  }
  // The list grows during the loop, which ends when every root has gone around
  // every generator.
  for (const branch of branches) {
    for (const { vertices, lifts, permutation } of generators) {
      const lift = branch.transport(vertices, tracking)
      if (!lift.arrival)
        throw new RangeError('Incomplete lift. Inspect the individual branch transport')
      permutation.push(numberOf(lift.arrival))
      lifts.push(lift)
    }
  }
  if (generators.some(g => new Set(g.permutation).size !== roots.length))
    throw new RangeError('Nonbijective numerical matching')

  /** Go around several loops, one after the other from left to right, in one unit
   * of time each. This only looks up the lifts found already. Two words can
   * have the same permutation and still move the roots along different braids. */
  function route(word: readonly number[]) {
    const journey = word.map(i => {
      if (!generators[i]) throw new RangeError('Unknown loop')
      return generators[i]
    })
    const permutations = [identity(roots.length)]
    for (const g of journey) permutations.push(then(permutations.at(-1)!, g.permutation))
    for (const p of permutations) Object.freeze(p)
    Object.freeze(permutations)
    const permutation = permutations.at(-1)!

    /** The parameter, and the roots in the order in which they started. */
    function at(t: number) {
      if (!(t >= 0 && t <= journey.length)) throw new RangeError('Outside route')
      const i = Math.floor(t)
      const places = permutations[i]!
      if (t === i) return { parameter: base.slice(), points: places.map(j => roots[j]!.slice()) }
      const { vertices, lifts } = journey[i]!
      const samples = places.map(j => lifts[j]!.at((vertices.length - 1) * (t - i)))
      return { parameter: samples[0]!.input, points: samples.map(s => s.point) }
    }

    /** The branch on which the root with this number ends. */
    function arrival(i: number) {
      if (permutation[i] === undefined) throw new RangeError('Unknown sheet')
      return branches[permutation[i]]!
    }

    return { at, arrival, length: journey.length, permutation, permutations }
  }

  return {
    get roots() {
      return roots.map(z => z.slice())
    },
    generators: Object.freeze(
      generators.map(({ vertices, lifts, permutation }) =>
        Object.freeze({
          vertices,
          lifts: Object.freeze(lifts),
          permutation: Object.freeze(permutation),
        }),
      ),
    ),
    /** Every permutation that the loops generate. There can be n! of them. */
    group: (limit = 10000) =>
      generatedGroup(
        generators.map(g => g.permutation),
        roots.length,
        limit,
      ),
    route,
  }
}

function requireBudget(limit: number) {
  if (!Number.isSafeInteger(limit) || limit < 1)
    throw new RangeError('Expected a positive integer budget')
}

function basedLoop(loop: readonly Coordinates[], base: Vector) {
  const vertices = loop.map(w => check(Float64Array.from(w), base.length))
  const [first, last] = [vertices[0], vertices.at(-1)]
  if (vertices.length < 2 || distance(first!, base) !== 0 || distance(last!, base) !== 0)
    throw new RangeError('Expected loops at the seed parameter')
  return Object.freeze(vertices)
}

function distance(a: Vector, b: Vector) {
  let length = 0
  for (let i = 0; i < a.length; i++) length = Math.hypot(length, a[i]! - b[i]!)
  return length
}

/** A permutation is the list of the places to which 0, 1, 2, … go. */
type Permutation = readonly number[]

function identity(n: number) {
  return Array.from({ length: n }, (_, i) => i)
}

function then(first: Permutation, next: Permutation) {
  return first.map(i => next[i]!)
}

function generatedGroup(generators: readonly Permutation[], n: number, limit: number) {
  requireBudget(limit)
  const elements = [identity(n)]
  const seen = new Set([elements[0]!.join()])
  // Every element found is multiplied by every generator in its turn.
  for (const element of elements) {
    for (const generator of generators) {
      const product = then(element, generator)
      if (seen.has(product.join())) continue
      if (elements.length === limit) throw new RangeError('Group budget exhausted')
      seen.add(product.join())
      elements.push(product)
    }
  }
  return elements
}
