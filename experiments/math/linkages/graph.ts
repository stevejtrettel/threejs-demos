import { formula, space, type Expr } from 'kit/math/functions'
import { levelSet } from './implicit.ts'
import { check, type Vector } from './rows.ts'

export type Edge = readonly [number, number]
export interface Graph {
  points: readonly (readonly number[])[]
  pins: readonly number[]
  bars: readonly Edge[]
  lengths?: readonly number[]
}

// With no explicit lengths the supplied assembly calibrates every bar.
// One point per joint. Crossings are not joints unless the graph says so.
export function linkage(graph: Graph) {
  const points = graph.points.map((p) => p.slice())
  const dim = points[0]?.length ?? 0
  if ((dim !== 2 && dim !== 3) || points.some((p) => p.length !== dim || !p.every(Number.isFinite)))
    throw new RangeError('Expected finite planar or spatial joints')
  function joint(i: number) {
    if (!Number.isInteger(i) || !points[i]) throw new RangeError('Unknown joint')
    return i
  }
  const pins = new Set(graph.pins.map(joint))
  const free: number[] = []
  const offset = points.map((p, i) => {
    if (pins.has(i)) return -1
    const k = free.length
    free.push(...p)
    return k
  })
  const seed = Float64Array.from(free),
    coords = space('free joint positions', free.length)
  function edge([a, b]: Edge): Edge {
    if (a === b) throw new RangeError('Self-loop')
    return [joint(a), joint(b)]
  }
  const bars = graph.bars.map(edge)
  if (graph.lengths && graph.lengths.length !== bars.length)
    throw new RangeError('Expected one length per bar')
  const lengths = bars.map(([a, b], i) => {
    const len = Math.hypot(...points[a]!.map((x, j) => x - points[b]![j]!))
    const l = graph.lengths?.[i] ?? len
    if (!(l > 0 && Number.isFinite(l))) throw new RangeError('Invalid bar length')
    if (pins.has(a) && pins.has(b) && Math.abs(len - l) > 1e-11)
      throw new RangeError('Incompatible fixed bar')
    return l
  })
  const active = bars.flatMap(([a, b], i) => (pins.has(a) && pins.has(b) ? [] : [i]))
  function axis(q: Expr[], i: number, j: number) {
    const k = offset[i]!
    return k < 0 ? q[0]!.constant(points[i]![j]!) : q[k + j]!
  }
  function squared(q: Expr[], [a, b]: Edge) {
    return points[a]!.map((_, j) =>
      axis(q, a, j)
        .sub(axis(q, b, j))
        .square(),
    ).reduce((x, y) => x.add(y))
  }
  const constraints = formula(coords, space('scaled bar residuals', active.length), (...q) =>
    active.map((i) => {
      const l = lengths[i]!
      return squared(q, bars[i]!)
        .sub(l * l)
        .div(2 * l)
    }),
  )
  function distances(edges: readonly Edge[]) {
    return formula(coords, space('lengths', edges.length), (...q) =>
      edges.map((e) => squared(q, edge(e)).sqrt()),
    )
  }
  const ambient = space('ambient position', Number(dim))
  function position(i: number) {
    joint(i)
    return formula(coords, ambient, (...q) => points[i]!.map((_, j) => axis(q, i, j)))
  }
  function unpack(x: Vector) {
    check(x, free.length)
    return points.map((p, i) => p.map((v, j) => (pins.has(i) ? v : x[offset[i]! + j]!)))
  }
  return {
    seed,
    coords,
    constraints,
    distances,
    position,
    unpack,
    active,
    lengths,
    ...levelSet(constraints),
  }
}
