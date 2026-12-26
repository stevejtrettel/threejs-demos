import { matrix } from '../linear/matrix.ts'
import { largest, type Vector } from './equations.ts'
import type { Skeleton } from './graph.ts'

/** Velocities that move the whole mechanism as one rigid body and leave its pins
 * in place. They stretch no bar. */
export function rigidMotions({ dimension, joints, pinned }: Skeleton, pose: Vector): Vector[] {
  // Measure from a pin, or else any joint, in units of the size of the pose. Then
  // turning and sliding are of like size, and the tolerance below is fair to both.
  const center = dimension * Math.max(0, pinned.indexOf(true))
  const centered = pose.map((x, i) => x - pose[center + (i % dimension)]!)
  const size = largest(centered)
  const places = centered.map(x => x / size)
  function field(velocity: (x: Vector) => readonly number[]) {
    const v = new Float64Array(pose.length)
    for (let i = 0; i < joints; i++) {
      v.set(velocity(places.subarray(dimension * i, dimension * (i + 1))), dimension * i)
    }
    return v
  }
  const axes = Array.from({ length: dimension }, (_, k) => k)
  const translations = axes.map(k => field(() => axes.map(j => Number(j === k))))
  // One rotation for each pair of axes i < j, taking eᵢ toward eⱼ.
  const rotations = axes.flatMap(i =>
    axes.slice(i + 1).map(j => field(x => axes.map(k => (k === i ? -x[j]! : k === j ? x[i]! : 0)))),
  )
  const all = [...translations, ...rotations]

  const fixed = Array.from(pose.keys()).filter(i => pinned[Math.floor(i / dimension)])
  if (fixed.length === 0) return all
  const atPins = matrix(fixed.map(i => all.map(v => v[i]!)))
  return atPins
    .kernel({ rtol: 1e-9 })
    .map(c => pose.map((_, i) => all.reduce((sum, v, k) => sum + c.get(k) * v[i]!, 0)))
}
