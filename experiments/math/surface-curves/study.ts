import { chart, lift, surface, type Pair } from 'kit/math'
import { correct, torusMetric } from './closed.ts'

const { PI, sin, cos } = Math
export const D = chart([0, 2*PI], [-PI, PI])

// Reuse the previous latitude and frame angle as the new Newton guess.
export function branch() {
  const orbits = []
  let seed: Pair = [0, 0]
  for (let i = 0; i <= 30; i++) {
    const g = torusMetric(D, i/100)
    const orbit = correct(g, seed)
    orbits.push(orbit)
    seed = orbit.initial
  }
  return orbits
}

type Family = ReturnType<typeof branch>

export function lengths(orbits: Family) {
  return orbits.map(({ metric }) =>
    orbits.map(({ curve }) => metric.arcLength(curve))
  )
}

// Display all the curves on the reference torus, isometric only for ε = 0.
export const X = surface(D, (u, v) => [
  (2 - cos(v))*cos(u), (2 - cos(v))*sin(u), sin(v),
])

export function traces(orbits: Family) {
  return orbits.map(({ curve }) => lift(X, curve))
}
