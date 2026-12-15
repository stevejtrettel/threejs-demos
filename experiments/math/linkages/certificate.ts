// A contraction test for this platform's original lengths. The decimal
// coordinates of the reference graph are exact tenths. Only proposing
// the box center and preconditioner uses approximate linear algebra.
import type { LiftSample } from './transport.ts'
import { platform } from './examples.ts'
import { check, factor, type Vector } from './rows.ts'

const S = 1_000_000_000_000n
const abs = (a: bigint) => (a < 0n ? -a : a)
const larger = (a: bigint, b: bigint) => (a > b ? a : b)
const rounded = (x: number) => BigInt(Math.round(x * Number(S)))
const numeric = (x: bigint) => Number(x) / Number(S)
const zero = (n: number) => Array<bigint>(n).fill(0n)
function tenths(x: number) {
  if (!Number.isSafeInteger(x * 10)) throw new TypeError('Expected tenths in the reference graph')
  return BigInt(x * 10) * (S / 10n)
}

// Bound the fixed-point map T(x)=x-YF(x) throughout an infinity-norm
// box of radius R/S. F consists of unscaled squared-distance equations.
function system() {
  const { graph, legs } = platform()
  const edges = [...graph.bars, ...legs]
  const n = edges.length
  const ref = graph.points.flat().map(tenths)
  const fixed = ref.slice(n)
  function node(proposal: Vector, input = new Float64Array(n) as Vector) {
    const center = Array.from(check(proposal, n), rounded)
    check(input, n)
    const offsets = Array.from(input, (x, i) => {
      if (!Number.isSafeInteger(x * 2 ** 24) || (i < graph.bars.length && x !== 0))
        throw new RangeError('Expected dyadic squared leg offsets and fixed frame')
      return BigInt(x * 2 ** 24) * ((S * S) / 2n ** 24n)
    })
    const q = [...center, ...fixed]
    const residual = zero(n),
      variation = zero(n)
    const J = edges.map(([a, b], i) => {
      const row = zero(n)
      let reference = 0n
      for (let k = 0; k < 3; k++) {
        const u = 3 * a + k,
          v = 3 * b + k
        const d = q[u]! - q[v]!,
          l = ref[u]! - ref[v]!
        reference += l * l
        residual[i] = residual[i]! + d * d - l * l
        if (u < n) row[u] = 2n * d
        if (v < n) row[v] = -2n * d
      }
      residual[i] = residual[i]! - offsets[i]!
      if (reference + offsets[i]! <= 0n) throw new RangeError('Nonpositive squared length')
      const moving = BigInt(Number(3 * a < n) + Number(3 * b < n))
      // For each axis the difference changes by at most moving*R.
      // Each free endpoint contributes twice that to the row sum.
      variation[i] = 6n * moving * moving
      return row
    })

    return { center, residual, variation, J, q }
  }
  type Node = ReturnType<typeof node>
  // H(c(t)) = (1-t)H(a) + t H(b) - t(1-t) * bow
  // when centers and squared lengths interpolate linearly.
  function bound(a: Node, b: Node, R: bigint) {
    if (R <= 0n) throw new RangeError('Expected positive radius')
    const bow = edges.map(([u, v]) => {
      let d = 0n
      for (let j = 0; j < 3; j++) {
        const k = 3 * u + j,
          l = 3 * v + j
        d += (a.q[k]! - b.q[k]! - a.q[l]! + b.q[l]!) ** 2n
      }
      return d
    })
    const A = factor(a.J.map((r, i) => Float64Array.from(r, (x, j) => numeric(x + b.J[i]![j]!) / 2)))
    if (A.rank !== n) throw new RangeError('Singular candidate')
    const Y = a.J.map((_, i) => {
      const e = new Float64Array(n)
      e[i] = 1
      return Array.from(A.transpose(e), rounded)
    })

    // From here, all inequalities use only integers. Q/S² bounds
    // ||I-Y DF||_infinity, and B/S³ bounds ||Y F(center)||_infinity.
    let Q = 0n,
      B = 0n
    for (let i = 0; i < n; i++) {
      const row = Y[i]!
      let variation = 0n,
        curve = 0n
      for (let k = 0; k < n; k++) {
        variation += abs(row[k]!) * a.variation[k]! * R
        curve += row[k]! * bow[k]!
      }
      // The Jacobian is affine along the chord, so its preconditioned
      // row norms are bounded by the larger of the two endpoint norms.
      for (const node of a === b ? [a] : [a, b]) {
        let sum = variation,
          offset = 0n
        for (let j = 0; j < n; j++) {
          offset += row[j]! * node.residual[j]!
          let entry = i === j ? S * S : 0n
          for (let k = 0; k < n; k++) entry -= row[k]! * node.J[k]![j]!
          sum += abs(entry)
        }
        Q = larger(Q, sum)
        B = larger(B, abs(offset) + (abs(curve) + 3n) / 4n)
      }
    }
    const margin = S * S - Q
    const unique = margin > 0n && B < R * margin
    return { unique, Q, B, Y, margin }
  }
  return { node, bound, graph, legs }
}

