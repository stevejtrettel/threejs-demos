import { sharedComponent } from '../_shared/equations/resultant.ts'
import { polynomial, type Poly } from '../blow-ups/polynomial.ts'
export type C = [number, number]
export type P = [C, C, C]
type Index = 0 | 1 | 2
const axes = [0, 1, 2] as const
const zero: C = [0, 0],
  one: C = [1, 0]
export const abs = ([x, y]: C) => Math.hypot(x, y)
const add = (a: C, b: C, h = 1): C => [a[0] + h * b[0], a[1] + h * b[1]]
const mul = ([a, b]: C, [c, d]: C): C => [a * c - b * d, a * d + b * c]
export function div([a, b]: C, [c, d]: C): C {
  const r = c * c + d * d
  return [(a * c + b * d) / r, (b * c - a * d) / r]
}
const det = (a: C, b: C, c: C, d: C) => add(mul(a, d), mul(b, c), -1)
const exp = (t: number): C => [Math.cos(t), Math.sin(t)]
const pivot = (p: P) => axes.reduce<Index>((i, j) => (abs(p[i]) > abs(p[j]) ? i : j), 2)
export const chart = (p: P, k = pivot(p)): P => [div(p[0], p[k]), div(p[1], p[k]), div(p[2], p[k])]
export function distance(p: P, q: P) {
  const norm = (v: P) => Math.hypot(...v.map(abs))
  return (
    Math.hypot(
      ...axes.map((i) => {
        const j = axes[(i + 1) % 3]!
        return abs(det(p[i], p[j], q[i], q[j]))
      }),
    ) /
    (norm(p) * norm(q))
  )
}
type Term = { powers: [number, number, number]; c: C }
type Row = { target: Term[]; start: Term[]; degree: number; phase: number }
export type System = [Row, Row]
function equation(p: Poly, i: 0 | 1, angle: number): Row {
  const degree = Math.max(...p.map(([a, b]) => a + b))
  if (degree > 4) throw Error('Use polynomials of degree one through four.')
  const phase = i === 0 ? 0.74 : -1.23
  const scale = Math.hypot(...p.map((t) => t[2]))
  const gamma = exp(angle)
  const start: Term[] = [
    { powers: i === 0 ? [degree, 0, 0] : [0, degree, 0], c: gamma },
    { powers: [0, 0, degree], c: mul(gamma, exp(phase + Math.PI)) },
  ]
  const target: Term[] = p.map(([a, b, c]) => ({ powers: [a, b, degree - a - b], c: [c / scale, 0] }))
  return { degree, phase, start, target }
}
export function system(a: string, b: string, angle = 1.17): System {
  const p = polynomial(a),
    q = polynomial(b)
  const first = equation(p, 0, angle),
    second = equation(q, 1, angle)
  if (sharedComponent(p, q, first.degree, second.degree))
    throw Error('The curves share a component. Choose equations with isolated intersections.')
  return [first, second]
}
export function seeds([a, b]: System) {
  const points: P[] = []
  for (let j = 0; j < a.degree; j++)
    for (let k = 0; k < b.degree; k++)
      points.push([
        exp((a.phase + 2 * Math.PI * j) / a.degree),
        exp((b.phase + 2 * Math.PI * k) / b.degree),
        one,
      ])
  return points
}

