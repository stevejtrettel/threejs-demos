import { apply, compose, evaluate, formula, linearize, scalar, space, stack } from 'kit/math/functions'
import { platform } from './examples.ts'
import { levelSet } from './implicit.ts'
import { follow, turningJet, type Tracking } from './continuation.ts'
import { max, type Vector } from './rows.ts'

// Freeze five legs as ordinary bars. The length of the sixth becomes a
// measurement along a curve, including places where it cannot drive the pose.
export function platformLoop(leg = 4, options: Tracking = {}, seed?: Vector) {
  const { graph, legs, drivers, model } = platform()
  if (!Number.isInteger(leg) || !legs[leg]) throw new RangeError('Unknown leg')
  const lengths = evaluate(drivers, model.seed)
  // Constrain the original pose coordinates, preserving the space shared
  // by all observables, rather than constructing a second pose space.
  const anchors = formula(model.coords, space('five fixed lengths', legs.length - 1), (...q) =>
    apply(drivers, ...q).flatMap((z, i) => (i === leg ? [] : [z.sub(lengths[i]!)])),
  )
  const constraints = stack(model.constraints, anchors)
  const fixed = { constraints, ...levelSet(constraints) }
  const reading = model.distances([legs[leg]!])
  const curve = follow(constraints, reading, seed ?? model.seed, options)
  const tip = model.position(2)
  const height = compose(
    scalar(tip.target, (_x, _y, z) => z!),
    tip,
  )
  const turns = curve.folds.map((t) => ({ ...t, ...turningJet(fixed.constraints, reading, t) }))
  const matches = curve.crossings(lengths[leg]!).map((hit) => {
    // Polish the nearby assembly with all six lengths prescribed. Each
    // chart has its own inverse, even though they share the same inputs.
    const branch = model.chart(hit.point, { drivers })
    const L = linearize(branch.lift, lengths)
    const sensor = linearize(height, L.value)
    const error = max(evaluate(drivers, L.value).map((z, i) => z - lengths[i]!))
    return {
      ...hit,
      point: L.value,
      branch,
      height: sensor.value[0]!,
      gradient: L.pull(sensor.pull([1])),
      lengthError: error,
    }
  })
  return { graph, model, drivers, legs, leg, curve, lengths, turns, matches, fixed, reading, height }
}
