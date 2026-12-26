import { chart, chartCurve, lift, surface } from 'kit/math'
import { extent, limit, point } from '../associate-family/model.ts'

const { PI } = Math
export const domain = chart([-PI, PI], [-extent, extent])
export const waist = chartCurve(domain.u, domain, u => [u, 0])
export const family = (theta: number) => surface(domain, (u, v) => point(u, v, theta))
export const thread = (theta: number) => lift(family(theta), waist)

// Travel from either endpoint in six seconds. The inverse lets a scrub or
// reversal rejoin the animation at exactly the requested angle.
export const angleAt = (phase: number) => (limit * (1 - Math.cos(PI * phase))) / 2
export const phaseAt = (angle: number) => Math.acos(1 - (2 * angle) / limit) / PI
