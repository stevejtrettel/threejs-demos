import { compare } from '../demos/laplacian/compare.ts'
const sizes = process.argv.slice(2).map(Number)
const source = process.env.LOAD ?? 'manufactured'
if (!['point', 'uniform', 'manufactured'].includes(source)) throw Error('Unknown LOAD')
console.log(process.version, process.arch, source, 'relative tolerance 1e-8')
console.log(
  'intervals,domain,unknowns,method,setup_ms,median_ms,iterations,solver_MiB,residual,error,status',
)
for (const n of sizes.length ? sizes : [64, 128, 256])
  for (const hole of [false, true]) {
    for (const { active, method, setup, ms, iterations, bytes, residual, error, status } of compare(
      { n, hole, source },
      !!process.env.SLOW,
    )) {
      console.log(
        [
          n,
          hole ? 'cut' : 'square',
          active,
          method,
          setup.toFixed(2),
          ms.toFixed(2),
          iterations,
          (bytes / 2 ** 20).toFixed(2),
          residual.toExponential(2),
          error?.toExponential(2) ?? '-',
          status,
        ].join(','),
      )
      if (status !== 'converged') process.exitCode = 1
    }
  }
