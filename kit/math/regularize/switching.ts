// Switching binary regularization for three bodies: integrate in Cartesian
// coordinates while the bodies are apart, and in Levi-Civita coordinates for a
// pair (LeviCivitaPair) while that pair is close and dominant.
// Adapted from choreographies@c93885a. See docs/library/pythagorean.md.
//
// The criterion is scale-free: for a pair i–j with third body k,
//   ρ_ij = r_ij / min(r_ik, r_jk),
// how much closer the two are to each other than to the third. Enter LC(i–j)
// when the closest pair has ρ < enter; leave when ρ > leave (> enter, so a pair
// near the threshold doesn't flip back and forth). Near a triple encounter no
// pair has small ρ, and we stay Cartesian.
//
// RegularizedStepper is a Stepper in physical time t whose y is always the
// Cartesian state [q | v], so every driver works with it unchanged. Inside, one
// DOP853 integrates the current chart: Cartesian in t, or LC(i–j) in the
// fictitious time s, on the total energy E at the moment of entry. After each
// accepted step the chart is chosen again; on a change the state is converted
// (exactly) and a new inner stepper starts there. The stepper that took the
// last step is kept for interpolate() and rewind(). In an LC step, a physical
// time t is found as the s with t(s) = t (physical-time.ts). Internally
// everything is in the center-of-mass frame, which moves uniformly.

import { Dop853 } from '../integrate/dop853.ts'
import type { StepStats, StepStatus, OdeSystem } from '../integrate/types.ts'
import type { PlanarThreeBody } from '../three-body.ts'
import type { RecordedStep, RecordingStepper } from '../integrate/trajectory.ts'
import { LeviCivitaPair } from './levi-civita-pair.ts'
import { CenterOfMassMotion, landAtTime, sAtTime } from './physical-time.ts'

/** A pair of bodies [i, j], i < j. */
export type Pair = readonly [number, number]

export interface SwitchingThresholds {
  /** Enter LC(i–j) when the closest pair's ρ is below this. */
  readonly enter: number
  /** Leave it when its ρ is above this. */
  readonly leave: number
}

export const DEFAULT_THRESHOLDS: SwitchingThresholds = { enter: 0.1, leave: 0.2 }

const PAIRS: readonly Pair[] = [
  [0, 1],
  [0, 2],
  [1, 2],
]

/** ρ_ij = r_ij / min(r_ik, r_jk) for positions q (first 6 entries). */
export function pairRatio(q: Float64Array, pair: Pair): number {
  const [i, j] = pair,
    k = 3 - i - j
  const d = (a: number, b: number) =>
    Math.hypot(q[2 * b]! - q[2 * a]!, q[2 * b + 1]! - q[2 * a + 1]!)
  return d(i, j) / Math.min(d(i, k), d(j, k))
}

/**
 * The chart to integrate in at positions q, given the current one: a pair for
 * LC(i–j), or null for Cartesian.
 */
export function chooseChart(
  q: Float64Array,
  current: Pair | null,
  thresholds: SwitchingThresholds = DEFAULT_THRESHOLDS,
): Pair | null {
  // The three distances once (r_ij = r_ji exactly: hypot ignores signs), then ρ as pairRatio has it.
  const r01 = Math.hypot(q[2]! - q[0]!, q[3]! - q[1]!),
    r02 = Math.hypot(q[4]! - q[0]!, q[5]! - q[1]!),
    r12 = Math.hypot(q[4]! - q[2]!, q[5]! - q[3]!)
  const r = (a: number, b: number) => (a + b === 1 ? r01 : a + b === 2 ? r02 : r12)
  const ratio = (pair: Pair) => {
    const [i, j] = pair,
      k = 3 - i - j
    return r(i, j) / Math.min(r(i, k), r(j, k))
  }
  if (current !== null && ratio(current) <= thresholds.leave) return current
  let best: Pair | null = null,
    bestRatio = thresholds.enter
  for (const pair of PAIRS) {
    const rho = ratio(pair)
    if (rho < bestRatio) {
      best = pair
      bestRatio = rho
    }
  }
  return best
}

export interface RegularizedStepperOptions {
  /** Relative and absolute tolerance of the inner DOP853 (in every chart). */
  readonly rtol: number
  readonly atol: number
  readonly thresholds?: SwitchingThresholds
}

/** An inner stepper and its chart (pair = null: Cartesian, integrating in t). */
interface Leg {
  readonly stepper: Dop853
  readonly pair: LeviCivitaPair | null
}

export class RegularizedStepper implements RecordingStepper {
  /** The Cartesian system that y solves (three bodies, Newtonian). */
  readonly system: OdeSystem
  private readonly problem: PlanarThreeBody
  /** Chart changes since reset(). */
  switches = 0

  private readonly rtol: number
  private readonly atol: number
  private readonly thresholds: SwitchingThresholds
  private readonly cartesian: Dop853 // reused for every Cartesian leg
  private next!: Leg // takes the next step
  private last!: Leg // took the last accepted step; keeps its dense output
  private direction: 1 | -1 = 1
  private tCur = Number.NaN
  private tStart = Number.NaN
  private readonly yCur = new Float64Array(12)
  private readonly yPrev = new Float64Array(12)
  private hasStep = false //   the last step can be interpolated
  private canRewind = false
  private switchedLast = false // the chart changed at the end of the last step

