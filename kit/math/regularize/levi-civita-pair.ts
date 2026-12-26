// Adapted from choreographies@c93885a, src/regularize/. See docs/library/pythagorean.md.
// The planar three-body problem with one pair (i, j) Levi-Civita regularized,
// on a fixed total energy E: for close i–j encounters while the third body k
// is farther away. In the center-of-mass frame, with Jacobi coordinates
//   q = q_j − q_i                                              the pair,
//   R = q_k − c,  c = (m_i q_i + m_j q_j)/μ,  μ = m_i + m_j    body k about the pair's center of mass,
// the pair moves as Kepler plus the tidal acceleration of body k,
//   q̈ = −μ q/|q|³ + F,   F = m_k [(q_k − q_j)/r_jk³ − (q_k − q_i)/r_ik³],
// and R̈ = (M/μ) q̈_k, with q̈_k = m_i (q_i − q_k)/r_ik³ + m_j (q_j − q_k)/r_jk³.
//
// Levi-Civita on the pair (dt = |q| ds, q = z², as in levi-civita.ts):
//   z″ = (h/2) z + ½ |z|² z̄ F,   R′ = |z|² V,   V′ = |z|² R̈,   t′ = |z|²,
// where h = ½|q̇|² − μ/|q| is the pair's Kepler energy. It is not a state
// variable: it follows from the total energy,
//   E = m_pair h + ½ m_out |V|² − m_i m_k/r_ik − m_j m_k/r_jk,
// with the Jacobi reduced masses m_pair = m_i m_j/μ, m_out = μ m_k/M. Every term
// is smooth at z = 0 (whereas h = (2|z′|² − μ)/|z|² from z′ is 0/0 there).
// Along the flow this h changes by h′ = q′ · F, the work done by body k, and
// 2|z′|² − h|z|² = μ is preserved: constraint() is the check.
//
// With F = 0 this is RegularizedKepler. The F-term vanishes at z = 0, so an
// i–j collision is a regular point; collisions with body k are still singular.
//
// State [z, z′, R, V, t] = [x, y, x′, y′, Rx, Ry, Vx, Vy, t] (length 9).
// Cartesian states are [q | v] (length 12); bodies 1, 2, 3 are indices 0, 1, 2.

import type { RegularizedSystem } from './physical-time.ts'

export interface LeviCivitaPairOptions {
  /** The three masses. */
  readonly masses: readonly number[]
  /** The regularized pair [i, j]: distinct indices in 0, 1, 2. q = q_j − q_i. */
  readonly pair: readonly [number, number]
  /** The total energy E = K − U of the motion, e.g. planarThreeBody().energy at the start. */
  readonly energy: number
}

// Only masses and labels enter the inverse map. Recording a leg retains
// this small, immutable projection without the integrator or its RHS buffers.
export function pairProjection(m: readonly number[], [i, j]: readonly [number, number]) {
  const k = 3 - i - j,
    mi = m[i]!,
    mj = m[j]!,
    mk = m[k]!,
    mu = mi + mj
  const f = -mk / (mu + mk)
  function timeRate(w: Float64Array) {
    return w[0]! * w[0]! + w[1]! * w[1]!
  }
  function unpack(out: Float64Array, offset: number, x: number, y: number, X: number, Y: number) {
    const cx = f * X,
      cy = f * Y
    out[offset + 2 * i] = cx - (mj / mu) * x
    out[offset + 2 * i + 1] = cy - (mj / mu) * y
    out[offset + 2 * j] = cx + (mi / mu) * x
    out[offset + 2 * j + 1] = cy + (mi / mu) * y
    out[offset + 2 * k] = cx + X
    out[offset + 2 * k + 1] = cy + Y
  }
  function positions(w: Float64Array, out: Float64Array) {
    const x = w[0]!,
      y = w[1]!
    unpack(out, 0, x * x - y * y, 2 * x * y, w[4]!, w[5]!)
  }
  function toCartesian(w: Float64Array, out: Float64Array) {
    const x = w[0]!,
      y = w[1]!,
      dx = w[2]!,
      dy = w[3]!,
      r = timeRate(w)
    if (r === 0) throw new RangeError('Velocity undefined at binary collision')
    positions(w, out)
    unpack(out, 6, (2 * (x * dx - y * dy)) / r, (2 * (x * dy + y * dx)) / r, w[6]!, w[7]!)
  }
  return Object.freeze({ timeIndex: 8, timeRate, positions, toCartesian })
}

