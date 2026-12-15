import { sphere, torus } from '../ddg/mesh.ts'
import { Topology, twin } from '../half-edge/topology.ts'
import { EdgeLengths, relocate, type Change } from '../half-edge/changes.ts'

type P = [number, number, number]
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (p: P) => Math.hypot(...p)
const cross = (a: P, b: P): P => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const midpoint = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
const sample = ([x, y, z]: P) => 0.5 + 0.44 * Math.cos(4 * x + 2 * y) * Math.sin(5 * z + y)
function project(p: P, ring: boolean): P {
  const [x, y, z] = p
  const scale = ring ? 0.9 / Math.hypot(x, y) : 0
  const u = x * (1 - scale),
    v = y * (1 - scale)
  const t = (ring ? 0.38 : 1) / Math.hypot(u, v, z)
  return [x * scale + t * u, y * scale + t * v, t * z]
}
export function focus(angle: number, ring: boolean): P {
  const a = ring ? 1.1 : 0.84
  return [
    a * Math.cos(angle),
    a * Math.sin(angle),
    ring ? Math.sqrt(0.38 ** 2 - 0.2 ** 2) : Math.sqrt(1 - a * a),
  ]
}

// Ask for shorter edges near a moving point in space. The two thresholds
// leave room for the point to move without immediately undoing edits.
const upper = 4 / 3,
  lower = 0.68
