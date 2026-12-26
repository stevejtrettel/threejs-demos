import { Dop853, integrate, type Crossing, type RecordedStep } from 'kit/math'
import {
  space as coordinates,
  formula,
  action,
  compile,
  real,
  taylor,
  makeJet,
  pushJet,
  composeJets,
  type NumericalMap,
} from 'kit/math/functions'
import { watch } from '../../../kit/math/integrate/events.ts'
import { trajectory } from '../../../kit/math/integrate/trajectory.ts'
import { operator, scalar, space } from './operator.ts'

// Kepler relative motion, gravitational parameter 1. Start at periapsis (1,0)
// with tangential speed s. I = |q|²/2, so g=I'=q·v vanishes at an apsis.
const phase = coordinates('planar phase', 4)
const field = formula(phase, phase, (x, y, v, w) => {
  const r2 = x.square().add(y.square())
  const scale = r2.mul(r2.sqrt()).reciprocal().mul(-1)
  return [v, w, x.mul(scale), y.mul(scale)]
})

const eventReadings = formula(phase, coordinates('I prime and I', 2), (x, y, v, w) => [
  x.mul(v).add(y.mul(w)),
  x.square().add(y.square()).mul(0.5),
])

export interface Arc {
  (fraction: number): Float64Array
  readonly time: number
  readonly height: number
}
type Observation = (x: Arc) => number
export const arcs = space<Arc, Arc, Observation>('arcs parametrized on [0,1]', (c, u) => c(u))
export function observeArc(measure: Observation) {
  // Only linear measurements, e.g. time, peak height or a state component.
  return operator(arcs, scalar, measure, (x) => ({
    value: measure(x),
    push: measure,
    pull: (a) => (v) => a * measure(v),
  }))
}

