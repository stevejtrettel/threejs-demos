import { connectivity, meshEdits, type Connectivity } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { sphere, torus } from '../ddg/mesh.ts'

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
  readonly work: ReturnType<typeof meshEdits>
  /** The surface as it is now. */
  readonly C: Connectivity
  readonly ring: boolean
  // One number per vertex, moved along with the vertices.
  signal: number[]
  goal: number[]
  center: P = [0, 0, 0]
  contrast = 0
  counts = { split: 0, contract: 0, flip: 0, moved: 0 }
  constructor(ring: boolean) {
    this.ring = ring
    this.work = meshEdits(connectivity(triangleMesh(ring ? torus(14) : sphere(3))))
    this.C = this.work.connectivity
    this.signal = Array.from({ length: this.C.vertices }, (_, i) => sample(this.point(i)))
    this.goal = this.signal.map(() => 0)
  }
  point(i: number): P {
    return this.work.position(i)
  }
  private length(h: number) {
    return norm(sub(this.point(this.C.tail(h)), this.point(this.C.head(h))))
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
  private split(h: number) {
    const { C } = this,
      a = C.tail(h),
      b = C.head(h),
      p = this.point(a),
      q = this.point(b)
    const middle = project(midpoint(p, q), this.ring)
    for (const k of [h, C.twin(h)]) {
      const c = this.point(C.opposite(k)!),
        n = this.normal(p, q, c)
      if (Math.min(this.quality(p, middle, c, n), this.quality(middle, q, c, n)) < 0.12) return
    }
    this.work.move(this.work.split(h), middle)
    this.goal.push(this.size(middle))
    this.signal.push((this.signal[a]! + this.signal[b]!) / 2)
    this.counts.split++
  }
  private contract(h: number) {
    const { C } = this,
      a = C.tail(h),
      b = C.head(h),
      p = this.point(a),
      q = this.point(b)
    for (const k of C.fan(a)) {
      const i = C.head(k),
        j = C.opposite(k)!
      if (i === b || j === b) continue
      const u = this.point(i),
        v = this.point(j)
      if (this.ratio(b, i, norm(sub(q, u))) > upper) return false
      if (this.quality(q, u, v, this.normal(p, u, v)) < 0.42) return false
    }
    if (!this.work.contractible(h)) return false
    const { moved } = this.work.contract(h)
    for (const values of [this.signal, this.goal]) {
      if (moved) values[moved.to] = values[moved.from]!
      values.pop()
    }
    this.counts.contract++
    return true
  }
  private improve(h: number) {
    const { C: surface } = this,
      a = surface.tail(h),
      b = surface.head(h),
      c = surface.opposite(h)!,
      d = surface.opposite(surface.twin(h))!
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
    if (after <= before + 0.01 || !surface.flippable(h)) return
    this.work.flip(h)
    this.counts.flip++
  }
  // A damped centroid move projected to the smooth reference. Evaluate
  // the old scalar in a containing wedge of the projected vertex fan.
  private relax(i: number) {
    const { C } = this,
      p = this.point(i)
    const adjacent = C.fan(i).map((h) => this.point(C.head(h)))
    const center: P = [0, 0, 0]
    for (const v of adjacent) for (let k = 0; k < 3; k++) center[k] = center[k]! + v[k]! / adjacent.length
    const q = project(midpoint(p, center), this.ring)
    const delta = sub(q, p)
    if (norm(delta) < 0.025 * this.goal[i]!) return
    const radial = this.ring ? 0.9 / Math.hypot(p[0], p[1]) : 0
    const n: P = [p[0] * (1 - radial), p[1] * (1 - radial), p[2]]
    let before = 1,
      after = 1,
      value: number | undefined
    for (const h of C.fan(i)) {
      const a = C.head(h),
        b = C.opposite(h)!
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
    this.work.move(i, q)
    this.signal[i] = value
    this.goal[i] = this.size(q)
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
    const { C } = this
    this.counts = { split: 0, contract: 0, flip: 0, moved: 0 }
    for (let i = 0; i < C.vertices; i++) this.goal[i] = this.size(this.point(i))
    for (let pass = 0; pass < passes; pass++) {
      const long: { e: number; length: number }[] = []
      for (let e = 0; e < C.edges; e++) {
        const length = this.length(2 * e)
        if (this.ratio(C.tail(2 * e), C.head(2 * e), length) > upper) long.push({ e, length })
      }
      long.sort((a, b) => b.length - a.length)
      for (const { e } of long) this.split(2 * e)
      // A removal can move another edge into this number. Look again before
      // going on to the next.
      for (let e = 0; e < C.edges;) {
        const h = 2 * e
        if (
          this.ratio(C.tail(h), C.head(h), this.length(h)) < lower &&
          (this.contract(h) || this.contract(C.twin(h)))
        )
          continue
        e++
      }
      for (let h = 0; h < 2 * C.edges; h += 2) this.improve(h)
      if (smooth) for (let i = 0; i < C.vertices; i++) this.relax(i)
    }
    return this.snapshot()
  }
  snapshot() {
    const { C } = this
    const { x, faces } = this.work.finish().mesh.geometry()
    const field = Float64Array.from(this.signal),
      goal = Float64Array.from(this.goal)
    const exact = field.map((_, i) => sample(this.point(i)))
    const error = field.map((v, i) => Math.abs(v - exact[i]!))
    let minAngle = 180,
      within = 0
    for (let h = 0; h < 2 * C.edges; h += 2) {
      const ratio = this.ratio(C.tail(h), C.head(h), this.length(h))
      if (ratio >= lower && ratio <= upper) within++
    }
    for (let h = 0; h < 2 * C.edges; h++) {
      const a = this.point(C.tail(h)),
        u = sub(this.point(C.head(h)), a),
        v = sub(this.point(C.opposite(h)!), a)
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
      within: within / C.edges,
      counts: { ...this.counts },
      center: this.center,
    }
  }
}
