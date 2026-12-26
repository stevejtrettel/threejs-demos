import { newton } from 'kit/math'
import { formula, systemFromFormula, space } from 'kit/math/functions'

// Solve x²+y²=5, x-y=1.
const plane = space('xy', 2)
const f = formula(plane, plane, (x, y) => [x.square().add(y.square()).sub(5), x.sub(y).sub(1)])
export const root = newton(systemFromFormula(f), [1, 0])
