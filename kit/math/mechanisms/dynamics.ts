import type { OdeEvent } from '../integrate/events.ts'
import { record, type Recording, type StopReason } from '../integrate/integrate.ts'
import type { OdeSystem } from '../integrate/types.ts'
import { fixedStepper } from '../motion/fixed-step.ts'
import { complete, type Outcome } from '../results.ts'
import { dot, type Vector } from './equations.ts'
import type { Mechanism } from './mechanism.ts'
import { Locked, SingularPose, type RegularPose } from './pose.ts'

export interface DynamicsOptions {
  step: number
  /** Acceleration of a free joint, such as [0, -1]. Default none. */
  gravity?: readonly number[]
  /** A drag force of −damping times the momentum. Default 0. */
  damping?: number
  /** Order of accuracy. The fourth-order method takes five steps in place of one. Default 2. */
  order?: 2 | 4
}

export interface RunOptions {
  /** Events see the state: a pose, then its velocity. */
  events?: readonly OdeEvent[]
  /** The most steps, and also the most halvings. Default 100,000. */
  maxSteps?: number
}

/** A run can also stop where the bars become dependent, `singular`, or where one
 * would have to stretch, `locked`. Then t and y are the last good time and state. */
export type Motion = Omit<Recording, 'kind' | 'reason'> &
  Outcome<StopReason | 'singular' | 'locked'> & {
    /** How often a step was cut in half, to be sure of the way or near a singular
     * pose. At 0 every step had the size asked for. */
    halvings: number
    /** Pose and velocity at a time up to t. Between steps this is a cubic, which
     * misses the bar lengths by about step⁴. Drawing does not mind, but at() and
     * drag() can refuse such a pose. Pass it through assemble() first. */
    at(time: number): { pose: Vector; velocity: Vector; state: Vector }
  }

export interface Dynamics {
  /** The state at a pose, with the part of the velocity that the bars allow. Give
   * a speed to rescale that part to it, in the kinetic metric. */
  launch(pose: Vector, velocity?: ArrayLike<number>, speed?: number): Vector
  /** Follow the motion for a time, which may be negative. */
  run(state: Vector, time: number, options?: RunOptions): Motion
  /** Kinetic plus potential energy. */
  energy(state: Vector): number
}

// Suzuki's composition of five steps of a symmetric second-order method. The
// middle one goes backward. Hairer, Lubich and Wanner, Geometric Numerical
// Integration, II.4.
const outer = 1 / (4 - 4 ** (1 / 3))
const fractions = { 2: [1], 4: [outer, outer, 1 - 4 * outer, outer, outer] }

/** Motion under gravity with ideal bars. The state lists a pose, then its velocity.
 *
 * The method is RATTLE: push the velocity for half a step, move along it to a
 * pose, push again, and keep the part the bars allow. It is symplectic, so
 * without damping its energy error stays bounded while no step is halved.
 * Andersen, J. Comput. Phys. 52 (1983), and Hairer, Lubich and Wanner, VII.1.4. */
