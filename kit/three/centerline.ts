import * as T from 'three-study/webgpu'

/**
 * Samples 0, …, segments of a space curve, with a frame at each: what a tube
 * needs to know about its curve. A tube that moves fills in the same vectors for
 * every picture, so that animation makes no garbage. No other tube shares them.
 */
export function centerline(segments: number) {
  const vectors = () => Array.from({ length: segments + 1 }, () => new T.Vector3())
  return {
    segments,
    centers: vectors(),
    tangents: vectors(),
    /** Unit vectors perpendicular to the tangents. */
    axes: vectors(),
    widths: new Float64Array(segments + 1),
    /** 1 where the curve has a value, and 0 in a gap. */
    present: new Uint8Array(segments + 1),
    /** Whether the last sample is the first one again. */
    loop: false,
  }
}

export type Centerline = ReturnType<typeof centerline>

/** The sample before number i, or i itself where a stroke starts. */
export function before({ segments, present, loop }: Centerline, i: number) {
  if (i === 0) return loop ? segments - 1 : 0
  return present[i - 1] ? i - 1 : i
}

/** The sample after number i, or i itself where a stroke ends. */
export function after({ segments, present, loop }: Centerline, i: number) {
  if (i === segments) return loop ? 1 : segments
  return present[i + 1] ? i + 1 : i
}

/** Remove the rounding error between the two ends of a loop. */
export function closeUp({ segments, centers, widths }: Centerline) {
  const first = centers[0]!
  const last = centers[segments]!
  if (first.distanceTo(last) > 1e-8 * Math.max(1, first.length(), last.length()))
    throw new RangeError('Closed tube needs coincident endpoints')
  if (Math.abs(widths[0]! - widths[segments]!) > 1e-8 * widths[0]!)
    throw new RangeError('Closed tube needs matching endpoint radii')
  last.copy(first)
  widths[segments] = widths[0]!
}

const turn = new T.Quaternion()
const cross = new T.Vector3()

/** Find the tangents, and carry an axis along by the smallest rotation that takes
 * each tangent to the next. This is discrete parallel transport. The principal
 * normal would not do: it is undefined on a straight line. */
export function transportFrame(line: Centerline) {
  const { segments, centers, tangents, axes, present } = line
  for (let i = 0; i <= segments; i++) {
    if (!present[i]) continue
    const tangent = tangents[i]!
    const axis = axes[i]!
    const previous = before(line, i)
    const next = after(line, i)
    if (previous === next) {
      // A sample between two gaps has no direction, and joins nothing.
      tangent.set(0, 0, 1)
      axis.set(1, 0, 0)
      continue
    }
    const starts = i === 0 || !present[i - 1]
    tangent.subVectors(centers[next]!, centers[previous]!)
    if (!tangent.lengthSq() || (!starts && centers[i]!.equals(centers[i - 1]!)))
      throw new RangeError('Tube needs a regular path with distinct consecutive samples')
    tangent.normalize()
    if (starts) {
      if (Math.abs(tangent.z) < 0.9) cross.set(0, 0, 1)
      else cross.set(0, 1, 0)
      axis.crossVectors(tangent, cross).normalize()
    } else {
      turn.setFromUnitVectors(tangents[i - 1]!, tangent)
      axis.copy(axes[i - 1]!).applyQuaternion(turn)
    }
  }
  if (line.loop) spreadHolonomy(line)
}

/** Around a loop the axis comes back turned by some angle. Turn every axis by its
 * share of the angle, so that the ends meet. */
function spreadHolonomy({ segments, tangents, axes }: Centerline) {
  const first = axes[0]!
  const last = axes[segments]!
  const angle = Math.atan2(cross.crossVectors(last, first).dot(tangents[0]!), last.dot(first))
  axes.forEach((axis, i) => axis.applyAxisAngle(tangents[i]!, (angle * i) / segments))
}
