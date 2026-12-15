import {
  type V,
  type Surface,
  shift,
  mul,
  sub,
  dot,
  unit,
  cross,
  tangent,
  turn,
  shape,
  project,
  tau,
} from './geometry.ts'

type State = { p: V; v: V; j: number; d: number }
export type Ray = { states: State[]; dt: number; focus: number | null; clipped: boolean }
function slope(s: Surface, a: State): State {
  const q = shape(s, a.p)
  return { p: a.v, v: mul(q.n, -q.form(a.v, a.v)), j: a.d, d: -q.K * a.j }
}
function add(a: State, b: State, h: number): State {
  return { p: shift(a.p, b.p, h), v: shift(a.v, b.v, h), j: a.j + h * b.j, d: a.d + h * b.d }
}
function step(s: Surface, a: State, h: number) {
  const b = slope(s, a),
    c = slope(s, add(a, b, h / 2)),
    d = slope(s, add(a, c, h / 2)),
    e = slope(s, add(a, d, h))
  const next = add(add(add(add(a, b, h / 6), c, h / 3), d, h / 3), e, h / 6)
  next.p = project(s, next.p)
  next.v = unit(tangent(unit(s.jet(next.p)[1]), next.v))
  return next
}
export function ray(s: Surface, p: V, v: V, length: number): Ray {
  if (!(length > 0 && s.step > 0 && Number.isFinite(length / s.step)))
    throw Error('Invalid geodesic interval')
  const count = Math.max(1, Math.ceil(length / s.step)),
    dt = length / count
  let a: State = { p, v: unit(tangent(shape(s, p).n, v)), j: 0, d: 1 },
    focus: number | null = null
  const states = [a]
  for (let i = 0; i < count; i++) {
    const b = step(s, a, dt)
    if (s.inside && !s.inside(b.p)) return { states, dt, focus, clipped: true }
    if (focus === null && a.j > 0 && b.j <= 0) focus = dt * (i + a.j / (a.j - b.j))
    states.push(b)
    a = b
  }
  return { states, dt, focus, clipped: false }
}
export function fan(s: Surface, p: V, length: number, count: number, phase = 0) {
  const q = shape(s, p)
  return Array.from({ length: count }, (_, i) =>
    ray(s, p, turn(q.e, q.f, phase + (tau * i) / count), length),
  )
}
export function at(r: Ray, t: number) {
  const l = Math.min(t / r.dt, r.states.length - 1),
    i = Math.floor(l),
    a = r.states[i]!,
    b = r.states[i + 1] ?? a
  return shift(a.p, sub(b.p, a.p), l - i)
}
// Minimal rotation of the moving normal, using Rodrigues' formula.
export function transport(s: Surface, points: V[], initial: V) {
  let n = unit(s.jet(points[0]!)[1]),
    w = unit(tangent(n, initial))
  const vectors = [w]
  for (const p of points.slice(1)) {
    const m = unit(s.jet(p)[1]),
      axis = cross(n, m),
      c = dot(n, m)
    if (c < -0.95) throw Error('Refine the path near a rapid normal change')
    const u = cross(axis, w)
    w = unit(tangent(m, shift(shift(w, u), cross(axis, u), 1 / (1 + c))))
    vectors.push(w)
    n = m
  }
  const start = vectors[0]!
  return { vectors, angle: Math.atan2(dot(n, cross(start, w)), dot(start, w)) }
}
// Polar coordinates have signed area element J dr dθ. Integrate K J
// directly, independently of the transport around the outside.
export function disk(s: Surface, p: V, r: number, count = 96, stretch = 1) {
  const q = shape(s, p)
  let integral = 0
  const loop: V[] = []
  for (let i = 0; i < count; i++) {
    const a = (i * tau) / count
    const path = ray(s, p, turn(q.e, q.f, a), r * (1 + stretch * 0.18 * Math.cos(3 * a)))
    if (path.clipped || path.focus !== null) return null
    loop.push(path.states.at(-1)!.p)
    for (const [k, z] of path.states.entries()) {
      const weight = k === 0 || k === path.states.length - 1 ? 0.5 : 1
      integral += (weight * shape(s, z.p).K * z.j * path.dt * tau) / count
    }
  }
  loop.push(loop[0]!)
  const result = transport(s, loop, shape(s, loop[0]!).e)
  return { loop, integral, ...result }
}

// Resolve a user path by projecting short chords. Reject a leg that
// jumps sheets, leaves the patch or turns too far to resolve locally.
export function through(s: Surface, anchors: V[]) {
  const points = [anchors[0]!]
  for (let i = 1; i < anchors.length; i++) {
    const a = anchors[i - 1]!,
      b = anchors[i]!,
      delta = sub(b, a)
    const steps = Math.ceil(Math.sqrt(dot(delta, delta)) / s.step)
    if (steps > 65) throw Error('Add a closer waypoint first.')
    for (let k = 1; k <= steps; k++) {
      const p = project(s, shift(a, delta, k / steps))
      const last = points.at(-1)!,
        gap = sub(p, last)
      if (
        dot(gap, gap) > 4 * s.step ** 2 ||
        dot(unit(s.jet(p)[1]), unit(s.jet(last)[1])) < 0.95 ||
        (s.inside && !s.inside(p))
      )
        throw Error('Path crossed a fold or rim. Add a closer waypoint.')
      points.push(p)
    }
  }
  return points
}