  private motion!: CenterOfMassMotion

  private readonly frame = new Float64Array(12) // a Cartesian state in the center-of-mass frame
  private readonly w = new Float64Array(9) //      an LC state
  private readonly statsData: StepStats = {
    evaluations: 0,
    accepted: 0,
    rejected: 0,
    lastError: Number.NaN,
  }

  constructor(problem: PlanarThreeBody, options: RegularizedStepperOptions) {
    this.problem = problem
    this.system = problem.system
    this.rtol = options.rtol
    this.atol = options.atol
    this.thresholds = { ...(options.thresholds ?? DEFAULT_THRESHOLDS) }
    const { enter, leave } = this.thresholds
    if (!(0 < enter && enter < leave && leave < 1))
      throw new RangeError('Expected 0 < enter < leave < 1')
    this.cartesian = new Dop853(this.system, { rtol: this.rtol, atol: this.atol })
  }

  get t(): number {
    return this.tCur
  }
  get y(): Float64Array {
    return this.yCur
  }
  get tPrev(): number {
    return this.tStart
  }
  get stats(): Readonly<StepStats> {
    return this.statsData
  }

  /** Signed size of the next step, in t (for an LC leg, estimated as dt/ds times the step in s). */
  get hNext(): number {
    const { stepper, pair } = this.next
    return pair === null ? stepper.hNext : stepper.hNext * pair.timeRate(stepper.y)
  }

  /** The chart of the next step: a pair, or null for Cartesian. */
  get chart(): Pair | null {
    return this.next.pair?.pair ?? null
  }

  /** The chart the last accepted step was taken in. */
  get lastChart(): Pair | null {
    return this.last.pair?.pair ?? null
  }

  reset(t0: number, y0: Float64Array, direction: 1 | -1 = 1, h0?: number): void {
    if (y0.length !== 12) throw new RangeError(`y0 has length ${y0.length}, expected 12`)
    this.direction = direction
    if (!Number.isFinite(t0) || !y0.every(Number.isFinite))
      throw new RangeError('Invalid initial state')
    this.motion = new CenterOfMassMotion(this.problem.masses, y0, t0, this.frame)
    this.yCur.set(y0)
    this.yPrev.set(y0)
    this.tCur = this.tStart = t0
    const s = this.statsData
    s.evaluations = 0
    s.accepted = 0
    s.rejected = 0
    s.lastError = Number.NaN
    this.switches = 0
    this.next = this.enter(chooseChart(this.frame, null, this.thresholds), t0, this.frame, h0)
    this.last = this.next
    this.hasStep = false
    this.canRewind = false
    this.switchedLast = false
  }

  step(tLimit?: number): StepStatus {
    if (Number.isNaN(this.tCur)) throw new Error('RegularizedStepper.step: call reset() first')
    const dir = this.direction
    if (tLimit !== undefined && (tLimit - this.tCur) * dir <= 0) return 'reachedLimit'

    if (tLimit !== undefined && !Number.isFinite(tLimit)) throw new RangeError('Invalid time limit')
    const leg = this.next,
      { stepper, pair } = leg
    const evaluations = stepper.stats.evaluations,
      rejected = stepper.stats.rejected
    let status: StepStatus,
      landed = false
    if (pair === null) status = stepper.step(tLimit)
    else {
      status = stepper.step()
      if (
        status === 'ok' &&
        tLimit !== undefined &&
        (stepper.y[pair.timeIndex]! - tLimit) * dir > 0
      ) {
        const landing = landAtTime(stepper, pair, tLimit, this.w)
        landed = landing === 'landed'
        status = landing === 'landed' || landing === 'short' ? 'ok' : landing
      }
    }
    this.statsData.evaluations += stepper.stats.evaluations - evaluations
    this.statsData.rejected += stepper.stats.rejected - rejected
    this.statsData.lastError = stepper.stats.lastError
    if (status !== 'ok') return status

    if (pair && !landed && !((stepper.y[pair.timeIndex]! - this.tCur) * dir > 0)) {
      stepper.rewind()
      return 'stepTooSmall'
    }
    // Accepted.
    this.yPrev.set(this.yCur)
    this.tStart = this.tCur
    this.last = leg
    if (pair === null) {
      this.frame.set(stepper.y)
      this.tCur = stepper.t
    } else {
      pair.toCartesian(stepper.y, this.frame)
      this.tCur = landed ? tLimit! : stepper.y[pair.timeIndex]!
    }
    this.motion.fromFrame(this.frame, this.tCur, this.yCur)
    this.statsData.accepted += 1
    this.hasStep = true
    this.canRewind = true

    // Choose the chart again.
    const current = pair?.pair ?? null,
      chart = chooseChart(this.frame, current, this.thresholds)
    this.switchedLast = !samePair(chart, current)
    if (this.switchedLast) {
      this.next = this.enter(chart, this.tCur, this.frame)
      this.switches += 1
    }
    return 'ok'
  }

