import type { Hold } from '../core/engine.ts'
import type { Model } from '../core/model.ts'
import type { Changeable } from '../core/values.ts'

/** How a value is dragged in a picture. Both functions may read any other value of the page. */
export interface Grab<Pointer, S, Grip> {
  /** Say what is under the pointer, or null for nothing. The answer is the grip that `move`
   * receives. This is also asked while the pointer hovers, so it should only look. */
  press(pointer: Pointer, present: S): Grip | null
  /** The next value. Called at the press and at each movement until the release. */
  move(pointer: Pointer, present: S, grip: Grip): S | TupleHint
}

/** Nothing has this type. It lets `return [x, y]` be read as a pair rather than a list. */
type TupleHint = readonly [never]

/** Turn a grab into the three things a view needs. A failure is reported and holds nothing. */
export function grabbing<Pointer, S, Grip>(
  model: Model,
  value: Changeable<S>,
  grab: Grab<Pointer, S, Grip>,
  report: (error: unknown) => void,
) {
  let hold: Hold<S> | undefined
  return {
    get holding() {
      return hold !== undefined
    },
    /** A figure asks this again just after the press, to keep a finger from scrolling the page. */
    press(pointer: Pointer): Grip | null {
      try {
        return grab.press(pointer, value.value) ?? null
      } catch (error) {
        report(error)
        return null
      }
    },
    move(pointer: Pointer, grip: Grip) {
      try {
        hold ??= model.take(value)
      } catch (error) {
        return report(error)
      }
      hold.move(present => grab.move(pointer, present, grip) as S)
    },
    release() {
      hold?.release()
      hold = undefined
    },
  }
}
