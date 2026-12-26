import { rays, ranges, ellipse } from './examples.ts'

const { full, damped } = rays()
const { gaussNewton, lm } = ranges()
const { corrected, nearest, distance, minimum } = ellipse()
const summary = ({ kind, reason, iterations, evaluations, rejected, error, gradientNorm, x }) =>
  ({ kind, reason, iterations, evaluations, rejected, error, gradientNorm, x: [...x] })
console.table(Object.fromEntries(Object.entries({full,damped,gaussNewton,lm,corrected})
  .map(([name, run]) => [name,summary(run)])))
console.log({ nearest: [...nearest], distance, minimum })
