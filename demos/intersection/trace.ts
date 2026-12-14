// A surface supplies its value and differential together. Neither the mesh
// nor a parametrization of the intersection participates in continuation.
export type V = [number, number, number]
export type Surface = (p: V) => [number, V]
export type Pair = [Surface, Surface]
export const add = (a: V, b: V, h = 1): V => [a[0] + h * b[0], a[1] + h * b[1], a[2] + h * b[2]]
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const scale = (a: V, h: number): V => [a[0] * h, a[1] * h, a[2] * h]
export const norm = (v: V) => Math.hypot(...v)
export const distance = (a: V, b: V) => norm(add(a, b, -1))

function frame(pair: Pair, p: V) {
  const [f, u] = pair[0](p),
    [g, v] = pair[1](p)
  const a = norm(u),
    b = norm(v)
  if (!(a > 0 && b > 0)) return null
  const n = scale(u, 1 / a),
    m = scale(v, 1 / b)
  const axis = cross(n, m),
    sine = norm(axis)
  if (!(sine > 1e-7)) return null
  return { n, m, sine, t: scale(axis, 1 / sine), f: f / a, g: g / b }
}

// Newton in the plane perpendicular to 'normal' through the prediction.
// The reciprocal basis solves the three linear equations at each iteration.
export function correct(pair: Pair, prediction: V, normal: V) {
  let p = prediction
  for (let iteration = 0; iteration < 12; iteration++) {
    const basis = frame(pair, p)
    if (!basis) return null
    const { n, m, f, g, sine, t } = basis
    const det = dot(normal, t) * sine
    if (!(Math.abs(det) > 1e-8)) return null
    const d = dot(add(p, prediction, -1), normal)
    const delta = scale(
      add(add(scale(cross(m, normal), f), cross(normal, n), g), cross(n, m), d),
      -1 / det,
    )
    if (norm(delta) < 1e-11) return { p, ...basis, iteration }
    p = add(p, delta)
  }
  return null
}

export type End = 'closed' | 'boundary' | 'rank loss' | 'step limit' | 'budget'
export type Sample = { p: V; t: V; sine: number; prediction: V; iteration: number }
export type Options = {
  step: number
  budget?: number
  // Ordered horizontal sections to hit exactly, including the two clip planes.
  sections?: number[]
}
export function trace(pair: Pair, seed: V, options: Options) {
  const { step, budget = 4000, sections = [] } = options
  if (!(step > 0 && Number.isFinite(step))) throw Error('Invalid step')
  const initial = frame(pair, seed)
  const start = initial && correct(pair, seed, initial.t)
  if (!start) throw Error('Choose a regular seed close to the intersection')
  const first: Sample = { ...start, prediction: seed }
  function walk(sign: number) {
    const samples = [first]
    const end = (reason: End) => ({ samples, reason })
    let h = step
    for (let i = 0; i < budget; i++) {
      const last = samples.at(-1)!
      const direction = scale(last.t, sign)
      let prediction = add(last.p, direction, h)
      let next = correct(pair, prediction, direction)
      // Reject a jump through tangency even if both endpoint residuals are tiny.
      if (
        !next ||
        dot(last.t, next.t) < 0.98 ||
        distance(prediction, next.p) > 0.12 * h ||
        Math.abs(next.sine - last.sine) > 0.4 * last.sine
      ) {
        h /= 2
        if (h < 1e-7) return end(last.sine < 1e-4 ? 'rank loss' : 'step limit')
        continue
      }
      let boundary = false
      for (const z of next.p[2] > last.p[2] ? sections : [...sections].reverse()) {
        const dz = z - last.p[2]
        if (Math.abs(dz) < 1e-10 || dz * (z - next.p[2]) > 0) continue
        const plane = add(last.p, add(next.p, last.p, -1), dz / (next.p[2] - last.p[2]))
        const hit = correct(pair, plane, [0, 0, 1])
        if (!hit || distance(hit.p, plane) > 0.15 * h) return end('step limit')
        prediction = plane
        next = hit
        boundary = z === sections[0] || z === sections.at(-1)
        break
      }
      // Test a positively oriented return to the initial normal section in R³.
      const before = dot(add(last.p, first.p, -1), first.t) * sign
      const after = dot(add(next.p, first.p, -1), first.t) * sign
      if (
        samples.length > 8 &&
        before < 0 &&
        after >= 0 &&
        dot(next.t, first.t) > 0.98 &&
        distance(next.p, first.p) < 1.1 * h
      ) {
        const anchor = add(last.p, add(next.p, last.p, -1), -before / (after - before))
        const hit = correct(pair, anchor, first.t)
        if (hit && distance(hit.p, first.p) < 1e-8) {
          samples.push({ ...first, prediction: anchor, iteration: hit.iteration })
          return end('closed')
        }
      }
      samples.push({ ...next, prediction })
      if (boundary) return end('boundary')
      h = Math.min(step, h * 1.35)
    }
    return end('budget')
  }
  const forward = walk(1)
  if (forward.reason === 'closed') return { samples: forward.samples, ends: [forward.reason] }
  const backward = walk(-1)
  return {
    samples: [...backward.samples.slice(1).reverse(), ...forward.samples],
    ends: [backward.reason, forward.reason],
  }
}
