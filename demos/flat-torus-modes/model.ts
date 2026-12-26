// Standing waves on a flat torus in the 3-sphere, after
// World/worlds/pde/eigenfunctionsTorus.
import { chart } from 'kit/math'
import { formula, space, surfaceFromFormula } from 'kit/math/functions'
import { project, turn, type Point4 } from '../_shared/studies/three-sphere.ts'

const angles = space('two angles', 2)
const xyz = space('space', 3)
const around = [0, 2 * Math.PI] as const
const domain = chart(around, around)

/** The circles of the torus have radii r₁ and r₂ with r₁² + r₂² = 1. */
export function radii(shape: number) {
  return [Math.sin((Math.PI / 2) * shape), Math.cos((Math.PI / 2) * shape)] as const
}

/** cos(ms) cos(nt) solves -Δf = ω²f for the metric r₁² ds² + r₂² dt². */
export function frequency(m: number, n: number, shape: number) {
  const [r1, r2] = radii(shape)
  return Math.hypot(m / r1, n / r2)
}

/** Move the torus along its normal in the 3-sphere by height·cos(ms)cos(nt),
 * turn the 3-sphere, and project it to space. */
export function wave(
  m: number,
  n: number,
  shape: number,
  height: number,
  angle: number,
  reach = 12,
) {
  const [r1, r2] = radii(shape)
  return surfaceFromFormula(
    domain,
    formula(angles, xyz, (s, t) => {
      const f = s.mul(m).cos().mul(t.mul(n).cos()).mul(height)
      // The torus is (r₁e^{is}, r₂e^{it}) and its normal is (-r₂e^{is}, r₁e^{it}).
      const length = f.square().add(1).sqrt()
      const first = f.mul(-r2).add(r1).div(length)
      const second = f.mul(r1).add(r2).div(length)
      const moved: Point4 = [
        first.mul(s.cos()),
        first.mul(s.sin()),
        second.mul(t.cos()),
        second.mul(t.sin()),
      ]
      const [x, y, z, w] = turn(moved, 0.5 * angle, 0.7 * angle, -0.4 * angle)
      return project(w, [x, y, z], reach)
    }),
  )
}
