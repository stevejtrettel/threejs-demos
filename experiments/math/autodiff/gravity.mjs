import assert from 'node:assert/strict'

// Pair kernel from kit/subjects/three-body/planar.ts, including source mass.
// Supply "use" only for backends where reading a value consumes it.
function gravity({ add, mul, div, sqrt, use = (x) => x }, [x, y, m]) {
  const s = add(mul(use(x), use(x)), mul(use(y), use(y)))
  const d = mul(use(s), sqrt(s))
  const scale = div(m, d)
  return [mul(x, use(scale)), mul(y, scale)]
}

const dual = {
  add: ([x, a], [y, b]) => [x + y, a + b],
  mul: ([x, a], [y, b]) => [x * y, a * y + x * b],
  div: ([x, a], [y, b]) => [x / y, (a - (x / y) * b) / y],
  sqrt: ([x, a]) => [Math.sqrt(x), a / (2 * Math.sqrt(x))],
}
function local(x, v) {
  const pairs = gravity(
    dual,
    x.map((a, i) => [a, v[i]]),
  )
  return [pairs.map((p) => p[0]), pairs.map((p) => p[1])]
}

async function roseBackend() {
  const r = await import('rose')
  const V = r.Vec(2, r.Real)
  const U = r.Vec(3, r.Real)
  const f = r.fn([U], V, (x) => gravity(r, x))
  const push = await r.compile(r.jvp(f))
  const pull = await r.compile(r.fn([U, V], U, (x, w) => r.vjp(f)(x).grad(w)))
  return (x, v, w) => {
    const pairs = push(x.map((re, i) => ({ re, du: v[i] })))
    return [pairs.map((p) => p.re), pairs.map((p) => p.du), pull(x, w)]
  }
}

async function jaxBackend() {
  const { init, defaultDevice, numpy: np, jvp, vjp } = await import('@jax-js/jax')
  await init('wasm')
  defaultDevice('wasm')
  const array = (x) => np.array(x, { dtype: np.float64 })
  const ops = { add: np.add, mul: np.multiply, div: np.divide, sqrt: np.sqrt, use: (x) => x.ref }
  const f = (x) => np.stack(gravity(ops, np.unstack(x)))
  return (x, v, w) => {
    const [y, dy] = jvp(f, [array(x)], [array(v)])
    const [value, pull] = vjp(f, [array(x)])
    const [dx] = pull(array(w))
    value.dispose()
    pull.dispose()
    return [y, dy, dx].map((a) => {
      assert.equal(a.dtype, np.float64)
      const result = Array.from(a.dataSync())
      return result
    })
  }
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1]
const v = [0.3, -0.7, 0.6],
  w = [2, 1]
const engines = { local }
if (process.argv.includes('--external')) {
  engines.rose = await roseBackend()
  engines.jax = await jaxBackend()
}
for (const [name, run] of Object.entries(engines)) {
  for (const [a, b, m] of [
    [3, 4, 2],
    [0, -2, 1],
    [1e-4, 2e-4, 3],
    [-1.2, 0.47, 0.5],
  ]) {
    const x = [a, b]
    const r = Math.hypot(...x)
    // Only the spatial block is symmetric.
    const D = (u) => x.map((a, i) => u[i] / r ** 3 - (3 * a * dot(x, u)) / r ** 5)
    const expected = [
      x.map((t) => (m * t) / r ** 3),
      D(v).map((t, i) => m * t + (v[2] * x[i]) / r ** 3),
      [...D(w).map((t) => m * t), dot(x, w) / r ** 3],
    ]
    const results = run([a, b, m], v, w)
    assert.equal(results.length, name === 'local' ? 2 : 3)
    results.forEach((row, i) => {
      assert.equal(row.length, expected[i].length)
      row.forEach((a, j) => {
        const b = expected[i][j]
        assert.ok(Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b)), name + ' ' + a + ' vs ' + b)
      })
    })
  }
  console.log(name, 'passed')
}
