// Run with node --import ./scripts/reg-alias.mjs scripts/validate-hopf-kit.ts
import assert from 'node:assert/strict'
import { hopfCircle, Vec3 } from 'kit/math'
import { basePoint, HopfChart } from '../src/math/hopf/HopfChart.ts'

const chart = new HopfChart({ cutoffRadius: Infinity })
let worst = 0, samples = 0
for (const theta of [-2.9,-1.5,0,.47,2.16]) {
  for (const phi of [0,.3,1.1,Math.PI/2,1.93,2.8,3.05]) {
    const p = basePoint(theta,phi)
    const c = hopfCircle(new Vec3(p.x,p.y,p.z))
    for (let i=0; i<97; ++i) {
      const t = 2*Math.PI*i/97
      // q = t + theta. Change from the S³ phase to the oriented central
      // angle of the Euclidean circle. Compare the points at equal phase.
      // At the south pole z1 vanishes and longitude has no meaning. The
      // kit fixes the circle's starting direction using longitude zero.
      const q = phi === 0 ? t : theta+t
      const u = Math.atan2(-Math.cos(phi/2)*Math.cos(q), Math.sin(q)+Math.sin(phi/2))
      const a = c.evaluate(u < 0 ? u+2*Math.PI : u)
      const b = chart.fiberPoint(theta,phi,t)
      worst = Math.max(worst, Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z))
      samples++
    }
  }
}
assert.ok(worst < 1e-9, String(worst))
console.log(samples, 'points agree with the identity HopfChart. Maximum absolute error', worst)
