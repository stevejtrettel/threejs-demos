import { Dop853, type OdeSystem, type Stepper } from 'kit/math'
import { formula, scalar, space } from 'kit/math/functions'
import { gauss4, mechanicalSystem, midpoint, pullback } from 'kit/math/motion'

// Two unit rods with unit masses, in unit gravity. Angles are measured from
// straight down, as in demos/double-pendulum.
const angles = space('angles', 2)

const bobs = formula(angles, space('bob positions', 4), (a, b) => {
  const x = a.sin()
  const y = a.cos().mul(-1)
  return [x, y, x.add(b.sin()), y.sub(b.cos())]
})

const height = scalar(angles, (a, b) => a.cos().mul(-2).sub(b.cos()))

const inertia = pullback(bobs)
export const pendulum = mechanicalSystem(inertia, height)

export const methods: { name: string; start: (system: OdeSystem) => Stepper }[] = [
  { name: 'Gauss 4', start: system => gauss4(system, { step: 0.05 }) },
  { name: 'Midpoint', start: system => midpoint(system, { step: 0.05 }) },
  { name: 'Adaptive', start: system => new Dop853(system, { rtol: 1e-6, atol: 1e-6 }) },
]

/** Both angles and both angular velocities. */
export type Pose = readonly [number, number, number, number]

/** Pendulums released from rest, spread over a disk around the given angles. */
export function release(
  method: number,
  count: number,
  center: readonly [number, number],
  spread: number,
) {
  const members = Array.from({ length: count }, (_, i) => {
    const turn = i * Math.PI * (3 - Math.sqrt(5))
    const distance = spread * Math.sqrt(i / count)
    const start = Float64Array.of(
      center[0] + distance * Math.cos(turn),
      center[1] + distance * Math.sin(turn),
      0,
      0,
    )
    const stepper = methods[method]!.start(pendulum)
    stepper.reset(0, start)
    return { stepper, energy: pendulum.energy(start) }
  })
  const state = new Float64Array(4)

  /** Every method keeps its own steps. Read each pendulum at the same time t. */
  function at(t: number): Pose[] {
    return members.map(({ stepper }) => {
      while (stepper.t < t) {
        const status = stepper.step()
        if (status !== 'ok') throw new Error('Pendulum stopped: ' + status)
      }
      stepper.interpolate(t, state)
      const velocity = inertia.at(state.subarray(0, 2)).raise(state.subarray(2))
      return [state[0]!, state[1]!, velocity[0]!, velocity[1]!]
    })
  }

  /** The largest change of energy so far, over the ensemble. */
  function energyError() {
    return Math.max(
      ...members.map(({ stepper, energy }) => Math.abs(pendulum.energy(stepper.y) - energy)),
    )
  }
  return { at, energyError }
}
