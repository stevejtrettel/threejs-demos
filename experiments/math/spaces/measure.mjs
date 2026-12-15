// Node only. Compare the same Float64 RHS in a tight loop on varying states.
import assert from 'node:assert/strict'
import { action, emit, prepare } from 'kit/math/functions'
import { pendulum } from './examples.ts'

function direct(x, y) {
  const a = x[0],
    b = x[1],
    u = x[2],
    v = x[3]
  const c = Math.cos(a - b),
    s = Math.sin(a - b)
  const f = -2 * Math.sin(a) - s * v * v,
    g = s * u * u - Math.sin(b)
  y[0] = u
  y[1] = v
  y[2] = (f - c * g) / (2 - c * c)
  y[3] = (2 * g - c * f) / (2 - c * c)
}

function measure(name, run, n) {
  const x = Float64Array.of(0.2, -0.3, 0.5, -0.6, 0.1, 0.2, 0.4, 0.1).slice(0, n)
  const y = new Float64Array(n)
  const count = 50000
  function loop() {
    let total = 0
    const start = performance.now()
    for (let i = 0; i < count; i++) {
      x[0] = (i % 1024) * 0.002
      run(x, y)
      total += y[i % n]
    }
    const ns = ((performance.now() - start) * 1e6) / count
    assert(Number.isFinite(total))
    return { ns, total }
  }
  loop()
  loop()
  const runs = Array.from({ length: 7 }, loop).sort((a, b) => a.ns - b.ns)
  console.log(name, runs[3].ns.toFixed(1), 'ns, range', runs[0].ns.toFixed(1), runs[6].ns.toFixed(1))
  return runs[3].total
}

console.log(process.version, process.platform, process.arch)
const { dynamics } = pendulum()
const ref = measure('direct', direct, 4)
for (const F of [dynamics, action(dynamics, 'push', true)]) {
  const n = F.source.size
  const code = emit(F)
  const compiled = (await import('data:text/javascript,' + encodeURIComponent(code))).default
  console.log(n, 'components,', F.nodes.length, 'nodes,', code.length, 'bytes JS')
  const a = measure('interpreted', prepare(F), n)
  const b = measure('emitted', compiled, n)
  assert(Math.abs(a - b) < 1e-8)
  if (n === 4) assert(Math.abs(b - ref) < 1e-8)
}
