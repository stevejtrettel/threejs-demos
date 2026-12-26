// Run with node demos/saddle-geodesic/check.mjs. No browser or renderer.
import { curved, flat, study } from './model.ts'

const rows = []
for (const geometry of ['induced', 'flat'])
  for (const b of [1, 2]) {
    const m = study(b, geometry)
    const g = geometry === 'flat' ? flat : curved
    const ray = g.geodesic([0, 0], Math.atan2(b, 1), m.speed, { tolerance: 1e-12, maxStep: 0.08 })
    let positionError = 0,
      speedError = 0,
      clockError = 0
    for (let i = 0; i <= 100; i++) {
      const t = i / 100
      const {
        point: [u, v],
        velocity: [a, c],
      } = m.curve.at(t)
      const [x, y] = ray.curve.at(t * m.speed).point
      const speed = Math.hypot(a, c, geometry === 'flat' ? 0 : v * a + u * c)
      positionError = Math.max(positionError, Math.hypot(x - u, y - v))
      speedError = Math.max(speedError, Math.abs(speed - m.speed))
      if (geometry === 'induced' && b === 1) {
        const s = (u * Math.sqrt(2 + 4 * u * u) + Math.asinh(Math.SQRT2 * u)) / 2
        clockError = Math.max(clockError, Math.abs(s - Math.SQRT2 * t))
      }
    }
    rows.push({
      geometry,
      b,
      steps: m.report.stats.accepted,
      bytes: m.trajectory.byteLength,
      positionError,
      speedError,
      diagonalClockError: b === 1 && geometry === 'induced' ? clockError : undefined,
      gapAtEqualTime: m.compare(1, 'time').chartGap,
      gapAtEqualLength: m.compare(1, 'distance').chartGap,
    })
  }
console.table(rows)
const offAxis = study(2, 'induced')
console.table(
  [0.1, 0.05, 0.025, 0.01, 0.005, 0.001].map(t => {
    const { deviation } = offAxis.compare(t, 'time')
    return { t, deviation, cubicCoefficient: deviation / t ** 3 }
  }),
)
