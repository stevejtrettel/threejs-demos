// Follow the graph of an observable on a regular implicit curve. The existing
// pseudo-arclength tracker and corrector are pure arithmetic, shared with the
// continuation demo. Its last coordinate must be the parameter being watched.
import {
  evaluate,
  prepareLinearization,
  stack,
  real,
  type NumericalMap,
  type Formula,
} from 'kit/math/functions'
import {
  correct,
  trace,
  refineFold,
  type Node,
  type Row,
  type System,
} from '../../../demos/_shared/equations/branch.ts'
import { dot, shift } from '../../../demos/_shared/equations/rows.ts'
import { check, type Vector } from './rows.ts'
import { levelSet } from './implicit.ts'

export interface Tracking {
  step?: number
  limit?: number
  direction?: 1 | -1
}
export interface Sample {
  // Cumulative chord length in the combined (position, reading) coordinates.
  s: number
  point: Vector
  value: number
  rate: number
  error: number
}

function graphSystem(F: Formula, g: Formula): System {
  const n = F.source.size
  if (F.target.size !== n - 1 || g.source !== F.source || g.target.size !== 1)
    throw new TypeError('Expected a curve with one scalar observation')
  const at = prepareLinearization(stack(F, g))
  const seed = new Float64Array(n),
    row = new Float64Array(n)
  return (p) => {
    const L = at(Float64Array.from(p.slice(0, n)))
    const rows: Row[] = []
    for (let i = 0; i < n; i++) {
      seed[i] = 1
      try {
        L.pull(seed, row)
      } finally {
        seed[i] = 0
      }
      const last = i === n - 1
      rows.push([L.value[i]! - (last ? p[n]! : 0), [...row, last ? -1 : 0]])
    }
    return rows
  }
}

const tolerance = 1e-13
const sub = (a: number[], b: number[]) => shift(a, b, -1)
const dist = (a: number[], b: number[]) => Math.hypot(...sub(a, b))

