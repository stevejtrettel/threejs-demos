// Lift a prescribed polygon through a locally invertible map. One time
// unit per edge. A continuation attempt may return only a prefix.
import { real, type Formula, type NumericalMap } from '../functions/index.ts'
import { evaluator } from './implicit.ts'
import { check, dot, factor, max, type Vector } from './rows.ts'

export interface LiftSample {
  t: number
  input: Vector
  point: Vector
  error: number
}

const sub = (a: Vector, b: Vector) => a.map((v, i) => v - b[i]!)
const mix = (a: Vector, b: Vector, t: number) => a.map((v, i) => v + t * (b[i]! - v))

export function liftPath(
  map: Formula,
  seed: Vector,
  vertices: readonly Vector[],
  { steps = 32, refinements = 12 }: { steps?: number; refinements?: number } = {},
) {
  const n = map.source.size
  if (map.target.size !== n || vertices.length < 2)
    throw new TypeError('Expected a square map and a path')
  if (
    !Number.isSafeInteger(steps) ||
    steps < 1 ||
    !Number.isInteger(refinements) ||
    refinements < 0 ||
    refinements > 30
  )
    throw new RangeError('Invalid step budget')
  const path = vertices.map(v => check(v, n).slice())
  const f = evaluator(map)
  const tol = 1e-12
  function correct(t: number, input: Vector, guess: Vector) {
    let point: Vector = guess.slice()
    for (let i = 0; i < 9; i++) {
      const { value, rows } = f.jacobian(point)
      if (!value.every(Number.isFinite) || rows.some(r => !r.every(Number.isFinite))) return
      const residual = sub(input, value),
        error = max(residual)
      const A = factor(rows)
      if (A.rank < n) return
      const dx = A.solve(residual)
      if (error <= tol && max(dx) <= tol)
        return { sample: { t, input, point, error }, solve: A.solve }
      point = point.map((x, k) => x + dx[k]!)
    }
  }
  const start = correct(0, path[0]!, check(seed, n))
  if (!start || max(sub(start.sample.point, seed)) > 1e-9)
    throw new RangeError('Expected a regular seed over the first vertex')
  const samples: LiftSample[] = [start.sample]
  let current = start
  function advance(t: number, input: Vector, depth: number): boolean {
    const prev = current.sample
    const delta = sub(input, prev.input),
      v = current.solve(delta)
    const predicted = prev.point.map((x, i) => x + v[i]!)
    const next = correct(t, input, predicted)
    // Secant and both endpoint velocities should agree locally. These
    // checks are numerical heuristics. Certification is a separate pass.
    if (next) {
      const scale = Math.max(1e-12, max(v))
      if (
        max(sub(next.sample.point, predicted)) <= 0.2 * scale &&
        max(sub(next.solve(delta), v)) <= 0.4 * scale
      ) {
        samples.push(next.sample)
        current = next
        return true
      }
    }
    const mid = (prev.t + t) / 2
    return (
      depth > 0 &&
      mid > prev.t &&
      mid < t &&
      advance(mid, mix(prev.input, input, 0.5), depth - 1) &&
      advance(t, input, depth - 1)
    )
  }
  outer: for (let i = 1; i < path.length; i++) {
    for (let j = 1; j <= steps; j++) {
      const target = j === steps ? path[i]! : mix(path[i - 1]!, path[i]!, j / steps)
      if (!advance(i - 1 + j / steps, target, refinements)) break outer
    }
  }
  const end = samples.at(-1)!
  const complete = end.t === path.length - 1
  function at(t: number): LiftSample {
    if (!(t >= 0 && t <= end.t)) throw new RangeError('Outside lifted path')
    let a = 0,
      b = samples.length - 1
    while (b - a > 1) {
      const k = (a + b) >> 1
      if (samples[k]!.t < t) a = k
      else b = k
    }
    const p = samples[a]!,
      q = samples[b]!
    if (t === p.t) return p
    if (t === q.t) return q
    const u = (t - p.t) / (q.t - p.t)
    const hit = correct(t, mix(p.input, q.input, u), mix(p.point, q.point, u))
    if (!hit) throw new RangeError('Unresolved interior point')
    return hit.sample
  }
  const lifted: NumericalMap = {
    source: real,
    target: map.source,
    run(x, out) {
      out.set(at(check(x, 1)[0]!).point)
    },
    linearize(x) {
      const t = check(x, 1)[0]!,
        i = Math.floor(t)
      const { point } = at(t)
      if (t === i || t === end.t) throw new RangeError('Choose an interior point of an edge')
      const A = factor(f.jacobian(point).rows)
      if (A.rank < n) throw new RangeError('Singular lift')
      const velocity = A.solve(sub(path[i + 1]!, path[i]!))
      return {
        value: point.slice(),
        push(v, out) {
          const c = check(v, 1)[0]!
          for (let k = 0; k < n; k++) out[k] = c * velocity[k]!
        },
        pull(w, out) {
          out[0] = dot(velocity, check(w, n))
        },
      }
    },
  }
  return { samples, end, complete, at, lifted }
}
