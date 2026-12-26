import type { RecordedStep, RecordingStepper } from '../integrate/trajectory.ts'
import type { OdeSystem, StepStats } from '../integrate/types.ts'

export interface FixedStepOptions {
  /** Size of every step. It never adapts, which is what keeps the energy error bounded. */
  step: number
}

/** One step of a method: from the state y at time t, with slope = f(t, y), write the
 * state after time h into out. Return false when the step cannot be computed. */
export type Advance = (
  t: number,
  y: Float64Array,
  slope: Float64Array,
  h: number,
  out: Float64Array,
) => boolean

/** Run a one-step method through the kit's stepper interface.
 *
 * Steps land on t₀ + k·step. Only a time limit interrupts this: the last step
 * before it is shortened to end there exactly. Sampling and events use cubic
 * Hermite interpolation between steps, and leave the steps themselves alone. */
export function fixedStepper(
  system: OdeSystem,
  { step }: FixedStepOptions,
  method: (rhs: OdeSystem['rhs']) => Advance,
): RecordingStepper {
  if (!(step > 0 && Number.isFinite(step))) throw new RangeError('Expected a positive finite step')
  const n = system.dimension
  const stats: StepStats = { evaluations: 0, accepted: 0, rejected: 0, lastError: NaN }
  function rhs(t: number, y: Float64Array, out: Float64Array) {
    stats.evaluations++
    system.rhs(t, y, out)
  }
  const advance = method(rhs)

  const y = new Float64Array(n)
  const slope = new Float64Array(n)
  const yPrev = new Float64Array(n)
  const slopePrev = new Float64Array(n)
  const yNext = new Float64Array(n)
  const slopeNext = new Float64Array(n)
  let t = NaN
  let tPrev = NaN
  let h = step
  // Count steps from an origin, so that long runs do not accumulate error in t.
  let origin = NaN
  let count = 0

  function lastStep(): RecordedStep {
    if (t === tPrev) throw new RangeError('No accepted step to interpolate')
    return hermite(tPrev, t, yPrev, y, slopePrev, slope)
  }

  return {
    system,
    y,
    stats,
    get t() {
      return t
    },
    get tPrev() {
      return tPrev
    },
    get hNext() {
      return h
    },

    reset(t0, y0, direction = 1, h0 = step) {
      if (!Number.isFinite(t0) || y0.length !== n || !y0.every(Number.isFinite)) {
        throw new RangeError(`Expected a finite time and ${n} finite coordinates`)
      }
      if (!(h0 > 0 && Number.isFinite(h0))) throw new RangeError('Expected a positive finite step')
      Object.assign(stats, { evaluations: 0, accepted: 0, rejected: 0 })
      h = direction * h0
      t = tPrev = origin = t0
      count = 0
      y.set(y0)
      rhs(t, y, slope)
    },

    step(limit) {
      if (Number.isNaN(t)) throw new Error('Call reset() before step()')
      if (limit !== undefined && (limit - t) * h <= 0) return 'reachedLimit'
      // The test of Dop853: steps this small are lost in rounding when added to t.
      if (0.1 * Math.abs(h) <= Math.abs(t) * Number.EPSILON) return 'stepTooSmall'
      // Absorb a remainder of up to 1% of a step, so rounding leaves no sliver.
      const last = limit !== undefined && (t + 1.01 * h - limit) * h > 0
      const tNext = last ? limit : origin + (count + 1) * h
      if (!advance(t, y, slope, last ? limit - t : h, yNext) || !yNext.every(Number.isFinite)) {
        return 'nonFinite'
      }
      rhs(tNext, yNext, slopeNext)
      if (!slopeNext.every(Number.isFinite)) return 'nonFinite'

      yPrev.set(y)
      slopePrev.set(slope)
      y.set(yNext)
      slope.set(slopeNext)
      tPrev = t
      t = tNext
      count++
      if (last) {
        origin = t
        count = 0
      }
      stats.accepted++
      return 'ok'
    },

    interpolate(time, out) {
      if (time === t) out.set(y)
      else lastStep().evaluateInto(out, time)
    },

    captureStep: lastStep,

    rewind() {
      if (t === tPrev) throw new Error('No step to rewind')
      if (count > 0) count--
      else origin = tPrev
      t = tPrev
      y.set(yPrev)
      slope.set(slopePrev)
    },
  }
}

/** The cubic with the given values and slopes at both ends. It copies its data. */
function hermite(
  from: number,
  reached: number,
  y0: Float64Array,
  y1: Float64Array,
  slope0: Float64Array,
  slope1: Float64Array,
): RecordedStep {
  const a = y0.slice()
  const b = y1.slice()
  const da = slope0.slice()
  const db = slope1.slice()
  return {
    from,
    reached,
    byteLength: 4 * a.byteLength,
    evaluateInto(out, t) {
      const h = reached - from
      const s = (t - from) / h
      if (!(s >= 0 && s <= 1)) throw new RangeError('Outside the recorded step')
      const r = 1 - s
      const start = r * r * (1 + 2 * s)
      const end = s * s * (1 + 2 * r)
      for (let i = 0; i < a.length; i++) {
        out[i] = start * a[i]! + end * b[i]! + h * s * r * (r * da[i]! - s * db[i]!)
      }
    },
  }
}