export function follow(
  F: Formula,
  g: Formula,
  seed: Vector,
  { step = 0.08, limit = 1000, direction = 1 }: Tracking = {},
) {
  const system = graphSystem(F, g),
    n = F.source.size
  if (direction !== 1 && direction !== -1) throw new RangeError('Invalid orientation')
  const start = [...check(seed, n), evaluate(g, seed)[0]!]
  const axis = start.map((_, i) => (i === n ? direction : 0))
  const initial = correct(system, start, axis, tolerance)
  if (!initial || dist(initial.x, start) > 1e-9)
    throw new RangeError('Expected a regular seed away from a turning point')

  // A close approach in the plot is insufficient. Bracket a forward crossing
  // of the initial normal plane and correct it in the full configuration space.
  let prev = initial.x,
    departed = false,
    closed = false
  const result = trace(system, initial.x, initial.tangent, {
    step,
    limit,
    tolerance,
    foldIterations: 40,
    inside(x) {
      const a = dot(sub(prev, initial.x), initial.tangent),
        b = dot(sub(x, initial.x), initial.tangent)
      if (departed && a < 0 && b >= 0 && dist(x, initial.x) < 2 * step) {
        const prediction = shift(prev, sub(x, prev), -a / (b - a))
        const end = correct(system, prediction, initial.tangent, tolerance)
        if (
          end &&
          dist(end.x, initial.x) < 1e-8 &&
          end.orientation === initial.orientation &&
          dot(sub(x, prev), initial.tangent) > 0.9 * dist(x, prev)
        ) {
          closed = true
          return false
        }
      }
      if (a > 0 && b <= 0) departed = true
      prev = x
      return true
    },
  })
  const raw = result.nodes
  if (closed) raw.push(initial)

  // Split the samples at refined extrema so a level close to a turn can
  // intersect twice within a single original step.
  const nodes: Node[] = [],
    arc: number[] = [],
    turns: number[] = []
  function append(b: Node) {
    const a = nodes.at(-1)
    const length = a ? dist(a.x, b.x) : 0
    if (a && length < 1e-11) return
    arc.push((arc.at(-1) ?? 0) + length)
    nodes.push(b)
  }
  append(raw[0]!)
  for (let i = 1; i < raw.length; i++) {
    const a = raw[i - 1]!,
      b = raw[i]!
    if (a.tangent[n] !== 0 && a.tangent[n]! * b.tangent[n]! <= 0) {
      // The final step to the initial section was clipped before the
      // tracker could examine it, so handle a last turn on that step here.
      const turn = result.folds[turns.length] ?? refineFold(system, a, b, 40, tolerance)
      if (Math.abs(turn.tangent[n]!) > 1e-8) throw new RangeError('Unresolved turning point')
      append(turn)
      turns.push(nodes.length - 1)
    }
    append(b)
  }
  const length = arc.at(-1)!
  function sample(node: Node, s: number): Sample {
    return {
      s,
      point: Float64Array.from(node.x.slice(0, n)),
      value: node.x[n]!,
      rate: node.tangent[n]!,
      error: node.error,
    }
  }
  const samples = nodes.map((node, i) => sample(node, arc[i]!))
  const folds = turns.map((i) => samples[i]!)
  function locate(s: number) {
    if (!(s >= 0 && s <= length)) throw new RangeError('Outside traced arc')
    let lo = 0,
      hi = nodes.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (arc[mid]! <= s) lo = mid
      else hi = mid
    }
    if (s === arc[lo]) return { node: nodes[lo]! }
    if (s === arc[hi]) return { node: nodes[hi]! }
    const a = nodes[lo]!,
      b = nodes[hi]!
    const h = arc[hi]! - arc[lo]!,
      chord = sub(b.x, a.x)
    const prediction = shift(a.x, chord, (s - arc[lo]!) / h)
    const x = correct(
      system,
      prediction,
      chord.map((z) => z / h),
      tolerance,
    )
    if (!x || dist(x.x, prediction) > 0.3 * h || dot(x.tangent, a.tangent) < 0.85)
      throw new RangeError('Unresolved interpolation')
    return { node: x, speed: h / dot(chord, x.tangent) }
  }
  function at(s: number) {
    return sample(locate(s).node, s)
  }

  // Position as a piecewise-smooth function of the displayed chord coordinate.
  // Inside an interval the corrected point satisfies e · (x-a) = s-s_a,
  // with e the unit chord. The unit tangent must be rescaled accordingly.
  const path: NumericalMap = {
    source: real,
    target: F.source,
    run(input, out) {
      if (out.length !== n) throw new RangeError('Wrong output size')
      out.set(at(check(input, 1)[0]!).point)
    },
    linearize(input) {
      const s = check(input, 1)[0]!
      const { node, speed } = locate(s)
      if (speed === undefined) throw new RangeError('Chord coordinate derivative unavailable at a knot')
      const v = node.tangent.slice(0, n).map((t) => t * speed)
      return {
        value: sample(node, s).point,
        push(seed, out) {
          const scale = check(seed, 1)[0]!
          if (out.length !== n) throw new RangeError('Wrong output size')
          for (let i = 0; i < n; i++) out[i] = v[i]! * scale
        },
        pull(seed, out) {
          if (out.length !== 1) throw new RangeError('Wrong output size')
          check(seed, n)
          let sum = 0
          for (let i = 0; i < n; i++) sum += seed[i]! * v[i]!
          out[0] = sum
        },
      }
    },
  }
  function crossings(value: number) {
    if (!Number.isFinite(value)) throw new RangeError('Expected finite reading')
    const matches: Sample[] = []
    for (let i = 0; i < samples.length; i++) {
      const a = samples[i]!,
        b = samples[i + 1]
      if (Math.abs(a.value - value) <= 1e-11) {
        if (b || !closed) matches.push(a)
        continue
      }
      if (!b || Math.abs(b.value - value) <= 1e-11 || (a.value - value) * (b.value - value) >= 0)
        continue
      let left = a,
        right = b
      for (let j = 0; j < 44; j++) {
        const mid = at((left.s + right.s) / 2)
        if ((mid.value - value) * (left.value - value) > 0) left = mid
        else right = mid
        if (right.s - left.s < 1e-12) break
      }
      const hit = Math.abs(left.value - value) < Math.abs(right.value - value) ? left : right
      if (Math.abs(hit.value - value) > 1e-9) throw new RangeError('Unresolved level crossing')
      matches.push(hit)
    }
    return matches
  }
  return { samples, folds, at, path, crossings, length, reason: closed ? 'closed' : result.reason }
}

// At a stationary reading, the unit-speed tangent line in pose space gives
// the same second derivative as arclength. Verify that it is nonzero.
export function turningJet(F: Formula, g: Formula, turn: Sample) {
  const curve = levelSet(F)
  const C = curve.chart(turn.point)
  if (C.origin.length !== 1) throw new RangeError('Expected a regular curve')
  const j = C.series(Float64Array.of(1), 2).observe(g)
  return { first: j.partial(1)[0]!, second: j.partial(2)[0]! }
}