export class LeviCivitaPair implements RegularizedSystem {
  readonly projection: ReturnType<typeof pairProjection>
  readonly dimension = 9
  readonly timeIndex = 8
  readonly masses: Float64Array
  readonly pair: readonly [number, number]
  /** The third body, k. */
  readonly third: number
  /** The total energy E. Fixed for one leg. */
  readonly energy: number
  /** μ = m_i + m_j, the pair's mass. */
  readonly mu: number

  private readonly mi: number
  private readonly mj: number
  private readonly mk: number
  private readonly mPair: number //  m_i m_j / μ
  private readonly mOut: number //   μ m_k / M
  private readonly kOut: number //   M / μ, in R̈ = (M/μ) q̈_k
  private readonly q = new Float64Array(2)
  private readonly v = new Float64Array(2)
  private readonly pulled = new Float64Array(6) // [F, R̈, r_ik, r_jk], see pull()

  constructor(options: LeviCivitaPairOptions) {
    const m = options.masses,
      [i, j] = options.pair
    if (m.length !== 3) throw new RangeError(`need 3 masses, got ${m.length}`)
    if (!m.every(x => x > 0 && Number.isFinite(x)))
      throw new RangeError('masses must be finite and > 0')
    if (!([0, 1, 2].includes(i) && [0, 1, 2].includes(j) && i !== j))
      throw new RangeError(`pair must be two distinct indices in 0..2, got [${i}, ${j}]`)
    if (!Number.isFinite(options.energy))
      throw new RangeError(`energy must be finite, got ${options.energy}`)
    this.masses = Float64Array.from(m)
    this.pair = Object.freeze([i, j] as const)
    this.projection = pairProjection(m, this.pair)
    this.third = 3 - i - j
    this.energy = options.energy
    this.mi = m[i]!
    this.mj = m[j]!
    this.mk = m[this.third]!
    this.mu = this.mi + this.mj
    const M = this.mu + this.mk
    this.mPair = (this.mi * this.mj) / this.mu
    this.mOut = (this.mu * this.mk) / M
    this.kOut = M / this.mu
  }

  rhs(_s: number, w: Float64Array, out: Float64Array): void {
    const x = w[0]!,
      y = w[1]!,
      r = x * x + y * y,
      p = this.pull(w),
      Fx = p[0]!,
      Fy = p[1]!
    const h = this.pairEnergyFrom(w, p)
    // z″ = (h/2) z + ½ r z̄ F, with z̄ F = (x Fx + y Fy) + i (x Fy − y Fx).
    out[0] = w[2]!
    out[1] = w[3]!
    out[2] = 0.5 * h * x + 0.5 * r * (x * Fx + y * Fy)
    out[3] = 0.5 * h * y + 0.5 * r * (x * Fy - y * Fx)
    out[4] = r * w[6]!
    out[5] = r * w[7]!
    out[6] = r * p[2]!
    out[7] = r * p[3]!
    out[8] = r
  }

  /** dt/ds = |z|² = r_ij. */
  timeRate(w: Float64Array): number {
    return this.projection.timeRate(w)
  }

  /** h = ½|q̇|² − μ/|q|, the pair's Kepler energy, from E. */
  pairEnergy(w: Float64Array): number {
    return this.pairEnergyFrom(w, this.pull(w))
  }

  /** 2|z′|² − h|z|² − μ: zero along exact solutions. A check on the integration. */
  constraint(w: Float64Array): number {
    const x = w[0]!,
      y = w[1]!,
      dx = w[2]!,
      dy = w[3]!
    return 2 * (dx * dx + dy * dy) - this.pairEnergy(w) * (x * x + y * y) - this.mu
  }

  /**
   * |F| / (μ/r_ij²): body k's tidal pull on the pair against the pair's own
   * attraction. Small: the pair is a slightly perturbed Kepler orbit. Near 1 or
   * more: body k matters as much as the partner, and h is no longer the energy
   * of a binary in any useful sense.
   */
  tidalRatio(w: Float64Array): number {
    const r = w[0]! * w[0]! + w[1]! * w[1]!,
      p = this.pull(w)
    return (Math.hypot(p[0]!, p[1]!) * r * r) / this.mu
  }

