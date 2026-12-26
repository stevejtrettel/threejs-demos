import type { Branch, Coordinates, TrackingOptions, Transport } from './family.ts'
import { check, type Vector } from './rows.ts'

function distance(a: Vector, b: Vector) {
  let norm = 0
  for (let i = 0; i < a.length; i++) norm = Math.hypot(norm, a[i]! - b[i]!)
  return norm
}
const identity = (n: number) => Array.from({ length: n }, (_, i) => i)
const then = (first: readonly number[], next: readonly number[]) => first.map(i => next[i]!)
function positive(limit: number) {
  if (!Number.isSafeInteger(limit) || limit < 1)
    throw new RangeError('Expected a positive integer budget')
}

// Orbit of ONE regular seed under the specified based loops. Completeness
// of the fiber and validity of the tracking need independent evidence.
export function monodromy<B extends Branch>(
  seed: B,
  loops: readonly (readonly Coordinates[])[],
  {
    maxSheets = 64,
    tolerance = 1e-8,
    ...tracking
  }: TrackingOptions & { maxSheets?: number; tolerance?: number } = {},
) {
  positive(maxSheets)
  if (!(tolerance > 0 && Number.isFinite(tolerance)))
    throw new RangeError('Invalid matching tolerance')
  const base = seed.base
  const generators = loops.map(loop => {
    const vertices = loop.map(z => check(Float64Array.from(z), base.length))
    if (
      vertices.length < 2 ||
      distance(vertices[0]!, base) !== 0 ||
      distance(vertices.at(-1)!, base) !== 0
    )
      throw new RangeError('Expected loops at the seed parameter')
    return {
      vertices: Object.freeze(vertices),
      lifts: [] as Transport<B>[],
      permutation: [] as number[],
    }
  })
  const branches = [seed],
    roots = [seed.value]
  for (const branch of branches)
    for (const g of generators) {
      const lift = branch.transport(g.vertices, tracking)
      if (!lift.arrival)
        throw new RangeError('Incomplete lift. Inspect the individual branch transport')
      const z = lift.arrival.value
      const matches = roots.flatMap((q, i) => (distance(q, z) <= tolerance ? [i] : []))
      if (matches.length > 1) throw new RangeError('Ambiguous root match')
      if (!matches.length) {
        if (roots.length === maxSheets) throw new RangeError('Sheet budget exhausted')
        branches.push(lift.arrival)
        roots.push(z)
      }
      g.lifts.push(lift)
      g.permutation.push(matches[0] ?? roots.length - 1)
    }
  const n = roots.length
  for (const g of generators) {
    if (new Set(g.permutation).size !== n) throw new RangeError('Nonbijective numerical matching')
  }
  // Enumeration is optional. A small orbit can have a factorial-size group.
  function group(limit = 10000) {
    positive(limit)
    const elements = [identity(n)],
      seen = new Set([elements[0]!.join()])
    for (const p of elements)
      for (const g of generators) {
        const q = then(p, g.permutation)
        if (seen.has(q.join())) continue
        if (elements.length === limit) throw new RangeError('Group budget exhausted')
        seen.add(q.join())
        elements.push(q)
      }
    return elements
  }
  // Words are read in travel order. Reuse the generator lifts, including
  // their interiors. Equal permutations need not give equal braids.
  function route(word: readonly number[]) {
    const segments = word.map(i => {
      if (!Number.isInteger(i) || !generators[i]) throw new RangeError('Unknown loop')
      return generators[i]!
    })
    const permutations = [identity(n)]
    for (const g of segments) permutations.push(then(permutations.at(-1)!, g.permutation))
    for (const p of permutations) Object.freeze(p)
    Object.freeze(permutations)
    const permutation = permutations.at(-1)!
    const length = segments.length
    function at(t: number) {
      if (!(t >= 0 && t <= length)) throw new RangeError('Outside route')
      const i = Math.floor(t),
        labels = permutations[i]!
      if (t === i) return { parameter: base.slice(), points: labels.map(j => roots[j]!.slice()) }
      const g = segments[i]!
      const samples = labels.map(j => g.lifts[j]!.at((g.vertices.length - 1) * (t - i)))
      return { parameter: samples[0]!.input, points: samples.map(s => s.point) }
    }
    function arrival(i: number) {
      if (!Number.isInteger(i) || permutation[i] === undefined)
        throw new RangeError('Unknown sheet')
      return branches[permutation[i]!]!
    }
    return { at, arrival, length, permutation, permutations }
  }
  const actions = generators.map(g =>
    Object.freeze({
      ...g,
      lifts: Object.freeze(g.lifts),
      permutation: Object.freeze(g.permutation),
    }),
  )
  return {
    get roots() {
      return roots.map(p => p.slice())
    },
    generators: Object.freeze(actions),
    group,
    route,
  }
}
