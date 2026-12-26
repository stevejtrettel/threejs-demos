import { dot, shift, orthogonal, type V } from './rows.ts'
export type Row = [number, V]
export type System = (x: V) => Row[] | null
export type Node = {
  x: V
  tangent: V
  prediction: V
  iterations: number
  error: number
  orientation: number
  quality: number
  retries: number
}
const norm = (v: V) => Math.sqrt(dot(v, v))
const difference = (x: V, y: V) => shift(x, y, -1)
// With continuous tangent orientation a sign change of det[DF; tangent]
// brackets a loss of rank. Even-order zeros can still go undetected.
function orientation(rows: Row[]) {
  const a = rows.map(r => r[1].slice())
  let sign = 1
  for (let i = 0; i < a.length; i++) {
    let j = i
    for (let k = i + 1; k < a.length; k++) if (Math.abs(a[k]![i]!) > Math.abs(a[j]![i]!)) j = k
    if (j !== i) {
      const tmp = a[i]!
      a[i] = a[j]!
      a[j] = tmp
      sign *= -1
    }
    const pivot = a[i]!
    sign *= Math.sign(pivot[i]!)
    for (let k = i + 1; k < a.length; k++) {
      const row = a[k]!,
        s = row[i]! / pivot[i]!
      for (let l = i + 1; l < a.length; l++) row[l] = row[l]! - s * pivot[l]!
    }
  }
  return sign
}
export function differences(f: (x: V) => V | null, h = 6e-6): System {
  return x => {
    const y = f(x)
    if (!y) return null
    const rows: Row[] = y.map(v => [v, []])
    for (let i = 0; i < x.length; i++) {
      const d = h * Math.max(1, Math.abs(x[i]!))
      const delta = x.map((_, j) => (i === j ? d : 0))
      const a = f(shift(x, delta)),
        b = f(difference(x, delta))
      if (!a || !b) return null
      rows.forEach((r, j) => r[1].push((a[j]! - b[j]!) / (2 * d)))
    }
    return rows
  }
}
// The last equation keeps Newton in the normal plane of the predictor.
// The last orthogonalized row is also the oriented null vector of DF.
export function correct(system: System, prediction: V, normal: V, tolerance = 1e-10): Node | null {
  let x = prediction
  for (let iterations = 0; iterations <= 10; iterations++) {
    const rows = system(x)
    if (!rows) return null
    if (
      rows.length !== x.length - 1 ||
      rows.some(r => r[1].length !== x.length) ||
      normal.length !== x.length
    )
      throw Error('Expected n equations in n + 1 variables')
    const plane = dot(difference(x, prediction), normal)
    const augmented: Row[] = [...rows, [plane, normal]]
    const basis = orthogonal(augmented)
    if (!basis) return null
    const error = Math.max(...rows.map(r => Math.abs(r[0])))
    if (error < 10 * tolerance && basis.every(([v]) => Math.abs(v) < tolerance)) {
      // Smallest relative row innovation, a scale-free rank warning, not a condition number.
      const quality = Math.min(...rows.map(([, v], i) => Math.abs(dot(v, basis[i]![1])) / norm(v)))
      return {
        x,
        prediction,
        iterations,
        error,
        orientation: orientation(basis),
        quality,
        tangent: basis.at(-1)![1],
        retries: 0,
      }
    }
    for (const [f, v] of basis) x = shift(x, v, -f)
    if (!x.every(Number.isFinite)) return null
  }
  return null
}
/** Refine an oriented bracket where the last coordinate reverses. */
export function refineFold(
  system: System,
  a: Node,
  b: Node,
  iterations: number,
  tolerance: number,
) {
  const axis = a.x.length - 1
  let l = a,
    r = b
  for (let j = 0; j < iterations; j++) {
    const mid = correct(system, shift(l.x, difference(r.x, l.x), 0.5), l.tangent, tolerance)
    if (!mid) break
    if (mid.tangent[axis]! * l.tangent[axis]! > 0) l = mid
    else r = mid
  }
  return Math.abs(l.tangent[axis]!) < Math.abs(r.tangent[axis]!) ? l : r
}
export type Options = {
  step: number
  limit: number
  inside?: (x: V) => boolean
  minimum?: number
  tolerance?: number
  foldIterations?: number
}
export function trace(system: System, seed: V, direction: V, options: Options) {
  const { tolerance = 1e-10, foldIterations = 22 } = options
  if (!(
    tolerance > 0 &&
    Number.isFinite(tolerance) &&
    Number.isSafeInteger(foldIterations) &&
    foldIterations >= 0
  ))
    throw Error('Invalid correction or fold budget')
  const start = correct(system, seed, direction, tolerance)
  if (!start) throw Error('Seed correction failed. Check the domain, rank and initial direction.')
  const nodes = [start],
    folds: Node[] = []
  const { step, limit, inside, minimum = step / 4096 } = options
  if (!(
    step > 0 &&
    minimum > 0 &&
    Number.isFinite(step) &&
    Number.isSafeInteger(limit) &&
    limit > 0
  ))
    throw Error('Invalid tracking budget')
  let h = step,
    retries = 0,
    reason = 'step limit'
  const axis = seed.length - 1
  while (nodes.length < limit) {
    const a = nodes.at(-1)!
    const guess = shift(a.x, a.tangent, h)
    const b = correct(system, guess, a.tangent, tolerance)
    if (!b || dot(a.tangent, b.tangent) < 0.86 || norm(difference(b.x, guess)) > 0.28 * h) {
      h *= 0.5
      retries++
      if (h < minimum) {
        reason = 'correction stalled'
        break
      }
      continue
    }
    if (a.orientation !== b.orientation) {
      h *= 0.5
      retries++
      if (h < minimum) {
        reason = 'possible rank loss'
        break
      }
      continue
    }
    if (inside && !inside(b.x)) {
      reason = 'domain limit'
      break
    }
    b.retries = retries
    retries = 0
    if (a.tangent[axis] !== 0 && a.tangent[axis]! * b.tangent[axis]! <= 0) {
      folds.push(refineFold(system, a, b, foldIterations, tolerance))
    }
    nodes.push(b)
    h = Math.min(step, h * (b.iterations > 4 ? 0.75 : 1.3))
  }
  return { nodes, folds, reason }
}