  /**
   * The state w (length 9) over a Cartesian state y = [q | v] (length 12, in the
   * center-of-mass frame, bodies i and j not colliding) at time t.
   */
  fromCartesian(y: Float64Array, t: number, out: Float64Array): void {
    const [i, j] = this.pair,
      k = this.third,
      mi = this.mi,
      mj = this.mj,
      mu = this.mu,
      q = this.q,
      v = this.v
    q[0] = y[2 * j]! - y[2 * i]!
    q[1] = y[2 * j + 1]! - y[2 * i + 1]!
    v[0] = y[6 + 2 * j]! - y[6 + 2 * i]!
    v[1] = y[6 + 2 * j + 1]! - y[6 + 2 * i + 1]!
    toLeviCivita(q, v, out)
    for (let d = 0; d < 2; d++) {
      out[4 + d] = y[2 * k + d]! - (mi * y[2 * i + d]! + mj * y[2 * j + d]!) / mu
      out[6 + d] = y[6 + 2 * k + d]! - (mi * y[6 + 2 * i + d]! + mj * y[6 + 2 * j + d]!) / mu
    }
    out[8] = t
  }

  /**
   * The Cartesian state [q | v] (length 12, center-of-mass frame) of w into out.
   * Velocities of bodies i and j are infinite at z = 0. The time is w[8].
   */
  toCartesian(w: Float64Array, out: Float64Array): void {
    this.projection.toCartesian(w, out)
  }

  // --- internals ------------------------------------------------------------------

  /** m_pair h = E − ½ m_out |V|² + m_i m_k/r_ik + m_j m_k/r_jk, with the distances from pull(). */
  private pairEnergyFrom(w: Float64Array, p: Float64Array): number {
    const Vx = w[6]!,
      Vy = w[7]!,
      mk = this.mk
    return (
      (this.energy -
        0.5 * this.mOut * (Vx * Vx + Vy * Vy) +
        (this.mi * mk) / p[4]! +
        (this.mj * mk) / p[5]!) /
      this.mPair
    )
  }

  /** Body k's pull at state w: [F, R̈, r_ik, r_jk] into the scratch buffer, which is returned. */
  private pull(w: Float64Array): Float64Array {
    const mi = this.mi,
      mj = this.mj,
      mu = this.mu
    const x = w[0]!,
      y = w[1]!,
      qx = x * x - y * y,
      qy = 2 * x * y,
      Rx = w[4]!,
      Ry = w[5]!
    // q_k − q_i = R + (m_j/μ) q,  q_k − q_j = R − (m_i/μ) q;  a_ik = (q_k − q_i)/r_ik³.
    const dix = Rx + (mj / mu) * qx,
      diy = Ry + (mj / mu) * qy
    const djx = Rx - (mi / mu) * qx,
      djy = Ry - (mi / mu) * qy
    const rik = Math.hypot(dix, diy),
      rjk = Math.hypot(djx, djy)
    const ci = 1 / (rik * rik * rik),
      cj = 1 / (rjk * rjk * rjk)
    const aix = ci * dix,
      aiy = ci * diy,
      ajx = cj * djx,
      ajy = cj * djy
    const p = this.pulled
    p[0] = this.mk * (ajx - aix)
    p[1] = this.mk * (ajy - aiy)
    p[2] = -this.kOut * (mi * aix + mj * ajx)
    p[3] = -this.kOut * (mi * aiy + mj * ajy)
    p[4] = rik
    p[5] = rjk
    return p
  }
}

/**
 * [z, z′] (into out[0..4)) over the physical state (q, q̇), taking z = √q on the
 * principal branch. q must be nonzero (at a collision q̇ is infinite and z′ is
 * determined only as a limit).
 */
function toLeviCivita(q: Float64Array, v: Float64Array, out: Float64Array): void {
  const qx = q[0]!,
    qy = q[1]!,
    r = Math.hypot(qx, qy)
  if (!(r > 0)) throw new RangeError('toLeviCivita: q = 0 (collision)')
  // √q without cancellation: take the larger of x, y from a sum, the other from qy = 2xy.
  let x: number, y: number
  if (qx >= 0) {
    x = Math.sqrt(0.5 * (r + qx))
    y = qy / (2 * x)
  } else {
    y = (qy < 0 ? -1 : 1) * Math.sqrt(0.5 * (r - qx))
    x = qy / (2 * y)
  }
  // z′ = ½ q̇ z̄.
  const vx = v[0]!,
    vy = v[1]!
  out[0] = x
  out[1] = y
  out[2] = 0.5 * (vx * x + vy * y)
  out[3] = 0.5 * (vy * x - vx * y)
}
