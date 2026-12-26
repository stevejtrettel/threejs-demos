/** The Seifert fibration of S³ whose ordinary fibers are trefoils, seen by stereographic projection.
 * A point (z₁, z₂) of S³ ⊂ C² is the quaternion [w, x, y, z] with z₁ = y - ix and z₂ = w + iz, so the
 * core circle z₁ = 0 is drawn as the vertical axis and z₂ = 0 as the unit circle around it. The
 * trefoil then goes twice around the axis and has its three lobes. Seen from the front, along y,
 * strands leave for infinity across the picture and not into the eye. */
import { curve, type Curve } from 'kit/math'
import { stereographic, SU2 } from 'kit/math/lie'

export type Loop = Curve<SU2>

const wholeTurn = [0, 2 * Math.PI] as const

/** The fiber t ↦ (cos α e^{2it}, sin α e^{i(3t + phase)}). Phases π apart give the same fiber. */
export function fiber(alpha: number, phase = 0): Loop {
  const [c, s] = [Math.cos(alpha), Math.sin(alpha)]
  return curve(wholeTurn, (t): SU2 => {
    const [first, second] = [2 * t, 3 * t + phase]
    return [s * Math.cos(second), -c * Math.sin(first), c * Math.cos(first), s * Math.sin(second)]
  })
}

/** The two exceptional fibers, z₁ = 0 and z₂ = 0. */
export const cores: readonly [Loop, Loop] = [
  curve(wholeTurn, (t): SU2 => [Math.cos(t), 0, 0, Math.sin(t)]),
  curve(wholeTurn, (t): SU2 => [0, -Math.sin(t), Math.cos(t), 0]),
]

/** Turn the sphere by an angle in the plane of w and y, leaving x and z alone. Infinity is the point -1,
 * and the fiber (α, 0) passes through it at the angles π/2 - α and π/2 + α. */
export function turned(loop: Loop, angle: number): Loop {
  const half = SU2.exp([0, angle, 0])
  return curve(loop.domain, t => SU2.mul(SU2.mul(half, loop.evaluate(t)), half))
}

/** The parts of a loop that are drawn within `reach` of the origin, as curves in space.
 * A loop that stays inside is one closed curve. */
export function project(loop: Loop, reach: number) {
  // |x|² = (1 - w)/(1 + w), so the ball of this radius is a cap of the sphere.
  const lowest = (1 - reach ** 2) / (1 + reach ** 2)
  const above = (t: number) => loop.evaluate(t)[0] - lowest
  const crossings = zeros(above, loop.domain.a, loop.domain.b)
  if (!crossings.length) {
    const visible = above(0) > 0
    return visible ? [{ closed: true, path: evenly(loop, loop.domain.a, loop.domain.b) }] : []
  }
  return crossings.flatMap((from, i) => {
    const next = crossings[i + 1]
    const to = next ?? crossings[0]! + 2 * Math.PI
    return above(wrap((from + to) / 2)) > 0 ? [{ closed: false, path: evenly(loop, from, to) }] : []
  })
}

const wrap = (t: number) => t % (2 * Math.PI)

/** Where f changes sign, for a trigonometric polynomial of low degree. */
function zeros(f: (t: number) => number, a: number, b: number) {
  const steps = 720
  const found: number[] = []
  for (let i = 0; i < steps; i++) {
    let left = a + ((b - a) * i) / steps
    let right = a + ((b - a) * (i + 1)) / steps
    const positive = f(left) > 0
    if (f(right) > 0 === positive) continue
    for (let k = 0; k < 40; k++) {
      const middle = (left + right) / 2
      if (f(middle) > 0 === positive) left = middle
      else right = middle
    }
    found.push((left + right) / 2)
  }
  return found
}

/** The projected arc from `a` to `b`, followed at constant speed in space. An orbit has constant
 * speed on the sphere and the projection magnifies by 1/(1 + w), so that is the speed to undo. */
function evenly(loop: Loop, a: number, b: number) {
  const steps = 4000
  const time = (i: number) => a + ((b - a) * i) / steps
  const lengths = [0]
  for (let i = 0; i < steps; i++) {
    const [w] = loop.evaluate(wrap(time(i + 0.5)))
    lengths.push(lengths[i]! + 1 / (1 + w))
  }
  const total = lengths[steps]!
  return curve([0, 1], fraction => {
    const length = fraction * total
    const i = Math.min(lastBelow(lengths, length), steps - 1)
    const part = (length - lengths[i]!) / (lengths[i + 1]! - lengths[i]!)
    return stereographic(loop.evaluate(wrap(time(i + part))))
  })
}

/** The index of the last entry of an increasing list that is at most `value`. */
function lastBelow(list: readonly number[], value: number) {
  let [low, high] = [0, list.length]
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (list[middle]! <= value) low = middle
    else high = middle
  }
  return low
}
