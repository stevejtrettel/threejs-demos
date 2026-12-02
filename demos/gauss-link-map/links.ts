/**
 * The links and their deformations, and Gauss' integral. Mathematics only, no
 * three.js, so it can be checked in node.
 *
 * Ported from sjtSite `src/demo-kit/shared/linking/links.js` (the Gauss
 * linking number series, Feb 2026). Same sign conventions:
 *
 *   difference map   F(s,t) = (K(s) − L(t)) / ‖K(s) − L(t)‖   (L(t) towards K(s))
 *   Gauss integrand  (L − K) · (K′ × L′) / ‖K − L‖³
 *
 * so the Hopf link comes out at +1, and the integrand is the Jacobian of F
 * (an area form pulled back from S²) up to a positive factor.
 *
 * Each link is a one-parameter family u ∈ [0,1] in which one component is
 * pushed through the other exactly once, near u = ½. Nothing else moves.
 */

export const TAU = 2 * Math.PI
export type V3 = [number, number, number]
export type Curve = (s: number) => V3

export interface Config { K: Curve; Kp: Curve; L: Curve; Lp: Curve }

export interface Family {
  key: string
  name: string
  at(u: number): Config
  /** u at which the two components meet (found numerically, for reference). */
  meet: number
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: V3) => Math.hypot(a[0], a[1], a[2])
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]

const circle = (c: V3, e1: V3, e2: V3, r: number) => ({
  f: (s: number): V3 => [0, 1, 2].map((i) => c[i] + r * (Math.cos(s) * e1[i] + Math.sin(s) * e2[i])) as V3,
  d: (s: number): V3 => [0, 1, 2].map((i) => r * (-Math.sin(s) * e1[i] + Math.cos(s) * e2[i])) as V3,
})

// ── Hopf: two round circles, the second slid along the x-axis ──────────────
// K the unit circle in the xy-plane; L the unit circle in the xz-plane
// centred at (c, 0, 0). Linked for 0 < c < 2, they meet at c = 2.
const hopf: Family = {
  key: 'hopf',
  name: 'Hopf',
  meet: 0.5,
  at(u) {
    const c = 1 + 2 * u
    return {
      K: (s) => [Math.cos(s), Math.sin(s), 0],
      Kp: (s) => [-Math.sin(s), Math.cos(s), 0],
      L: (t) => [c + Math.cos(t), 0, Math.sin(t)],
      Lp: (t) => [-Math.sin(t), 0, Math.cos(t)],
    }
  },
}

// ── trefoil and circle ─────────────────────────────────────────────────────
// The clasp of the series' link-homotopy figure: a ring around one strand of
// a trefoil, in the plane normal to the strand. Here the ring slides in its
// own plane until the strand leaves through its rim.
const trefoil = (t: number): V3 => [Math.sin(t) + 2 * Math.sin(2 * t), Math.cos(t) - 2 * Math.cos(2 * t), -Math.sin(3 * t)]
const trefoilD = (t: number): V3 => [Math.cos(t) + 4 * Math.cos(2 * t), -Math.sin(t) + 4 * Math.sin(2 * t), -3 * Math.cos(3 * t)]
const RING_T = Math.PI / 3
const RING_R = 1.05
const ringFrame = (() => {
  const c = trefoil(RING_T)
  const d = trefoilD(RING_T)
  const tan = scale(d, 1 / norm(d))
  let e1: V3 = [0, 0, 1]
  e1 = sub(e1, scale(tan, dot(e1, tan)))
  e1 = scale(e1, 1 / norm(e1))
  const e2 = cross(e1, tan)
  return { c, e1, e2 }
})()
export const TREFOIL_SLIDE = 2.1

const trefoilRing: Family = {
  key: 'trefoil',
  name: 'Trefoil and circle',
  meet: 0.5,
  at(u) {
    const { c, e1, e2 } = ringFrame
    // offset along e1 (upwards, out of the trefoil's plane), so the ring
    // lifts off the strand rather than sliding into its neighbours.
    const off = add(c, scale(e1, TREFOIL_SLIDE * u))
    const ring = circle(off, e1, e2, RING_R)
    return { K: ring.f, Kp: ring.d, L: trefoil, Lp: trefoilD }
  },
}

