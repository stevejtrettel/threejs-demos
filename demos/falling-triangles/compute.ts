import { RegularizedStepper } from 'kit/subjects/three-body'
import { freeFallStart, equalMassGravity, escapeCandidate, longestSide } from './free-fall.ts'
import type { Point } from './map.ts'

export const horizon = 80
export const stride = 7
export const cutoff = 1e-3
export type Preview = {
  body: number
  reason: 'escape' | 'limit' | 'diverged' | 'failed' | 'storage'
  rows: Float64Array
  differences: Float64Array
}

// Peak discrepancy through the displayed time. Interpolate the visual
// signal between checks so scrubbing backwards restores the same color.
export function warning(differences: Float64Array, t: number) {
  const index = Math.min(t * 10, differences.length - 1)
  if (index <= 0) return 0
  const i = Math.floor(index)
  const shade = (d: number) => Math.max(0, Math.min(1, 1 + Math.log10(d / cutoff) / 5))
  const a = shade(differences[i]!)
  return a + (shade(differences[Math.ceil(index)]!) - a) * (index - i)
}

export function simulate(p: Point, trace = true): Preview {
  return integrate(p, trace).next().value
}

// Yield a hover preview, retaining both adaptive controllers and their
// native interpolants. Pinning resumes this same calculation.
export function* integrate({ u, v }: Point, trace = true): Generator<Preview, Preview> {
  const positions: number[] = [],
    differences: number[] = []
  let valid = 0,
    agreed = 0
  const last = new Float64Array(6)
  function finish(reason: Preview['reason'], body = 3): Preview {
    // A dense step can straddle a check. End exactly on the last agreed
    // position, retaining any future samples privately for continuation.
    const extra = trace && valid > 0 && positions[valid - stride] !== agreed
    const rows = new Float64Array(valid + (extra ? stride : 0))
    for (let i = 0; i < valid; i++) rows[i] = positions[i]!
    if (extra) {
      rows[valid] = agreed
      rows.set(last, valid + 1)
    }
    return { reason, body, rows, differences: Float64Array.from(differences) }
  }
  try {
    const start = freeFallStart(u, v),
      size = longestSide(start)
    const runs = [1e-12, 1e-13].map(tol => {
      const s = new RegularizedStepper(equalMassGravity, { rtol: tol, atol: tol })
      s.reset(0, start)
      return { s, q: new Float64Array(12) }
    })
    const append = (t: number, q: Float64Array) => {
      positions.push(t, q[0]!, q[1]!, q[2]!, q[3]!, q[4]!, q[5]!)
    }
    if (trace) {
      append(0, start)
      valid = positions.length
      differences.push(0)
    }
    const scratch = Array.from({ length: 17 }, () => new Float64Array(12))
    // Near an almost radial binary pass, the native step is smooth in s
    // but very nonuniform in t. Subdivide before its interpolator expires.
    function traceStep(
      s: RegularizedStepper,
      lo: number,
      hi: number,
      right: Float64Array,
      depth = 0,
    ) {
      const t = (lo + hi) / 2
      if (t > lo && t < hi && depth < 16) {
        const mid = scratch[depth]!
        s.interpolate(t, mid)
        if (!mid.every(Number.isFinite)) throw new RangeError('Nonfinite preview')
        let error = 0
        for (let i = 0; i < 6; i++)
          error = Math.max(
            error,
            Math.abs(mid[i]! - 0.5 * (positions[positions.length - 6 + i]! + right[i]!)),
          )
        if (depth < 1 || error > size * 0.0005) {
          traceStep(s, lo, t, mid, depth + 1)
          traceStep(s, t, hi, right, depth + 1)
          return
        }
      }
      append(hi, right)
    }
    let end = horizon,
      steps = 6000,
      peak = 0
    for (let k = 1; ; k++) {
      const t = k / 10
      for (const r of runs) {
        while (r.s.t < t) {
          if (r.s.stats.accepted >= steps) {
            yield finish('limit')
            steps += 6000
          }
          if (r.s.step(end) !== 'ok') return finish('failed')
          if (trace && r === runs[1]) {
            if (!r.s.y.every(Number.isFinite)) return finish('failed')
            traceStep(r.s, r.s.tPrev, r.s.t, r.s.y)
          }
        }
        r.s.interpolate(t, r.q)
        if (!r.q.every(Number.isFinite)) return finish('failed')
      }
      const a = runs[0]!.q,
        b = runs[1]!.q
      let delta = 0
      for (let i = 0; i < 6; i++) delta = Math.max(delta, Math.abs(a[i]! - b[i]!))
      // Keep the scale bounded even on a long excursion before escape.
      const scale = Math.min(size, longestSide(b))
      if (!(scale > 0)) return finish('failed')
      peak = Math.max(peak, delta / scale)
      if (peak > cutoff) return finish('diverged')
      if (trace) {
        differences.push(peak)
        agreed = t
        last.set(b.subarray(0, 6))
        valid = positions.length
        while (valid > 0 && positions[valid - stride]! > t) valid -= stride
      }
      const body = escapeCandidate(b, size)
      if (body >= 0 && body === escapeCandidate(a, size)) return finish('escape', body)
      if (positions.length >= 120000 * stride || differences.length >= 100000)
        return finish('storage')
      if (t === end) {
        yield finish('limit')
        end += horizon
      }
    }
  } catch (error) {
    if (error instanceof RangeError) return finish('failed')
    throw error
  }
}
