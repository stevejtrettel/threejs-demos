import type { Stepper, StepStats, StepStatus } from './types.ts'
import type { Outcome } from '../results.ts'
import { watch, type Crossing, type OdeEvent } from './events.ts'
import {
  trajectory,
  type RecordingStepper,
  type RecordedStep,
  type Trajectory,
} from './trajectory.ts'

export interface IntegrateOptions {
  from: number
  to: number
  /** Ordered in the direction of travel. Repeats are allowed. */
  sampleAt?: readonly number[] | Float64Array
  events?: readonly OdeEvent[]
  /** Positive magnitude, in the stepper's integration variable. */
  initialStep?: number
  /** Budget for accepted steps over the entire interval. */
  maxSteps?: number
}

export type StopReason = Exclude<StepStatus, 'ok' | 'reachedLimit'> | 'tooManySteps'

/** Complete at the requested time, or at a terminal event before it. Otherwise
 * partial, or failed if it could not take one step. */
export type Solution = Outcome<StopReason> & {
  /** The terminal event that ended the run, if one did. */
  endedBy?: Crossing
  /** Final reported time and state, including an early stop or the last good step. */
  t: number
  y: Float64Array
  /** Reached requests only. Row i starts at i * y.length in values. */
  times: Float64Array
  values: Float64Array
  events: Crossing[]
  stats: StepStats
}

/**
 * Sample a trajectory in physical time using the current step's dense output.
 * The stepper is reset and borrowed for this call. It may have stepped past
 * a terminal event. Use the owned result (t,y) to restart there.
 */
export function integrate(
  stepper: Stepper,
  initial: readonly number[] | Float64Array,
  options: IntegrateOptions,
): Solution {
  return advance(stepper, initial, options)
}

export type Recording = Solution & {
  /** Available when a nonzero interval was covered, including partial runs. */
  readonly trajectory?: Trajectory
}

/** Like integrate, with random access to the attained interval after the run. */
export function record(
  stepper: RecordingStepper,
  initial: readonly number[] | Float64Array,
  options: IntegrateOptions & {
    /** Inspect the stepper after each retained interval, clipped to a terminal event. */
    onStep?: (from: number, reached: number) => void
  },
): Recording {
  if (typeof stepper.captureStep !== 'function')
    throw new TypeError('Stepper cannot record dense output')
  const pieces: RecordedStep[] = []
  const result = advance(stepper, initial, options, reached => {
    const piece = stepper.captureStep()
    if (piece.from !== stepper.tPrev || piece.reached !== stepper.t)
      throw new Error('Recorded step disagrees with accepted times')
    pieces.push(piece)
    options.onStep?.(piece.from, reached)
  })
  if (result.t === options.from) return result
  return { ...result, trajectory: trajectory(pieces, result.t, result.y) }
}

function advance(
  stepper: Stepper,
  initial: readonly number[] | Float64Array,
  options: IntegrateOptions,
  capture?: (reached: number) => void,
): Solution {
  const { from, to, sampleAt = [], events = [], initialStep, maxSteps = 100_000 } = options
  const dir = to < from ? -1 : 1
  const n = stepper.system.dimension
  if (
    !Number.isFinite(to - from) ||
    !Number.isSafeInteger(maxSteps) ||
    maxSteps < 0 ||
    (initialStep !== undefined && !(initialStep > 0 && Number.isFinite(initialStep)))
  )
    throw new RangeError('Invalid solve interval or step settings')
  if (initial.length !== n || !initial.every(Number.isFinite))
    throw new RangeError('Expected ' + n + ' finite initial coordinates')
  const times = Float64Array.from(sampleAt)
  let previous = from
  for (const t of times) {
    if (!Number.isFinite(t) || dir * (t - previous) < 0 || dir * (to - t) < 0)
      throw new RangeError('Sample times must lie in the interval in traversal order')
    previous = t
  }
  const values = new Float64Array(times.length * n)
  const found: Crossing[] = []
  let row = 0
  const scratch = new Float64Array(n)
  function recordThrough(end: number) {
    while (row < times.length && dir * (end - times[row]!) >= 0) {
      const t = times[row]!
      stepper.interpolate(t, scratch)
      if (!scratch.every(Number.isFinite)) throw new RangeError('Nonfinite sample at t=' + t)
      values.set(scratch, row * n)
      row++
    }
  }
  function outcome(reason: StopReason | undefined): Outcome<StopReason> {
    if (!reason) return { kind: 'complete' }
    return { kind: stepper.t === from ? 'failed' : 'partial', reason }
  }
  function finish(reason?: StopReason, end?: Crossing): Solution {
    const { t, y } = end ?? stepper
    return {
      ...outcome(reason),
      ...(end && { endedBy: end }),
      t,
      y: y.slice(),
      stats: { ...stepper.stats },
      events: found,
      times: row === times.length ? times : times.slice(0, row),
      values: row === times.length ? values : values.slice(0, row * n),
    }
  }

  stepper.reset(from, Float64Array.from(initial), dir, initialStep)
  recordThrough(from)
  const scans = events.map(event => watch(event, stepper))
  const hits: Crossing[] = []
  for (let steps = 0; dir * (to - stepper.t) > 0; steps++) {
    if (steps === maxSteps) return finish('tooManySteps')
    const start = stepper.t
    const status = stepper.step(to)
    if (status === 'reachedLimit') throw new Error('Stepper stopped before its time limit')
    if (status !== 'ok') return finish(status)
    if (!(dir * (stepper.t - start) > 0 && dir * (to - stepper.t) >= 0))
      throw new Error('Stepper did not advance within the requested interval')
    for (const scan of scans) scan(hits)
    if (hits.length) {
      hits.sort((a, b) => dir * (a.t - b.t))
      const stop = hits.find(e => e.terminal)
      for (const hit of hits) {
        if (stop && dir * (hit.t - stop.t) > 0) break
        found.push(hit)
      }
      if (stop) {
        recordThrough(stop.t)
        if (stop.t !== start) capture?.(stop.t)
        return finish(undefined, stop)
      }
      hits.length = 0
    }
    recordThrough(stepper.t)
    capture?.(stepper.t)
  }
  return finish()
}
