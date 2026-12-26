// A solid of revolution cut into disks, after World/worlds/calculus/diskRiemannSumPlotter.
import { partition, riemannSum, samplePoint, type Pair, type SampleRule } from 'kit/math'
import type { Disk } from 'kit/three'

export interface Profile {
  /** Turned about the x axis. Where it is negative the radius is its absolute value. */
  f: (x: number) => number
  range: Pair
  volume: number
}

export const profiles = {
  /** World's profile. The antiderivative of 4/(1 + x²)² is 2x/(1 + x²) + 2 atan x. */
  Bell: {
    f: x => 2 / (1 + x * x),
    range: [-10, 10],
    volume: 4 * Math.PI * (10 / 101 + Math.atan(10)),
  },
  Ball: { f: x => Math.sqrt(Math.max(0, 9 - x * x)), range: [-3, 3], volume: 36 * Math.PI },
  Cone: { f: x => x / 2, range: [0, 5], volume: (Math.PI * 5 ** 3) / 12 },
  Beads: {
    f: x => 1.5 * Math.sin(x),
    range: [-2 * Math.PI, 2 * Math.PI],
    volume: 4.5 * Math.PI ** 2,
  },
} satisfies Record<string, Profile>

/** Cut the solid into n slices and replace each by a disk. */
export function slices({ f, range }: Profile, n: number, rule: SampleRule) {
  const parts = partition(range, n)
  /** The area of the cross section at x. */
  const area = (x: number) => Math.PI * f(x) ** 2
  const heights = parts.map(part => f(samplePoint(part, rule)))
  return {
    parts,
    area,
    heights,
    areas: heights.map(r => Math.PI * r * r),
    disks: parts.map(([left, right], k): Disk => [
      [left, 0, 0],
      [right, 0, 0],
      Math.abs(heights[k]!),
    ]),
    /** The volume of the disks, which is also the area under the bars. */
    volume: riemannSum(area, parts, rule),
  }
}
