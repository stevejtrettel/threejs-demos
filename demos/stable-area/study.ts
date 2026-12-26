import type { Pair } from 'kit/math'
import { jet } from 'kit/math/functions'
import { prepare, requireComplete, solve } from 'kit/math/problems'
import { stableNormBalls, markedFan } from './model.ts'

// This figure compares ten distinct finite problems. Changing the selected
// row is just a read. Moving the chart point explicitly recomputes all rows.
export function study() {
  const family = stableNormBalls()
  const plans = Array.from({ length: 10 }, (_, i) => prepare(family, markedFan(i + 1)))
  function compare(point: Pair) {
    const request = family.at(point)
    return plans.map(plan => {
      const ball = requireComplete(solve(request, plan))
      const J = jet(plan.innerArea, point, 2)
      return { ball, aa: J.partial(2, 0)[0]!, ab: J.partial(1, 1)[0]!, bb: J.partial(0, 2)[0]! }
    })
  }
  return { compare }
}
