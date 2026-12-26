import { EvaluationError, interval } from '../domain.ts'
import type { Path } from '../maps.ts'
import type { Stepper } from './types.ts'

/** One owned piece, in traversal order. Its evaluator owns any clock conversion. */
export interface RecordedStep {
  readonly from: number
  readonly reached: number
  /** Byte length of retained numeric buffers, excluding JS object overhead. */
  readonly byteLength: number
  evaluateInto(out: Float64Array, t: number): void
}

export interface RecordingStepper extends Stepper {
  /** Snapshot the last accepted step, independent of future steps and resets. */
  captureStep(): RecordedStep
}

export interface Trajectory extends RecordedStep, Path<Float64Array> {
  readonly dimension: number
  readonly steps: number
}

/** Take ownership of pieces in traversal order. The last polynomial may
 * extend beyond an event. Keep its original normalization private. */
export function trajectory(pieces: RecordedStep[], reached: number, end: Float64Array): Trajectory {
  const from = pieces[0]!.from
  const forward = from < reached
  const domain = forward ? interval(from, reached) : interval(reached, from)
  const endpoint = end.slice()
  const dimension = end.length
  const byteLength = pieces.reduce((sum, piece) => sum + piece.byteLength, endpoint.byteLength)

  function evaluateInto(out: Float64Array, t: number) {
    if (out.length !== dimension) throw new RangeError('Wrong trajectory output dimension')
    if (!domain.contains(t)) throw new EvaluationError('outside', 'trajectory', t)
    if (t === reached) {
      out.set(endpoint)
      return
    }
    // At a join, take the accepted endpoint of the incoming step.
    let lo = 0,
      hi = pieces.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      const stop = pieces[mid]!.reached
      if (forward ? stop < t : stop > t) lo = mid + 1
      else hi = mid
    }
    pieces[lo]!.evaluateInto(out, t)
    if (!out.every(Number.isFinite)) throw new EvaluationError('nonfinite', 'trajectory', t)
  }

  return Object.freeze({
    domain,
    from,
    reached,
    dimension,
    byteLength,
    steps: pieces.length,
    evaluateInto,
    evaluate(t: number) {
      const out = new Float64Array(dimension)
      evaluateInto(out, t)
      return out
    },
  })
}
