import { chartCurve, lift, surface } from 'kit/math'

export const radius = 1.42
const R = radius
export const saddle = surface([-R, R], [-R, R], (x, y) => [x, y, x * y])

// A square-to-disk parameterization samples the round patch without a pole.
// The grid ink and the line are defined in the original x,y coordinates.
export const disk = surface([-1, 1], [-1, 1], (u, v) =>
  saddle.evaluate(R * u * Math.sqrt(1 - (v * v) / 2), R * v * Math.sqrt(1 - (u * u) / 2)),
)

export const rim = lift(
  saddle,
  chartCurve([0, 2 * Math.PI], saddle.domain, t => [R * Math.cos(t), R * Math.sin(t)]),
)

export function section(angle: number) {
  const a = Math.cos(angle),
    b = Math.sin(angle)
  return lift(
    saddle,
    chartCurve([-R, R], saddle.domain, t => [t * a, t * b]),
  )
}