// ── Whitehead ──────────────────────────────────────────────────────────────
// L a figure eight with one self-crossing (so an unknot), lobes along x; K a
// saddle-shaped ring around the crossing, weaving over and under the four
// arms in turn. That is the standard alternating five-crossing diagram, so
// this is the Whitehead link, and its linking number is 0. The deformation
// lifts one arm of L (a bump in z only) up through the ring where the ring
// passes over it: one crossing changes, and the linking number becomes ±1.
const WH_A = 2.0, WH_B = 1.15, WH_C = 0.42, WH_R = 1.05, WH_D = 0.8
const WH_SIGMA = 0.3, WH_LIFT = 0.78
// the parameter where L's first arm passes under the ring (|xy| = WH_R)
const WH_T0 = (() => {
  let a = 0.01, b = 1.2
  const f = (t: number) => Math.hypot(WH_A * Math.sin(t), WH_B * Math.sin(2 * t)) - WH_R
  for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (f(m) < 0) a = m; else b = m }
  return (a + b) / 2
})()
const wrap = (d: number) => { const x = ((d % TAU) + TAU) % TAU; return x > Math.PI ? x - TAU : x }
const bump = (t: number) => Math.exp(-((wrap(t - WH_T0) / WH_SIGMA) ** 2))
const bumpD = (t: number) => bump(t) * (-2 * wrap(t - WH_T0)) / (WH_SIGMA * WH_SIGMA)

const whitehead: Family = {
  key: 'whitehead',
  name: 'Whitehead',
  meet: 0.5,
  at(u) {
    const h = WH_LIFT * u
    return {
      K: (s) => [WH_R * Math.cos(s), WH_R * Math.sin(s), WH_D * Math.sin(2 * s)],
      Kp: (s) => [-WH_R * Math.sin(s), WH_R * Math.cos(s), 2 * WH_D * Math.cos(2 * s)],
      L: (t) => [WH_A * Math.sin(t), WH_B * Math.sin(2 * t), WH_C * Math.cos(t) + h * bump(t)],
      Lp: (t) => [WH_A * Math.cos(t), 2 * WH_B * Math.cos(2 * t), -WH_C * Math.sin(t) + h * bumpD(t)],
    }
  },
}

export const FAMILIES: Family[] = [hopf, trefoilRing, whitehead]

export function gaussIntegrand(cfg: Config, s: number, t: number): number {
  const K = cfg.K(s), L = cfg.L(t)
  const r = norm(sub(K, L))
  return dot(sub(L, K), cross(cfg.Kp(s), cfg.Lp(t))) / (r * r * r)
}

/** Link(K, L) by the midpoint rule on an N × N grid. */
export function linkNumber(cfg: Config, N = 200): number {
  const h = TAU / N
  const Ks: V3[] = [], Kd: V3[] = [], Ls: V3[] = [], Ld: V3[] = []
  for (let i = 0; i < N; i++) {
    const x = (i + 0.5) * h
    Ks.push(cfg.K(x)); Kd.push(cfg.Kp(x)); Ls.push(cfg.L(x)); Ld.push(cfg.Lp(x))
  }
  let total = 0
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const D = sub(Ls[j], Ks[i])
    const r = norm(D)
    total += dot(D, cross(Kd[i], Ld[j])) / (r * r * r)
  }
  return (total * h * h) / (4 * Math.PI)
}

export function separation(cfg: Config, N = 200): number {
  const Ks: V3[] = [], Ls: V3[] = []
  for (let i = 0; i < N; i++) { Ks.push(cfg.K((TAU * i) / N)); Ls.push(cfg.L((TAU * i) / N)) }
  let best = Infinity
  for (const a of Ks) for (const b of Ls) best = Math.min(best, norm(sub(a, b)))
  return best
}
