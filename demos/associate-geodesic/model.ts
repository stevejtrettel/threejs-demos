import { lift, surface, type Triple } from 'kit/math'
import { chartOn, space, tangent } from 'kit/math/functions'
import { dop853, geodesicProblem, requireComplete, solve, type Connection } from 'kit/math/problems'
import { extent, limit, normal, point } from '../associate-family/model.ts'

export const D = chartOn(space('cut (u,v)', 2), [-Math.PI, Math.PI], [-extent, extent])
export const start = D.point([-1.5, 0])
export type Inputs = Readonly<{ angle: number; dv: number; stretch: number }>
export const initial: Inputs = Object.freeze({ angle: Math.PI / 6, dv: 0.26, stretch: 1 })

// Stretch z after bending. dz before the stretch is sin(θ) du + cos(θ) dv.
// The unstretched metric has no angle dependency, even at the cut.
export function geometry(angle: number, stretch: number) {
  const s = Math.sin(angle),
    b = Math.cos(angle),
    delta = stretch ** 2 - 1
  function first(v: number): Triple {
    const c = Math.cosh(v) ** 2
    return [c + delta * s * s, delta * s * b, c + delta * b * b]
  }
  const connection: Connection = {
    chart: D,
    christoffel(_, v) {
      const [E, F, G] = first(v)
      // Raise (0,-h), (h,0), (0,h), where h = (cosh² v)'/2.
      const k = (Math.cosh(v) * Math.sinh(v)) / (E * G - F * F)
      return [
        [k * F, -k * E],
        [k * G, -k * F],
        [-k * F, k * E],
      ]
    },
  }
  return { first, connection }
}

export function immersion(angle: number, stretch: number) {
  return surface(D, (u, v) => {
    const [x, y, z] = point(u, v, angle)
    return [x, y, stretch * z]
  })
}

export function unitNormal(u: number, v: number, stretch: number): Triple {
  const [x, y, z] = normal(u, v)
  const length = Math.hypot(x, y, z / stretch)
  return [x / length, y / length, z / stretch / length]
}

export const method = dop853({ rtol: 1e-12, atol: 1e-13, hmax: 0.1 })

// Each call publishes a complete answer. Retaining an answer also retains
// its immersion and its own recording, even after another launch.
export function study(inputs: Inputs = initial, integrator = method) {
  let solves = 0
  function launch({ angle, dv, stretch }: Inputs) {
    const metric = geometry(angle, stretch)
    const initial = tangent(start, [3, dv])
    const problem = geodesicProblem(metric.connection, { initial, time: [0, 1] })
    solves++
    const run = solve(problem, integrator)
    return { metric, ...requireComplete(run), report: run.report }
  }
  type Shot = ReturnType<typeof launch>
  type Previous = { inputs: Inputs; shot: Shot; X: ReturnType<typeof immersion> }
  function compute(inputs: Inputs, previous?: Previous) {
    const { angle, dv, stretch } = inputs
    if (
      ![angle, dv, stretch].every(Number.isFinite) ||
      !(angle >= 0 && angle <= limit && Math.abs(dv) <= 0.32 && stretch >= 1 && stretch <= 1.4)
    )
      throw new RangeError('Outside the study range')
    const sameBend = previous && previous.inputs.angle === angle
    const sameHeight = previous && previous.inputs.stretch === stretch
    const sameMetric = sameHeight && (stretch === 1 || sameBend)
    const shot =
      previous && sameMetric && previous.inputs.dv === dv ? previous.shot : launch(inputs)
    const X = previous && sameHeight && sameBend ? previous.X : immersion(angle, stretch)
    const lifted = lift(X, shot.curve)
    function probe(t: number) {
      const {
        point: [u, v],
        velocity,
      } = shot.curve.at(t)
      return { u, v, velocity, position: X.evaluate(u, v), normal: unitNormal(u, v, stretch) }
    }
    return Object.freeze({ inputs: Object.freeze(inputs), shot, X, lifted, probe })
  }
  let current = compute({ ...inputs })
  function update(edit: Partial<Inputs>) {
    const next = { ...current.inputs, ...edit }
    const { angle, dv, stretch } = current.inputs
    if (next.angle !== angle || next.dv !== dv || next.stretch !== stretch)
      current = compute(next, current)
    return current
  }
  return {
    update,
    get current() {
      return current
    },
    get solves() {
      return solves
    },
  }
}
export type Answer = ReturnType<typeof study>['current']