export function fifthMaximum({ hmax = 0.12, horizon = 120, tol = 2e-12 } = {}) {
  const flow = compile(field),
    variation = compile(action(field, 'push', true))
  let integrations = 0
  function run(speed: number, withVariation: boolean) {
    if (!(speed > 1 && speed < Math.SQRT2))
      throw new RangeError('Expected noncircular bound orbit from periapsis')
    if (!(Number.isFinite(horizon) && horizon > 0)) throw new RangeError('Invalid horizon')
    const rhs = withVariation ? variation : flow
    const initial = withVariation ? [1, 0, 0, speed, 0, 0, 0, 1] : [1, 0, 0, speed]
    const stepper = new Dop853(
      { dimension: initial.length, rhs: (_, x, out) => rhs(x, out) },
      { atol: tol, rtol: tol, hmax },
    )
    integrations++
    stepper.reset(0, Float64Array.from(initial))
    const scan = watch(
      {
        name: 'maximum',
        direction: -1,
        g: (_, y) => y[0]! * y[2]! + y[1]! * y[3]!,
        slope: (_, y) => y[2]! ** 2 + y[3]! ** 2 - 1 / Math.hypot(y[0]!, y[1]!),
      },
      stepper,
    )
    const hits: Crossing[] = [],
      pieces: RecordedStep[] = []
    while (stepper.t < horizon && hits.length < 5 && pieces.length < 100000) {
      const status = stepper.step(horizon)
      if (status !== 'ok') throw new Error('Unresolved orbit: ' + status)
      scan(hits)
      pieces.push(stepper.captureStep())
    }
    if (hits.length < 5) throw new Error('Unresolved orbit: detected ' + hits.length + ' maxima')
    const { t, y } = hits[4]!
    const path = trajectory(pieces, t, y)
    const value = Object.assign((r: number) => path.evaluate(r * t).slice(0, 4), {
      time: t,
      height: (y[0]! ** 2 + y[1]! ** 2) / 2,
    })
    return { value, y, t, path }
  }
  const orbit = operator(
    scalar,
    arcs,
    (s) => run(s, false).value,
    (s) => {
      const { value, y, t, path } = run(s, true)
      const rate = y[2]! ** 2 + y[3]! ** 2 - 1 / Math.hypot(y[0]!, y[1]!)
      if (!(rate < -1e-7)) throw new RangeError('Ill-conditioned maximum')
      const dt = -(y[4]! * y[2]! + y[5]! * y[3]! + y[0]! * y[6]! + y[1]! * y[7]!) / rate
      // The moving-time term for height vanishes because I'=0 at the maximum.
      const dI = y[0]! * y[4]! + y[1]! * y[5]!
      function push(ds: number): Arc {
        return Object.assign(
          (r: number) => {
            const state = path.evaluate(r * t)
            const v = new Float64Array(4)
            flow(state.subarray(0, 4), v)
            for (let i = 0; i < 4; i++) v[i] = ds * (state[4 + i]! + r * dt * v[i]!)
            return v
          },
          { time: ds * dt, height: ds * dI },
        )
      }
      // Scalar parameter, so a single stored variation suffices for any linear sensor.
      return { value, push, pull: (c: Observation) => c(push(1)) }
    },
  )
  const observables = coordinates('event time and peak height', 2)
  const peak: NumericalMap = {
    source: real,
    target: observables,
    run(x, out) {
      const arc = orbit(x[0]!)
      out[0] = arc.time
      out[1] = arc.height
    },
    linearize(x) {
      const L = orbit.linearize(x[0]!)
      const d = L.push(1)
      return {
        value: Float64Array.of(L.value.time, L.value.height),
        push(v, out) {
          out[0] = d.time * v[0]!
          out[1] = d.height * v[0]!
        },
        pull(w, out) {
          out[0] = d.time * w[0]! + d.height * w[1]!
        },
      }
    },
    pushJet(input) {
      const k = input.order
      if (k > 6) throw new RangeError('Study supports peak jets through order six')
      const s = input.value[0]!,
        L = orbit.linearize(s),
        arc = L.value,
        dt = L.push(1).time
      // Follow the linearized event time T + T' h during the second pass.
      // Scaling the vector field by 1 + (T'/T) h removes first-order phase
      // drift before solving for the remaining time correction.
      const plan = taylor(field, k, 'path'),
        stride = k + 1
      const initial = new Float64Array(plan.inputSize)
      initial[0] = 1
      initial[3 * stride] = s
      initial[3 * stride + 1] = 1
      const stepper = new Dop853(
        {
          dimension: initial.length,
          rhs: (_, x, out) => {
            plan.run(x, out)
            for (let i = 0; i < 4; i++)
              for (let j = k; j > 0; j--) {
                const r = i * stride + j
                out[r] = out[r]! + (dt / arc.time) * out[r - 1]!
              }
          },
        },
        { atol: tol, rtol: tol, hmax },
      )
      integrations++
      const fixed = integrate(stepper, initial, { from: 0, to: arc.time })
      if (fixed.kind !== 'complete') throw new Error('Unresolved variational solve: ' + fixed.reason)

      // X(h,tau) is the solution at speed s+h and time T+T'h+tau. Determine
      // each time degree from dX/dtau=field(X), retaining mixed terms.
      const terms = Array.from({ length: stride }, () =>
        Array.from({ length: stride }, () => new Float64Array(4)),
      )
      for (let a = 0; a <= k; a++) for (let i = 0; i < 4; i++) terms[a]![0]![i] = fixed.y[i * stride + a]!
      const offsets = coordinates('speed and time offsets', 2)
      const state = () => makeJet(offsets, phase, [0, 0], k, (a, b) => terms[a]![b]!)
      for (let b = 1; b <= k; b++) {
        const rate = pushJet(field, state())
        for (let a = 0; a + b <= k; a++) terms[a]![b] = rate.coefficient(a, b - 1).map((z) => z / b)
      }
      const readings = pushJet(eventReadings, state())
      const slope = readings.partial(0, 1)[0]!
      if (!(slope < -1e-7)) throw new RangeError('Ill-conditioned maximum')
      // Solve g(X(h,tau(h)))=0 degree by degree on the selected branch.
      // The constant term is fixed by event detection to solver tolerance.
      const shift = new Float64Array(stride)
      const path = () => makeJet(real, offsets, [s], k, (j) => [j === 1 ? 1 : 0, shift[j]!])
      for (let j = 1; j <= k; j++) shift[j] = -composeJets(readings, path()).coefficient(j)[0]! / slope
      const moved = composeJets(readings, path())
      const result = makeJet(real, observables, [s], k, (j) =>
        j === 0 ? [arc.time, arc.height] : [shift[j]! + (j === 1 ? dt : 0), moved.coefficient(j)[1]!],
      )
      return composeJets(result, input)
    },
  }
  return { orbit, peak, integrations: () => integrations }
}