export function certifyPose(proposal: Vector, R = 10_000n) {
  const { node, bound, graph, legs } = system()
  const a = node(proposal)
  const { center } = a
  const { unique, Q, B, Y, margin } = bound(a, a, R)
  // For leg j, DF w = e_j. Bound w-Y e_j by q/(1-q) times
  // ||Y e_j||. The true derivative is 2*length_j*w, with positive factor.
  const signs = legs.map((_, leg) => {
    if (!unique) return 0
    const col = graph.bars.length + leg
    const bound = Y.reduce((m, row) => larger(m, abs(row[col]!)), 0n)
    const entry = Y[8]![col]! // z coordinate of joint 2
    return abs(entry) * margin > Q * bound ? (entry > 0n ? 1 : -1) : 0
  })
  const above = center.every((v, i) => i % 3 !== 2 || v > R)
  const below = center.every((v, i) => i % 3 !== 2 || v < -R)
  return { center, radius: R, scale: S, unique, above, below, signs, Q, B }
}

export function separate(boxes: readonly ReturnType<typeof certifyPose>[]) {
  return boxes.every((a, i) =>
    boxes.slice(0, i).every((b) => a.center.some((x, j) => abs(x - b.center[j]!) > a.radius + b.radius)),
  )
}

// Every slice is a box of the SAME radius around the moving center.
// At a join both proofs refer to exactly the same box and equations.
export function certifyTransport(samples: readonly LiftSample[], R = 500_000_000n) {
  if (samples.length < 2) throw new RangeError('Expected a polygonal lift')
  const { node, bound } = system()
  let a = node(samples[0]!.point, samples[0]!.input)
  let Q = 0n,
    B = 0n,
    valid = true
  let low = a.center[2]! - R
  for (let j = 1; j < samples.length; j++) {
    const sample = samples[j]!
    const b = node(sample.point, sample.input)
    for (const center of [a.center, b.center])
      for (let i = 2; i < center.length; i += 3) if (center[i]! - R < low) low = center[i]! - R
    const segment = bound(a, b, R)
    Q = larger(Q, segment.Q)
    B = larger(B, segment.B)
    valid &&= segment.unique
    a = b
  }
  return { valid, Q, B, scale: S, radius: R, low }
}

// Tie both tube ends to the original, tighter pose certificates. A
// successful lift can return to the same box or reach a disjoint one.
export function certifyLoop(samples: readonly LiftSample[], from: Vector, to: Vector) {
  const first = samples[0]!,
    last = samples.at(-1)!
  if (!first || !first.input.every((x) => x === 0) || !last.input.every((x) => x === 0))
    throw new RangeError('Expected a closed loop based at the reference lengths')
  const tube = certifyTransport(samples)
  const a = certifyPose(from),
    b = certifyPose(to)
  function contains(p: LiftSample, box: typeof a) {
    return box.unique && box.center.every((c, i) => abs(c - rounded(p.point[i]!)) + box.radius <= tube.radius)
  }
  const distinct = separate([a, b])
  const same = a.center.every((x, i) => x === b.center[i])
  const valid = tube.valid && contains(first, a) && contains(last, b) && (distinct || same)
  return { ...tube, valid, changed: valid && distinct }
}