export class Adaptive {
  readonly m: Topology
  readonly metric: EdgeLengths
  readonly ring: boolean
  x: Float64Array
  signal: Float64Array
  goal: Float64Array
  center: P = [0, 0, 0]
  contrast = 0
  counts = { split: 0, contract: 0, flip: 0, moved: 0 }
  constructor(ring: boolean) {
    this.ring = ring
    const seed = ring ? torus(14) : sphere(3)
    this.m = new Topology(seed.x.length / 3, seed.faces)
    this.x = seed.x
    this.signal = Float64Array.from({ length: this.m.V }, (_, i) => sample(this.point(i)))
    this.goal = new Float64Array(this.m.V)
    this.metric = new EdgeLengths(this.m, this.x)
  }
  point(i: number): P {
    return [this.x[3 * i]!, this.x[3 * i + 1]!, this.x[3 * i + 2]!]
  }
  private size(p: P) {
    const diff = sub(p, this.center)
    return (this.ring ? 0.2 : 0.235) * (1 - this.contrast * Math.exp(-dot(diff, diff) / 0.34))
  }
  private ratio(a: number, b: number, d: number) {
    return (2 * d) / (this.goal[a]! + this.goal[b]!)
  }
  private normal(a: P, b: P, c: P) {
    return cross(sub(b, a), sub(c, a))
  }
  // Signed alignment is checked separately from normalized triangle quality.
  private quality(a: P, b: P, c: P, n: P) {
    const w = this.normal(a, b, c),
      length = norm(w)
    if (dot(w, n) <= 0.25 * length * norm(n)) return 0
    const u = sub(a, b),
      v = sub(b, c),
      t = sub(c, a)
    return (2 * Math.sqrt(3) * length) / (dot(u, u) + dot(v, v) + dot(t, t))
  }
  private record(c: Change) {
    this.metric.update(c, this.x)
    this.counts[c.kind]++
  }
  private split(h: number) {
    const m = this.m,
      a = m.tail[h]!,
      b = m.head(h),
      p = this.point(a),
      q = this.point(b)
    const middle = project(midpoint(p, q), this.ring)
    for (const k of [h, twin(h)]) {
      const c = this.point(m.tail[m.prev[k]!]!),
        n = this.normal(p, q, c)
      if (Math.min(this.quality(p, middle, c, n), this.quality(middle, q, c, n)) < 0.12) return
    }
    const change = m.split(h)
    if (m.V > this.signal.length) {
      const cap = Math.ceil(1.5 * m.V)
      const grow = (v: Float64Array, n: number) => {
        const out = new Float64Array(n)
        out.set(v)
        return out
      }
      this.signal = grow(this.signal, cap)
      this.goal = grow(this.goal, cap)
      this.x = grow(this.x, 3 * cap)
    }
    this.x.set(middle, change.vertex * 3)
    this.goal[change.vertex] = this.size(middle)
    this.signal[change.vertex] = (this.signal[a]! + this.signal[b]!) / 2
    this.record(change)
  }
  private contract(h: number) {
    const m = this.m,
      a = m.tail[h]!,
      b = m.head(h),
      p = this.point(a),
      q = this.point(b)
    for (const k of m.ring(a)) {
      const i = m.head(k),
        j = m.tail[m.prev[k]!]!
      if (i === b || j === b) continue
      const u = this.point(i),
        v = this.point(j)
      if (this.ratio(b, i, norm(sub(q, u))) > upper) return false
      if (this.quality(q, u, v, this.normal(p, u, v)) < 0.42) return false
    }
    let change
    try {
      change = m.contract(h)
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Link')) return false
      throw error
    }
    relocate(change, 'vertex', this.x, 3)
    relocate(change, 'vertex', this.signal)
    relocate(change, 'vertex', this.goal)
    this.record(change)
    return true
  }
  private improve(h: number) {
    const m = this.m,
      t = twin(h),
      a = m.tail[h]!,
      b = m.head(h),
      c = m.tail[m.prev[h]!]!,
      d = m.tail[m.prev[t]!]!
    const A = this.point(a),
      B = this.point(b),
      C = this.point(c),
      D = this.point(d)
    const n = this.normal(A, B, C),
      l = this.normal(B, A, D)
    const size = this.ratio(c, d, norm(sub(C, D)))
    if (size > upper || size < lower) return
    const before = Math.min(this.quality(A, B, C, n), this.quality(B, A, D, l))
    const after = Math.min(this.quality(C, D, B, n), this.quality(D, C, A, l))
    if (after > before + 0.01 && m.find(c, d) < 0) this.record(m.flip(h))
  }
  // A damped centroid move projected to the smooth reference. Evaluate
  // the old scalar in a containing wedge of the projected vertex fan.
  private relax(i: number) {
    const m = this.m,
      p = this.point(i)
    const adjacent = Array.from(m.ring(i), (h) => m.head(h))
    const center: P = [0, 0, 0]
    for (const v of adjacent)
      for (let k = 0; k < 3; k++) center[k] = center[k]! + this.x[3 * v + k]! / adjacent.length
    const q = project(midpoint(p, center), this.ring)
    const delta = sub(q, p)
    if (norm(delta) < 0.025 * this.goal[i]!) return
    const radial = this.ring ? 0.9 / Math.hypot(p[0], p[1]) : 0
    const n: P = [p[0] * (1 - radial), p[1] * (1 - radial), p[2]]
    let before = 1,
      after = 1,
      value: number | undefined
    for (const h of m.ring(i)) {
      const a = m.head(h),
        b = m.tail[m.prev[h]!]!
      const A = this.point(a),
        B = this.point(b),
        normal = this.normal(p, A, B)
      before = Math.min(before, this.quality(p, A, B, normal))
      after = Math.min(after, this.quality(q, A, B, normal))
      const det = dot(n, normal)
      if (det <= 0) return
      const u = dot(n, cross(delta, sub(B, p))) / det,
        v = dot(n, cross(sub(A, p), delta)) / det
      if (u >= 0 && v >= 0 && u + v <= 1)
        value = (1 - u - v) * this.signal[i]! + u * this.signal[a]! + v * this.signal[b]!
    }
    if (value === undefined || after <= before + 0.005) return
    this.x.set(q, 3 * i)
    this.signal[i] = value
    this.goal[i] = this.size(q)
    this.metric.moved(i, this.x)
    this.counts.moved++
  }
  adapt(angle: number, contrast = 0.78, passes = 3, smooth = true) {
    if (
      !(contrast >= 0 && contrast <= 0.85) ||
      !Number.isFinite(angle) ||
      !Number.isInteger(passes) ||
      passes < 1
    )
      throw Error('Invalid adaptation parameters')
    this.center = focus(angle, this.ring)
    this.contrast = contrast
    const m = this.m
    this.counts = { split: 0, contract: 0, flip: 0, moved: 0 }
    for (let i = 0; i < m.V; i++) this.goal[i] = this.size(this.point(i))
    for (let pass = 0; pass < passes; pass++) {
      const lengths = this.metric.lengths
      const long: number[] = []
      for (let e = 0; e < m.E; e++)
        if (this.ratio(m.tail[2 * e]!, m.tail[2 * e + 1]!, lengths[e]!) > upper) long.push(e)
      long.sort((a, b) => lengths[b]! - lengths[a]!)
      for (const e of long) this.split(2 * e)
      // A removal can swap another edge into this slot. Read the live
      // prefix again and process the replacement before advancing.
      const live = this.metric.lengths
      for (let e = 0; e < m.E;) {
        const h = 2 * e
        if (
          this.ratio(m.tail[h]!, m.head(h), live[e]!) < lower &&
          (this.contract(h) || this.contract(twin(h)))
        )
          continue
        e++
      }
      for (let h = 0; h < m.H; h += 2) this.improve(h)
      if (smooth) for (let i = 0; i < m.V; i++) this.relax(i)
    }
    m.validate()
    return this.snapshot()
  }
  snapshot() {
    const m = this.m
    const x = this.x.slice(0, 3 * m.V),
      faces = m.indices()
    const field = this.signal.slice(0, m.V),
      goal = this.goal.slice(0, m.V)
    const exact = field.map((_, i) => sample(this.point(i)))
    const error = field.map((v, i) => Math.abs(v - exact[i]!))
    let minAngle = 180,
      within = 0
    const lengths = this.metric.lengths
    for (let i = 0; i < m.E; i++) {
      const ratio = this.ratio(m.tail[2 * i]!, m.tail[2 * i + 1]!, lengths[i]!)
      if (ratio >= lower && ratio <= upper) within++
    }
    for (let h = 0; h < m.H; h++) {
      const a = this.point(m.tail[h]!),
        u = sub(this.point(m.head(h)), a),
        v = sub(this.point(m.tail[m.prev[h]!]!), a)
      minAngle = Math.min(minAngle, (Math.atan2(norm(cross(u, v)), dot(u, v)) * 180) / Math.PI)
    }
    return {
      x,
      faces,
      goal,
      field,
      exact,
      error,
      minAngle,
      within: within / m.E,
      counts: { ...this.counts },
      center: this.center,
    }
  }
}
