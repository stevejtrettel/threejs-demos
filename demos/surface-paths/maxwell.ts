import { correct, type Row } from '../_shared/equations/branch.ts'
import { orthogonal } from '../_shared/equations/rows.ts'
import { crossings } from './front.ts'
import { ray, fan, at, type Ray } from './flow.ts'
import {
  type Surface,
  type V,
  shape,
  turn,
  unit,
  cross,
  sub,
  mul,
  shift,
  dot,
  distance,
  norm,
  tau,
} from './geometry.ts'

const angleGap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
const separation = (x: V) => angleGap(x[0]!, x[1]!)
type Shot = { p: V; v: V; angular: V; focus: number | null }
export function shooter(s: Surface, p: V) {
  const q = shape(s, p)
  return (angle: number, time: number): Shot | null => {
    const r = ray(s, p, turn(q.e, q.f, angle), time)
    if (r.clipped) return null
    const z = r.states.at(-1)!
    const n = unit(s.jet(z.p)[1])
    return { p: z.p, v: z.v, angular: mul(cross(n, z.v), z.j), focus: r.focus }
  }
}
type Shoot = ReturnType<typeof shooter>
export type Sample = { x: V; p: V; gap: number; afterFocus: boolean }
type Frame = Pick<ReturnType<typeof shape>, 'e' | 'f'>
function equations(frame: Frame, a: Shot, b: Shot, i: number, j: number, count: number) {
  const rows: Row[] = []
  for (const axis of [frame.e, frame.f]) {
    const jac = Array<number>(count + 1).fill(0)
    jac[i] = dot(axis, a.angular)
    jac[j] = -dot(axis, b.angular)
    jac[count] = dot(axis, sub(a.v, b.v))
    rows.push([dot(axis, sub(a.p, b.p)), jac])
  }
  return rows
}
// Keep the residual frame fixed during each Newton solve. Changing its
// axes at the next predictor cannot change the sign of the oriented plane.
function correctPair(s: Surface, shoot: Shoot, p: V, prediction: V, last: V | null, limit: number) {
  const frame = shape(s, p)
  let pair: Sample | undefined
  const system = (x: V) => {
    const [u, v, t] = x as [number, number, number]
    if (t <= 0.01 || t > limit || separation(x) < 0.035 || distance(x, prediction) > 0.22)
      return null
    const a = shoot(u, t),
      b = shoot(v, t)
    if (!a || !b) return null
    pair = { x, p: a.p, gap: distance(a.p, b.p), afterFocus: a.focus !== null || b.focus !== null }
    return equations(frame, a, b, 0, 1, 2)
  }
  if (last === null) {
    const rows = system(prediction)
    if (!rows) return null
    const axis = cross(rows[0]![1], rows[1]![1])
    if (norm(axis) < 1e-9) return null
    last = unit(axis)
  }
  const node = correct(system, prediction, last)
  if (!node || !pair || pair.gap > 1e-7) return null
  return { sample: pair, tangent: node.tangent }
}
export function branch(
  s: Surface,
  p: V,
  seed: V,
  center: V,
  limit: number,
  step = 0.115,
  budget = 54,
) {
  const shoot = shooter(s, p)
  const start = correctPair(s, shoot, center, seed, null, limit)
  if (!start) return null
  function walk(sign: number) {
    let t = mul(start!.tangent, sign),
      a = start!.sample,
      h = step
    const points: Sample[] = []
    let reason = 'step limit'
    while (points.length < budget) {
      const guess = shift(a.x, t, h)
      const next = correctPair(s, shoot, a.p, guess, t, limit)
      if (
        !next ||
        Math.floor((next.sample.x[1]! - next.sample.x[0]!) / tau) !==
          Math.floor((a.x[1]! - a.x[0]!) / tau) ||
        dot(t, next.tangent) < 0.88 ||
        distance(guess, next.sample.x) > 0.27 * h ||
        distance(a.p, next.sample.p) > 0.16
      ) {
        h /= 2
        // Near head-on arrivals the common time can turn on a very
        // small angular scale even when the surface curve is regular.
        if (h < 0.00005) {
          reason =
            separation(a.x) < 0.055
              ? 'headings merge'
              : limit - a.x[2]! < 0.01
                ? 'length limit'
                : 'correction stalled'
          break
        }
        continue
      }
      t = next.tangent
      a = next.sample
      points.push(a)
      if (a.afterFocus) {
        reason = 'conjugate'
        break
      }
      h = Math.min(step, h * 1.35)
    }
    return { points, reason }
  }
  // An equal step in angle/time space can span a large distance on the
  // surface. Correct extra samples on transverse planes for the drawing.
  function refine(a: Sample, b: Sample, depth: number): Sample[] {
    if (!depth || distance(a.p, b.p) < Math.min(0.06, 6 * s.step)) return []
    const chord = sub(b.x, a.x)
    const mid = correctPair(s, shoot, a.p, shift(a.x, chord, 0.5), unit(chord), limit)?.sample
    if (
      !mid ||
      distance(mid.x, a.x) > 0.8 * norm(chord) ||
      distance(mid.x, b.x) > 0.8 * norm(chord)
    )
      return []
    return [...refine(a, mid, depth - 1), mid, ...refine(mid, b, depth - 1)]
  }
  const left = walk(-1),
    right = walk(1)
  const raw = [...left.points.reverse(), start.sample, ...right.points]
  const samples = raw.flatMap((b, i) => (i ? [...refine(raw[i - 1]!, b, 3), b] : [b]))
  return {
    samples,
    ends: [left.reason, right.reason],
  }
}
// Four scalar constraints for three independent angles and a common time.
export function triple(s: Surface, p: V, guess: V, center: V, limit: number) {
  const shoot = shooter(s, p),
    frame = shape(s, center)
  let x = guess
  for (let k = 0; k < 8; k++) {
    const [u, v, w, t] = x as [number, number, number, number]
    if (
      !(t > 0.01 && t <= limit) ||
      Math.min(angleGap(u, v), angleGap(v, w), angleGap(w, u)) < 0.09 ||
      distance(x, guess) > 0.38
    )
      return null
    const a = shoot(u, t),
      b = shoot(v, t),
      c = shoot(w, t)
    if (!a || !b || !c) return null
    const basis = orthogonal([
      ...equations(frame, a, b, 0, 1, 3),
      ...equations(frame, a, c, 0, 2, 3),
    ])
    if (!basis) return null
    const gap = Math.max(distance(a.p, b.p), distance(a.p, c.p), distance(b.p, c.p))
    if (gap < 1e-7) return a.focus || b.focus || c.focus ? null : { x, p: a.p, gap }
    for (const [f, d] of basis) x = shift(x, d, -f)
  }
  return null
}
export function junctions(
  s: Surface,
  p: V,
  samples: Sample[],
  rays: Ray[],
  limit: number,
  transitions?: number[],
) {
  const hits: { p: V; x: V; gap: number }[] = []
  const proposals: { score: number; guess: V; p: V }[] = []
  for (const sample of samples) {
    const [a, b, t] = sample.x as [number, number, number]
    if (sample.afterFocus) continue
    for (const [i, r] of rays.entries()) {
      const next = rays[(i + 1) % rays.length]!
      if (t > next.dt * (next.states.length - 1) || (next.focus && next.focus < t)) continue
      const base = at(r, t),
        delta = sub(at(next, t), base)
      const f = Math.max(
        0,
        Math.min(1, dot(delta, sub(sample.p, base)) / Math.max(1e-15, dot(delta, delta))),
      )
      const angle = ((i + f) * tau) / rays.length
      if (
        Math.min(angleGap(a, angle), angleGap(b, angle)) < (transitions ? 0.135 : 0.32) ||
        t > r.dt * (r.states.length - 1) ||
        (r.focus && r.focus < t)
      )
        continue
      const score = distance(shift(base, delta, f), sample.p)
      if (score < 0.14) proposals.push({ score, guess: [a, b, angle, t], p: sample.p })
    }
  }
  if (transitions) {
    // A change in the shorter-route test brackets a possible missing junction.
    const witness = (i: number) => {
      const z = samples[i]!
      return shorter(s, p, z.p, z.x[2]!, rays)
    }
    const checks = samples.flatMap((_, i) =>
      i % 8 === 0 || i === samples.length - 1 ? [{ i, w: witness(i) }] : [],
    )
    // A coarse fan can lose a perfectly regular shorter path. Continue its
    // inverse shot from a nearby checkpoint before declaring a switch.
    function carry(from: number, to: number, w: { a: number; t: number }) {
      const z = samples[to]!,
        time = z.x[2]!
      return refineShorter(s, p, z.p, time, [{ a: w.a, t: w.t + time - samples[from]!.x[2]! }])
    }
    for (const order of [checks, checks.slice().reverse()]) {
      for (let j = 1; j < order.length; j++) {
        const a = order[j - 1]!,
          b = order[j]!
        if (a.w && !b.w) b.w = carry(a.i, b.i, a.w)
      }
    }
    for (let j = 1; j < checks.length; j++) {
      const { i: prev, w: last } = checks[j - 1]!,
        { i, w: next } = checks[j]!
      if (Boolean(last) !== Boolean(next)) {
        let win = next ? prev : i,
          lose = next ? i : prev,
          other = (next ?? last)!
        while (Math.abs(win - lose) > 1) {
          const k = Math.floor((win + lose) / 2),
            w = carry(lose, k, other) ?? witness(k)
          if (w) {
            lose = k
            other = w
          } else win = k
        }
        transitions.push(win)
        const z = samples[lose]!
        proposals.push({ score: -1, guess: [z.x[0]!, z.x[1]!, other.a, z.x[2]!], p: z.p })
      }
    }
  }
  const tried: V[] = []
  let attempts = 0
  for (const { guess, p: center } of proposals.sort((a, b) => a.score - b.score)) {
    if (transitions) {
      if (tried.some(g => distance(g, guess) < 0.1)) continue
      tried.push(guess)
    } else if (hits.some(hit => distance(hit.p, center) < 0.12)) continue
    if (attempts++ >= 18) break
    const hit = triple(s, p, guess, center, limit)
    if (hit && !hits.some(other => distance(other.p, hit.p) < 1e-4)) hits.push(hit)
  }
  return hits
}
export function discover(s: Surface, p: V, limit: number, count = 64, tolerance = 0.002) {
  const rays = fan(s, p, limit, count)
  const seeds = crossings(rays, tolerance)
    .flatMap((c, i) =>
      c && !c.focus ? [{ x: [(tau * i) / count, (tau * c.partner) / count, c.time], p: c.p }] : [],
    )
    .sort((a, b) => a.x[2]! - b.x[2]!)
  const foci = rays.flatMap(r => (r.focus ? [at(r, r.focus)] : []))
  return { rays, seeds, foci }
}
export function follow(
  s: Surface,
  p: V,
  limit: number,
  discovery: ReturnType<typeof discover>,
  index: number,
) {
  const seed = discovery.seeds[index]
  if (!seed) return null
  const result = branch(s, p, seed.x, seed.p, limit)
  if (!result) return null
  return { ...result, hits: junctions(s, p, result.samples, discovery.rays, limit) }
}

