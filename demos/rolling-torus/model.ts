// A torus of any flat shape in the 3-sphere, unrolling into its flat sheet.
import { add, cross, dot, norm, normalize, scale, sub, type Pair, type Triple } from 'kit/math'
import { flatTorus, SO3, type FlatTorus } from 'kit/math/lie'

const { PI, cos, sqrt } = Math

/**
 * The sheet at each stage. At 1 it is the torus. At t it is the same sheet on the torus of a
 * 3-sphere 1/t times as large, seen from the same place, so at 0 it is flat. It never stretches in
 * the sphere. The picture in space changes sizes but not angles.
 */
export function unrolling(tau: Pair, waves: number) {
  const torus = flatTorus(tau, { waves })
  const { seen, sides } = torus
  // Between a crest and a trough, where the torus bends least.
  const start = top(torus, sides[1][1] / (4 * waves))
  const middle = seen(...start)
  const normal = normalize(cross(middle.along, middle.across))
  const [a, b] = sides
  const toPlane = (s: number, t: number): Pair => [s * a[0] + t * b[0], s * a[1] + t * b[1]]

  // Lay the flat sheet level, with its first side to the right.
  const level = turnTo(normal, [0, 0, normal[2] < 0 ? -1 : 1])
  const [sx, sy] = toPlane(1, 0)
  const side = SO3.act(level, add(scale(sx, middle.along), scale(sy, middle.across)))
  const straight = SO3.exp([0, 0, -Math.atan2(side[1], side[0])])
  const tilt = SO3.log(level)

  return function stage(t: number) {
    const turn = SO3.mul(straight, SO3.exp(scale(1 - t, tilt)))
    /** The place of (s, u), where the sheet is the square from −½ to ½. */
    function raw(s: number, u: number): Triple {
      const [x, y] = toPlane(s, u)
      if (t < 1e-4) return SO3.act(turn, add(scale(x, middle.along), scale(y, middle.across)))
      const { point } = seen(start[0] + t * x, start[1] + t * y)
      return SO3.act(turn, scale(1 / t, sub(point, middle.point)))
    }
    function partials(s: number, u: number) {
      const [x, y] = toPlane(s, u)
      const { along, across } = seen(start[0] + t * x, start[1] + t * y)
      const turned = ([x, y]: Pair) =>
        SO3.act(turn, scale(size, add(scale(x, along), scale(y, across))))
      return { u: turned(a), v: turned(b) }
    }
    // Keep it in the middle of the picture and of one size.
    const { center, radius } = ballAround(raw)
    const size = 1 / radius
    const point = (s: number, u: number) => scale(size, sub(raw(s, u), center))
    return { point, partials }
  }
}
export type Stage = ReturnType<ReturnType<typeof unrolling>>

/** The highest place on one fiber, where the torus is nearly level. */
function top({ seen }: FlatTorus, y: number): Pair {
  let best = 0
  for (let i = 0; i < 720; i++) {
    const x = (2 * PI * i) / 720
    if (seen(x, y).point[2] > seen(best, y).point[2]) best = x
  }
  return [best, y]
}

function turnTo(from: Triple, to: Triple): SO3 {
  const axis = cross(from, to)
  const sine = norm(axis)
  return sine < 1e-12 ? SO3.identity : SO3.exp(normalize(axis), Math.atan2(sine, dot(from, to)))
}

function ballAround(point: (s: number, u: number) => Triple) {
  const N = 18
  const places = Array.from({ length: (N + 1) ** 2 }, (_, k) =>
    point((k % (N + 1)) / N - 0.5, Math.floor(k / (N + 1)) / N - 0.5),
  )
  const bound = (i: 0 | 1 | 2, pick: (...x: number[]) => number) => pick(...places.map(p => p[i]))
  const center = ([0, 1, 2] as const).map(
    i => (bound(i, Math.min) + bound(i, Math.max)) / 2,
  ) as unknown as Triple
  return { center, radius: Math.max(...places.map(p => norm(sub(p, center)))) }
}

export const shapes = { Square: [0, 1], Hexagonal: [0.5, sqrt(3) / 2] } as const satisfies Record<
  string,
  Pair
>
export const HIGHEST = 2.2

/** The nearest shape on the chart. */
export function allowed([x, y]: Pair): Pair {
  const a = Math.max(0, Math.min(0.5, x))
  return [a, Math.max(sqrt(1 - a * a), Math.min(HIGHEST, y))]
}

// It lies flat for a moment, rolls up, rests as a torus and unrolls.
const [FLAT, ROLL, REST] = [1.5, 5, 3]
export const PERIOD = FLAT + 2 * ROLL + REST

export function rolledAt(time: number) {
  const t = time % PERIOD
  const ease = (x: number) => (1 - cos(PI * Math.max(0, Math.min(1, x)))) / 2
  return t < FLAT + ROLL + REST
    ? ease((t - FLAT) / ROLL)
    : 1 - ease((t - FLAT - ROLL - REST) / ROLL)
}
/** A time at which it is rolled up this far, on the way up. */
export const timeOf = (rolled: number) => FLAT + (ROLL * Math.acos(1 - 2 * rolled)) / PI