// Evaluate the homogeneous polynomial, its three spatial partials and
// the parameter derivative without dividing by a coordinate.
function evaluate(sys: System, p: P, t: number) {
  const powers = p.map((z) => {
    const zz = mul(z, z)
    return [one, z, zz, mul(z, zz), mul(zz, zz)]
  })
  return sys.map((row) => {
    const d: P = [zero, zero, zero]
    let f = zero,
      dt = zero
    for (const target of [false, true]) {
      const weight = target ? t : 1 - t
      for (const { powers: e, c } of target ? row.target : row.start) {
        const term = (k: number) =>
          mul(
            mul(c, powers[0]![e[0] - +(k === 0)]!),
            mul(powers[1]![e[1] - +(k === 1)]!, powers[2]![e[2] - +(k === 2)]!),
          )
        const z = term(-1)
        f = add(f, z, weight)
        dt = add(dt, z, target ? 1 : -1)
        for (const i of axes) if (e[i]) d[i] = add(d[i], term(i), weight * e[i])
      }
    }
    return { d, f, dt }
  })
}
export function residual(sys: System, p: P, t = 1) {
  return Math.max(...evaluate(sys, chart(p), t).map((e) => abs(e.f)))
}
// Keep the largest homogeneous coordinate fixed during each prediction
// and all its Newton corrections. Change patch between accepted steps.
function linear(sys: System, p: P, t: number, k: Index) {
  const rows = evaluate(sys, p, t),
    a = rows[0]!,
    b = rows[1]!
  const i = axes[(k + 1) % 3]!,
    j = axes[(k + 2) % 3]!
  const D = det(a.d[i], a.d[j], b.d[i], b.d[j])
  function solve(rhs: 'dt' | 'f') {
    const v: P = [zero, zero, zero]
    v[i] = div(det(a.d[j], a[rhs], b.d[j], b[rhs]), D)
    v[j] = div(det(a[rhs], a.d[i], b[rhs], b.d[i]), D)
    return v
  }
  return { solve, jacobian: abs(D), error: Math.max(abs(a.f), abs(b.f)) }
}
const shift = (p: P, v: P, h: number): P => [add(p[0], v[0], h), add(p[1], v[1], h), add(p[2], v[2], h)]
function correct(sys: System, guess: P, t: number, k: Index, iterations: number) {
  let p = guess
  for (let i = 0; i < iterations; i++) {
    const { solve, error, jacobian } = linear(sys, p, t, k)
    if (!Number.isFinite(error) || jacobian === 0) return null
    const delta = solve('f')
    const size = Math.hypot(...delta.map(abs))
    if (size < 2e-12 && error < 1e-11) return { p, iterations: i }
    if (!(size < 0.35)) return null
    p = shift(p, delta, 1)
  }
  return null
}
export type Sample = { p: P; t: number; error: number; jacobian: number; patch: Index }
export type Path = { samples: Sample[]; retries: number; reason: string }
function sample(sys: System, q: P, t: number): Sample {
  const patch = pivot(q),
    p = chart(q, patch)
  const { error, jacobian } = linear(sys, p, t, patch)
  return { p, t, error, jacobian, patch }
}
export function follow(sys: System, seed: P, step = 0.024): Path {
  const samples = [sample(sys, seed, 0)]
  let h = step,
    retries = 0
  for (let work = 0; work < 2500; work++) {
    const { p, t, patch } = samples.at(-1)!
    const tangent = linear(sys, p, t, patch).solve('dt')
    const speed = Math.hypot(...tangent.map(abs))
    const end = 1 - t < 2e-9
    h = end ? 1 - t : Math.min(h, step, 0.09 / Math.max(speed, 1e-8), 0.27 * (1 - t))
    if (!(h > 1e-15)) break
    const next = end ? 1 : t + h
    const guess = shift(p, tangent, h)
    const hit = correct(sys, guess, next, patch, end ? 64 : 8)
    if (
      !hit ||
      (!end && (hit.iterations > 5 || distance(guess, hit.p) > 0.045 * Math.max(1e-6, h * speed)))
    ) {
      if (end) break
      h *= 0.45
      retries++
      continue
    }
    samples.push(sample(sys, hit.p, next))
    if (end) return { samples, retries, reason: 'arrived' }
    h *= 1.55
  }
  return { samples, retries, reason: 'unresolved' }
}
export function read(sys: System, path: Path, t: number) {
  const samples = path.samples
  const last = samples.at(-1)!
  if (t >= last.t) return last
  const j = samples.findIndex((s) => s.t >= t)
  const b = samples[j]!
  if (!j || b.t === t) return b
  const a = samples[j - 1]!,
    q = chart(b.p, a.patch)
  const guess = shift(a.p, shift(q, a.p, -1), (t - a.t) / (b.t - a.t))
  const hit = correct(sys, guess, t, a.patch, 12)
  return hit ? sample(sys, hit.p, t) : a
}
export function kind(p: P) {
  if (abs(p[2]) < 1e-7) return 'infinity'
  const [x, y] = chart(p, 2)
  return Math.max(Math.abs(x[1]), Math.abs(y[1])) < 1e-7 ? 'real' : 'complex'
}
export function groups(paths: Path[]) {
  const result: number[][] = []
  paths.forEach(({ samples }, i) => {
    const last = samples.at(-1)!
    if (last.t !== 1) return
    const group = result.find((g) => distance(paths[g[0]!]!.samples.at(-1)!.p, last.p) < 2e-6)
    if (group) group.push(i)
    else result.push([i])
  })
  return result
}

// Compare endpoint clusters without assuming that seed labels are preserved.
// Repeated arrivals at an apparently regular root suggest a path jump.
export function agree(a: Path[], b: Path[]) {
  if (!a.length || a.length !== b.length || [...a, ...b].some((p) => p.reason !== 'arrived'))
    return false
  function clusters(paths: Path[]) {
    return groups(paths).map((g) => ({ size: g.length, ...paths[g[0]!]!.samples.at(-1)! }))
  }
  const left = clusters(a),
    right = clusters(b)
  if (left.length !== right.length) return false
  for (const s of left) {
    const index = right.findIndex((r) => r.size === s.size && distance(s.p, r.p) < 2e-6)
    if (index < 0) return false
    if (s.size > 1 && Math.max(s.jacobian, right[index]!.jacobian) > 1e-6) return false
    right.splice(index, 1)
  }
  return true
}
