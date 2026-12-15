import { spectrum, methods, exact } from '../demos/spectrum/model.ts'
const sizes = process.argv.slice(2).map(Number)
console.log(process.version, process.arch)
console.log(
  'intervals,active,domain,density,modes,method,ms,steps,products,corrections,innerCG,residual,squareError,converged',
)
for (const n of sizes.length ? sizes : [32, 64, 128]) {
  for (const [hole, weighted] of [
    [false, false],
    [true, false],
    [true, true],
  ]) {
    for (const method of methods) {
      if ((n > 128 && method !== 'One V-cycle') || (method === 'Unpreconditioned' && n > 32)) continue
      const count = n >= 512 ? 3 : 6
      const t = performance.now()
      const r = spectrum({ n, hole, weighted, method, count })
      const ms = Math.round(performance.now() - t)
      const square = exact(n, count)
      const ref = hole
        ? '-'
        : Math.max(...r.modes.map((m, i) => Math.abs(m.lambda / square[i].value - 1))).toExponential(2)
      console.log(
        [
          n,
          r.active,
          hole ? 'cut' : 'square',
          weighted ? 'heavy' : 'uniform',
          count,
          method,
          ms,
          r.history.length - 1,
          r.products,
          r.corrections,
          r.inner,
          Math.max(...r.modes.map((m) => m.error)).toExponential(2),
          ref,
          r.converged,
        ].join(','),
      )
      if (!r.converged && method !== 'Unpreconditioned') process.exitCode = 1
    }
  }
}
