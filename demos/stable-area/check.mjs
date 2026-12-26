// Run with node demos/stable-area/check.mjs
import { study } from './study.ts'
import { secondDifference } from './reference.mjs'

const experiment = study()
for (const point of [
  [0, 0],
  [0.12, -0.07],
]) {
  console.log('Fixed marking, chart point', point)
  console.table(
    experiment.compare(point).map(({ ball, aa }) => {
      const { cutoff } = ball.report
      const { inner, outer, unresolved } = ball.areaEstimate
      return {
        cutoff,
        vertices: ball.polygon.length,
        inner,
        outer,
        unresolved,
        aa,
        errorAt01: Math.abs(aa - secondDifference(cutoff, point, 0.01)),
        errorAt005: Math.abs(aa - secondDifference(cutoff, point, 0.005)),
      }
    }),
  )
}
