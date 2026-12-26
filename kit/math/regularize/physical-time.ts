// Adapted from choreographies@c93885a, src/regularize/. See docs/library/pythagorean.md.
// Running a regularized three-body system in physical time.
//
// A regularized system is smooth in a fictitious time s and carries the
// physical time t in its state, with dt/ds = timeRate(w) ≥ 0 (zero exactly at
// the collisions it regularizes). It maps to and from Cartesian states
// [q | v] in the center-of-mass frame. Examples: LeviCivitaPair (one pair) and
// LemaitreThreeBody (all pairs).
//
import type { OdeSystem, StepStatus, Stepper } from '../integrate/types.ts'
import type { Triple } from '../domain.ts'

export interface RegularizedSystem extends OdeSystem {
  /** Index of the physical time t in the state. */
  readonly timeIndex: number
  /** dt/ds at state w. */
  timeRate(w: Float64Array): number
  /** The state over a Cartesian state y = [q | v] (center-of-mass frame) at time t. */
  fromCartesian(y: Float64Array, t: number, out: Float64Array): void
  /** The Cartesian state [q | v] (center-of-mass frame) of w. */
  toCartesian(w: Float64Array, out: Float64Array): void
}

const EPS = Number.EPSILON

/**
 * The s in the last step of `stepper` (integrating `system` in s) with
 * t(s) = t: safeguarded Newton, using t′ = timeRate. `scratch` has the
 * system's dimension.
 */
export function sAtTime(
  stepper: Pick<Stepper, 'tPrev' | 't' | 'interpolate'>,
  system: Pick<RegularizedSystem, 'timeIndex' | 'timeRate'>,
  t: number,
  scratch: Float64Array,
): number {
  const ti = system.timeIndex
  let lo = Math.min(stepper.tPrev, stepper.t),
    hi = Math.max(stepper.tPrev, stepper.t)
  stepper.interpolate(lo, scratch)
  const tLo = scratch[ti]!
  stepper.interpolate(hi, scratch)
  const tHi = scratch[ti]!
  let s = tHi === tLo ? lo : lo + ((hi - lo) * (t - tLo)) / (tHi - tLo)
  s = Math.max(lo, Math.min(hi, s))
  for (let it = 0; it < 100; it++) {
    stepper.interpolate(s, scratch)
    const f = scratch[ti]! - t
    if (f === 0) return s
    if (f < 0) lo = s
    else hi = s
    let next = s - f / system.timeRate(scratch)
    if (!(next > lo && next < hi)) next = 0.5 * (lo + hi)
    if (Math.abs(next - s) <= 2 * EPS * Math.max(Math.abs(lo), Math.abs(hi), 1e-300)) return next
    s = next
  }
  return s
}

/**
 * How a landing ended: "landed", the step now ends at tLimit; "short", the stepper took a shorter step,
 * which ends before tLimit; or the status of a failed step (the stepper is then back at the step's start).
 */
export type Landing = 'landed' | 'short' | Exclude<StepStatus, 'ok' | 'reachedLimit'>

/**
 * The step just taken by `stepper` went past physical time tLimit: retake it to end at the s with
 * t(s) = tLimit.
 *
 * The dense output gives a first s (sAtTime), good to about the tolerance. Each retaken step's end is
 * then corrected by Newton's method on its own clock, kept inside a bracket: t increases with s, so
 * the s sought lies between the step's start and its old end, and each retake narrows that. A
 * correction that would leave the bracket, or that follows one which did not halve the miss, bisects
 * the bracket instead. Plain Newton is not enough: at a collision the rate t′ is 0 and t(s) flattens
 * to a triple root, where a correction can land before the start of the step
 * (test/physical-time.test.ts).
 *
 * Landed means the clock is within 4 ε of tLimit, or the bracket has shrunk to rounding in s (the
 * clock cannot be brought closer). This is the only test of having landed: the caller then takes the
 * time to be tLimit exactly.
 */
export function landAtTime(
  stepper: Stepper,
  system: RegularizedSystem,
  tLimit: number,
  scratch: Float64Array,
): Landing {
  const ti = system.timeIndex,
    sStart = stepper.tPrev,
    forward = stepper.t > sStart
  // t(lo) < tLimit < t(hi): the step's two ends, in increasing s.
  let lo = Math.min(sStart, stepper.t),
    hi = Math.max(sStart, stepper.t)
  let s = sAtTime(stepper, system, tLimit, scratch)
  if (!(s > lo && s < hi)) s = 0.5 * (lo + hi)
  let missBefore = Infinity // |miss| of the retake before, if a Newton correction followed it
  for (;;) {
    stepper.rewind()
    const status = stepper.step(s)
    if (status === 'reachedLimit') throw new Error('landAtTime: a trial at the start of the step')
    if (status !== 'ok') return status
    const sEnd = stepper.t,
      miss = stepper.y[ti]! - tLimit
    if (Math.abs(miss) <= 4 * EPS * Math.max(1, Math.abs(tLimit))) return 'landed'
    // A shorter step than asked for, ending before the limit, is an ordinary step.
    if (sEnd !== s && miss < 0 === forward) return 'short'
    if (miss < 0) lo = sEnd
    else hi = sEnd
    if (hi - lo <= 4 * EPS * Math.max(Math.abs(lo), Math.abs(hi))) return 'landed'
    s = sEnd - miss / system.timeRate(stepper.y)
    if (s > lo && s < hi && Math.abs(miss) <= 0.5 * missBefore) missBefore = Math.abs(miss)
    else {
      s = 0.5 * (lo + hi)
      missBefore = Infinity
    }
  }
}

// A recording can share this frame across all its legs. Reset creates a new one.
export class CenterOfMassMotion {
  private readonly t0: number
  private readonly x: number
  private readonly y: number
  private readonly vx: number
  private readonly vy: number

  constructor(m: Triple, state: Float64Array, t: number, frame: Float64Array) {
    const total = m[0] + m[1] + m[2]
    const mean = (k: number) =>
      (m[0] * state[k]! + m[1] * state[k + 2]! + m[2] * state[k + 4]!) / total
    this.t0 = t
    this.x = mean(0)
    this.y = mean(1)
    this.vx = mean(6)
    this.vy = mean(7)
    for (let i = 0; i < 6; i += 2) {
      frame[i] = state[i]! - this.x
      frame[i + 1] = state[i + 1]! - this.y
      frame[i + 6] = state[i + 6]! - this.vx
      frame[i + 7] = state[i + 7]! - this.vy
    }
  }

  fromFrame(frame: Float64Array, t: number, out: Float64Array) {
    const x = this.x + this.vx * (t - this.t0),
      y = this.y + this.vy * (t - this.t0)
    for (let i = 0; i < 6; i += 2) {
      out[i] = frame[i]! + x
      out[i + 1] = frame[i + 1]! + y
      out[i + 6] = frame[i + 6]! + this.vx
      out[i + 7] = frame[i + 7]! + this.vy
    }
  }
}
