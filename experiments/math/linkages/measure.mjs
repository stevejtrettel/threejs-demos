import { linearize } from 'kit/math/functions'
import { coupled, web } from './examples.ts'
import { linkage } from './graph.ts'
import { max } from './rows.ts'

let total = 0
function us(run, count) {
  function loop() {
    const start = performance.now()
    for (let i = 0; i < count; i++) total += run(i)
    return ((performance.now() - start) * 1000) / count
  }
  loop()
  loop()
  return Array.from({ length: 5 }, loop).sort((a, b) => a - b)[2]
}
console.log(process.version, process.platform, process.arch)
for (const graph of [web(8), web(16), coupled(), web(32), web(64)]) {
  const M = linkage(graph)
  const C = M.chart(M.seed, { probeDependencies: true })
  const u = Float64Array.of(0.003, -0.004)
  const L = linearize(C.lift, u)
  const c = L.value.map((_, i) => Math.sin(i))
  const x = new Float64Array(L.value.length),
    y = new Float64Array(2)
  const fresh = us((i) => {
    u[0] = 0.003 + (i % 5) * 0.0001
    return C.lift.linearize(u).value[0]
  }, 5)
  const push = us((i) => {
    u[0] = 0.1 + (i % 8) * 0.001
    L.push(u, x)
    return x[0]
  }, 500)
  const pull = us((i) => {
    c[0] = 0.1 + (i % 8) * 0.001
    L.pull(c, y)
    return y[0]
  }, 500)
  console.log(
    M.seed.length,
    'coordinates,',
    C.dependent,
    'dependent, residual',
    max(M.residual(L.value)),
    'solve + linearize',
    fresh.toFixed(1),
    'us, push',
    push.toFixed(2),
    'us, pull',
    pull.toFixed(2),
    'us',
  )
}
if (!Number.isFinite(total)) throw new Error('Nonfinite benchmark result')

if (process.argv.includes('--sweep')) {
  const { cases, study } = await import('../../../demos/linkage-flex/model.ts')
  for (const key of Object.keys(cases)) {
    const { sample, limits } = study(key)
    for (let i = 0; i < limits.length; i++) {
      let error = 0,
        jump = 0,
        prev
      for (let k = -1000; k <= 1000; k++) {
        const s = sample(i, k / 1000)
        error = Math.max(s.actual, error)
        const p = s.corrected.flat()
        if (prev) jump = Math.max(jump, ...p.map((a, i) => Math.abs(a - prev[i])))
        prev = p
      }
      console.log(key, i + 1, 'max fixed length error', error, 'max component jump', jump)
    }
  }
}
