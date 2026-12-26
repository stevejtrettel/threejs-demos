import { scalar, space, type Expr } from 'kit/math/functions'
import { metricOn, staticSpacetime } from 'kit/math/motion'

// World/worlds/blackhole/schwarzschild-geodesics, on kit/math/motion.
const mass = 0.5
export const horizon = 2 * mass
export const photonSphere = 3 * mass
export const source = [-15, 0, 0] as const
export const duration = 50

const position = space('x, y, z', 3)

function radius(x: Expr, y: Expr, z: Expr) {
  return x.square().add(y.square()).add(z.square()).sqrt()
}

/** Schwarzschild with r = |x|. The lapse is N² = 1 − 2M/r, and the spatial metric
 * dr²/N² + r² dΩ² equals the Euclidean one plus (1/N² − 1) dr², where dr = x·dx/r. */
export const blackHole = staticSpacetime(
  scalar(position, (x, y, z) =>
    radius(x, y, z)
      .reciprocal()
      .mul(-2 * mass)
      .add(1),
  ),
  metricOn(position, (x, y, z) => {
    const r = radius(x, y, z)
    const stretch = r.sub(horizon).reciprocal().mul(horizon).div(r.square())
    return [x, y, z].map((a, i) =>
      [x, y, z].map((b, j) =>
        a
          .mul(b)
          .mul(stretch)
          .add(i === j ? 1 : 0),
      ),
    )
  }),
)

/** A light ray from the source, followed in coordinate time. */
export function lightRay(direction: readonly number[]) {
  const [rate] = blackHole.light(source, direction)
  return blackHole.optical.geodesic(
    source,
    direction.map(v => v / rate!),
    duration,
    {
      tolerance: 1e-9,
      events: [
        {
          name: 'swallowed',
          g: (_t, [x, y, z]) => Math.hypot(x!, y!, z!) - 1.01 * horizon,
          terminal: true,
        },
      ],
    },
  )
}

/** Rays on a cone about the line to the hole. Its opening angle has tangent 1/aim. */
export function cone(aim: number, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const angle = (2 * Math.PI * i) / count
    return lightRay([aim, Math.cos(angle), Math.sin(angle)])
  })
}