export function dynamics(arm: Mechanism, options: DynamicsOptions): Dynamics {
  const { step, gravity = Array<number>(arm.dimension).fill(0), damping = 0, order = 2 } = options
  if (gravity.length !== arm.dimension || !gravity.every(Number.isFinite)) {
    throw new RangeError(`Gravity needs ${arm.dimension} components`)
  }
  if (!(step > 0 && Number.isFinite(step))) throw new RangeError('Expected a positive finite step')
  if (!(damping >= 0 && Number.isFinite(damping)))
    throw new RangeError('Expected damping of zero or more')
  const { equations, metric } = arm
  const n = equations.size
  const weight = Float64Array.from(metric.weights.flatMap(mass => gravity.map(g => mass * g)))
  const fall = metric.raise(weight)

  // Each step begins at the pose where the last one ended. Factor it once.
  let latest: RegularPose | undefined
  function at(pose: Vector) {
    if (!latest || pose.some((x, i) => x !== latest!.pose[i])) latest = arm.at(pose.slice(), latest)
    return latest
  }

  /** The method for one step, or undefined if the way there is not certain. */
  function rattle(here: RegularPose, v: Vector, h: number) {
    const slow = Math.exp((-damping * h) / 2)
    const moved = here.move(v.map((x, i) => h * (slow * x + (h / 2) * fall[i]!)))
    if (!moved) return undefined
    const there = arm.at(moved.pose, here)
    const velocity = there.project(
      moved.displacement.map((x, i) => slow * (x / h + (h / 2) * fall[i]!)),
    )
    // The step back must pass the same test. If only the start decided when to
    // halve a step, the choice would depend on the direction of time, and
    // energy would leak in.
    const back = there.project(velocity.map((x, i) => h * ((h / 2) * fall[i]! - x)))
    return there.canMove(back) ? { there, velocity } : undefined
  }

  const system: OdeSystem = {
    dimension: 2 * n,
    // The slope of the state, used to interpolate between steps. With s the
    // forces in the bars, v′ = f − W⁻¹Jᵀs, where J v′ = −D²c(v, v).
    rhs(_t, state, out) {
      const here = at(state.subarray(0, n))
      const v = state.slice(n)
      const u = equations.directions(here.pose)
      const bending = metric.raise(equations.forces(u, here.balance(equations.second(v, v))))
      const free = here.project(fall)
      out.set(v)
      for (let i = 0; i < n; i++) out[n + i] = free[i]! - bending[i]! - damping * v[i]!
    },
  }

  /** A stepper for one run, and what it has to report. */
  function stepperForRun(maxHalvings: number) {
    const report: { halvings: number; stopped?: 'singular' | 'locked' | 'tooManySteps' } = {
      halvings: 0,
    }

    /** One step, halved as often as it takes to be sure of the way. Undefined
     * when that takes too many halvings. */
    function advance(
      here: RegularPose,
      v: Vector,
      h: number,
      depth = 0,
    ): { there: RegularPose; velocity: Vector } | undefined {
      const whole = rattle(here, v, h)
      if (whole) return whole
      if (depth === 40) throw new SingularPose(here.margin)
      if (report.halvings === maxHalvings) return undefined
      report.halvings++
      const half = advance(here, v, h / 2, depth + 1)
      return half && advance(half.there, half.velocity, h / 2, depth + 1)
    }

    const stepper = fixedStepper(system, { step }, () => (_t, state, _slope, h, out) => {
      try {
        let here = at(state.subarray(0, n))
        let velocity: Vector = state.slice(n)
        for (const fraction of fractions[order]) {
          const next = advance(here, velocity, fraction * h)
          if (!next) {
            report.stopped = 'tooManySteps'
            return false
          }
          here = next.there
          velocity = next.velocity
        }
        latest = here
        out.set(here.pose)
        out.set(velocity, n)
        return true
      } catch (error) {
        if (error instanceof SingularPose) report.stopped = 'singular'
        else if (error instanceof Locked) report.stopped = 'locked'
        else throw error
        return false
      }
    })
    return { stepper, report }
  }

  /** A state read between steps, where the cubic misses the bars, put back on them. */
  function settle(state: Vector) {
    const pose = arm.assemble(arm.joints(state.subarray(0, n)))
    return launch(pose, state.subarray(n))
  }

  function launch(pose: Vector, velocity: ArrayLike<number> = new Float64Array(n), speed?: number) {
    const allowed = arm.at(pose).project(velocity)
    const state = new Float64Array(2 * n)
    state.set(pose)
    state.set(speed === undefined ? allowed : rescale(allowed, velocity, speed), n)
    return state
  }

  /** Give the allowed part of a velocity this speed. */
  function rescale(allowed: Vector, velocity: ArrayLike<number>, speed: number) {
    if (!Number.isFinite(speed)) throw new RangeError('Expected a finite speed')
    const asked = Float64Array.from(velocity)
    const size = Math.sqrt(arm.inner(allowed, allowed))
    if (size <= 1e-12 * Math.sqrt(arm.inner(asked, asked))) {
      throw new RangeError('The bars allow no motion in that direction')
    }
    return allowed.map(x => (x * speed) / size)
  }

  return {
    launch,

    run(state, time, { events = [], maxSteps = 100_000 } = {}) {
      const { stepper, report } = stepperForRun(maxSteps)
      const run = record(stepper, state, { from: 0, to: time, events, maxSteps })
      const { trajectory } = run
      const outcome: Outcome<StopReason | 'singular' | 'locked'> =
        run.kind === 'complete'
          ? complete
          : { kind: run.kind, reason: report.stopped ?? run.reason }
      const y = run.endedBy ? settle(run.y) : run.y
      if (run.reason === 'nonFinite' && !report.stopped)
        throw new RangeError('The motion left the range of the numbers')
      return {
        ...run,
        y,
        ...outcome,
        halvings: report.halvings,
        at(t) {
          if (!trajectory && t !== 0) throw new RangeError('The motion stopped where it began')
          const state = trajectory && t !== run.t ? trajectory.evaluate(t) : y.slice()
          return { pose: state.slice(0, n), velocity: state.slice(n), state }
        },
      } as Motion // the outcome replaces that of the recording
    },

    energy(state) {
      const pose = state.subarray(0, n)
      const velocity = state.subarray(n)
      return arm.inner(velocity, velocity) / 2 - dot(weight, pose)
    },
  }
}