// Search for an explicit shorter geodesic to the selected endpoint.
// Refine angular local minima of distance along the sampled trajectories.
// Failure to find one says nothing about unsampled directions.
export function shorter(s: Surface, p: V, target: V, time: number, rays: Ray[]) {
  const guesses = rays.map((r, i) => {
    let best = Infinity,
      t = 0
    for (let k = 1; k < r.states.length && k * r.dt < time; k++) {
      const gap = distance(r.states[k]!.p, target)
      if (gap < best) {
        best = gap
        t = k * r.dt
      }
    }
    return { best, t, a: (tau * i) / rays.length }
  })
  const minima = guesses
    .filter(
      ({ best }, i) =>
        best < 0.22 &&
        [1, -1].every(j => guesses[(i + j + rays.length) % rays.length]!.best >= best),
    )
    .sort((a, b) => a.t - b.t)
  return refineShorter(s, p, target, time, minima.slice(0, 10))
}
function refineShorter(
  s: Surface,
  p: V,
  target: V,
  time: number,
  guesses: { a: number; t: number }[],
) {
  const frame = shape(s, target),
    shoot = shooter(s, p)
  for (const guess of guesses) {
    let { a, t } = guess
    for (let i = 0; i < 7; i++) {
      if (t < 0.00001 || t > time + 0.1 || Math.abs(a - guess.a) > 0.3) break
      const z = shoot(a, t)
      if (!z) break
      const r = sub(z.p, target)
      if (norm(r) < 1e-7) {
        if (t < time - 1e-4) return { a, t, gap: norm(r) }
        break
      }
      const rows = orthogonal(
        [frame.e, frame.f].map(v => [dot(r, v), [dot(z.angular, v), dot(z.v, v)]]),
      )
      if (!rows) break
      for (const [f, v] of rows) {
        a -= f * v[0]!
        t -= f * v[1]!
      }
    }
  }
  return null
}