  interpolate(t: number, out: Float64Array): void {
    if (t === this.tCur) {
      out.set(this.yCur)
      return
    }
    if (!this.hasStep)
      throw new RangeError(
        `interpolate(${t}): no step to interpolate (only t = ${this.tCur} is available)`,
      )
    if (t === this.tStart) {
      out.set(this.yPrev)
      return
    }
    if (!((t - this.tStart) * (t - this.tCur) <= 0))
      throw new RangeError(
        `interpolate(${t}): outside the last step [${this.tStart}, ${this.tCur}]`,
      )
    const { stepper, pair } = this.last
    const before = stepper.stats.evaluations
    if (pair === null) stepper.interpolate(t, this.frame)
    else {
      stepper.interpolate(sAtTime(stepper, pair, t, this.w), this.w)
      pair.toCartesian(this.w, this.frame)
    }
    this.statsData.evaluations += stepper.stats.evaluations - before
    this.motion.fromFrame(this.frame, t, out)
  }

  captureStep(): RecordedStep {
    if (!this.hasStep) throw new Error('No accepted step to record')
    const { stepper, pair } = this.last
    const before = stepper.stats.evaluations
    const native = stepper.captureStep()
    this.statsData.evaluations += stepper.stats.evaluations - before
    return new PhysicalStep(
      native,
      pair,
      this.motion,
      this.tStart,
      this.tCur,
      this.yPrev,
      this.yCur,
    )
  }

  rewind(): void {
    if (!this.canRewind)
      throw new Error('RegularizedStepper.rewind: no step to rewind (once per accepted step)')
    this.last.stepper.rewind()
    this.next = this.last
    if (this.switchedLast) this.switches -= 1
    this.yCur.set(this.yPrev)
    this.tCur = this.tStart
    this.hasStep = false
    this.canRewind = false
    this.switchedLast = false
  }

  // --- internals ------------------------------------------------------------------

  /** A new leg in `chart`, starting at the center-of-mass-frame state y at time t. */
  private enter(chart: Pair | null, t: number, y: Float64Array, h0?: number): Leg {
    if (chart === null) {
      this.cartesian.reset(t, y, this.direction, h0)
      return { stepper: this.cartesian, pair: null }
    }
    // A pair's masses and energy are fixed for its entire lifetime, including replay.
    const pair = new LeviCivitaPair({
      masses: this.problem.masses,
      pair: chart,
      energy: this.problem.energy(y),
    })
    const stepper = new Dop853(pair, { rtol: this.rtol, atol: this.atol })
    pair.fromCartesian(y, t, this.w)
    stepper.reset(
      0,
      this.w,
      this.direction,
      h0 === undefined ? undefined : h0 / pair.timeRate(this.w),
    )
    return { stepper, pair }
  }
}

/** Whether two charts (pairs, or null for Cartesian) are the same. */
export function samePair(a: Pair | null, b: Pair | null): boolean {
  return a === b || (a !== null && b !== null && a[0] === b[0] && a[1] === b[1])
}

// Keep native interpolation in s, with its own clock. Never retain the live
// stepper or reinterpret its polynomial as a function of physical time.
class PhysicalStep implements RecordedStep {
  readonly from: number
  readonly reached: number
  readonly tPrev: number
  readonly t: number
  readonly byteLength: number
  private readonly native: RecordedStep
  private readonly pair: LeviCivitaPair['projection'] | null
  private readonly motion: CenterOfMassMotion
  private readonly start: Float64Array
  private readonly end: Float64Array
  private readonly scratch: Float64Array | null

  constructor(
    native: RecordedStep,
    pair: LeviCivitaPair | null,
    motion: CenterOfMassMotion,
    from: number,
    reached: number,
    start: Float64Array,
    end: Float64Array,
  ) {
    this.native = native
    this.tPrev = native.from
    this.t = native.reached
    this.pair = pair?.projection ?? null
    this.motion = motion
    this.from = from
    this.reached = reached
    this.start = start.slice()
    this.end = end.slice()
    this.scratch = pair ? new Float64Array(pair.dimension) : null
    this.byteLength =
      native.byteLength + start.byteLength + end.byteLength + (this.scratch?.byteLength ?? 0)
  }

  interpolate(s: number, out: Float64Array) {
    this.native.evaluateInto(out, s)
  }

  evaluateInto(out: Float64Array, t: number) {
    if (out.length !== 12) throw new RangeError('Expected 12 state components')
    if (t === this.from) return out.set(this.start)
    if (t === this.reached) return out.set(this.end)
    if (!(t > Math.min(this.from, this.reached) && t < Math.max(this.from, this.reached)))
      throw new RangeError('Outside recorded step')
    if (this.pair) {
      const w = this.scratch!
      this.interpolate(sAtTime(this, this.pair, t, w), w)
      this.pair.toCartesian(w, out)
    } else this.native.evaluateInto(out, t)
    this.motion.fromFrame(out, t, out)
  }
}
