// Optional Rose backend. Each row of ids holds the x-coordinate offsets
// of one corner across the faces. Index arrays are discrete data.
export async function roseMesh(r, n, faces) {
  const { Real, Vec, struct, fn, vjp, sum, iadd, add, sub, mul, sqrt } = r
  const count = faces.length / 3
  const X = Vec(n, Real),
    indices = Vec(count, n)
  const input = struct({ x: X, a: indices, b: indices, c: indices })
  const output = struct({ area: Real, gradient: X })
  const energy = fn([input], Real, ({ x, a, b, c }) =>
    sum(count, (t) => {
      const point = (i) => [x[i], x[iadd(n, i, 1)], x[iadd(n, i, 2)]]
      const p = point(a[t]),
        q = point(b[t]),
        s = point(c[t])
      const u = q.map((v, i) => sub(v, p[i]))
      const v = s.map((w, i) => sub(w, p[i]))
      const minor = (i, j) => sub(mul(u[i], v[j]), mul(u[j], v[i]))
      const square = (y) => mul(y, y)
      const norm2 = add(add(square(minor(1, 2)), square(minor(2, 0))), square(minor(0, 1)))
      return mul(0.5, sqrt(norm2))
    }),
  )
  const backward = vjp(energy)
  const both = fn([input], output, (data) => {
    const { ret, grad } = backward(data)
    return { area: ret, gradient: grad(1).x }
  })
  const memory = new WebAssembly.Memory({ initial: 0 })
  const compiled = await r.compile(both, { memory })
  const offsets = (k) => Uint32Array.from({ length: count }, (_, i) => 3 * faces[3 * i + k])
  const data = { x: null, a: offsets(0), b: offsets(1), c: offsets(2) }
  function run(x, out) {
    data.x = x
    const result = compiled(data)
    out.set(result.gradient)
    return result.area
  }
  // Same public argument and result layouts, with no face arithmetic.
  async function roundTrip() {
    const copy = await r.compile(fn([input], output, ({ x }) => ({ area: 0, gradient: x })))
    return (x, out) => {
      data.x = x
      const result = copy(data)
      out.set(result.gradient)
      return result.area
    }
  }
  // Fixed-step descent control. Keep gradients inside Wasm and return
  // just the final vertices. No data-dependent convergence or line search.
  async function descent(h, steps) {
    const step = fn([input], X, (model) => {
      const gradient = both(model).gradient
      return r.vec(n, Real, (i) => sub(model.x[i], mul(h, gradient[i])))
    })
    const loop = fn([input], X, ({ x, a, b, c }) => {
      for (let k = 0; k < steps; k++) x = step({ x, a, b, c })
      return x
    })
    const storage = new WebAssembly.Memory({ initial: 0 })
    const solve = await r.compile(loop, { memory: storage })
    function iterate(x, out) {
      data.x = x
      out.set(solve(data))
      return out[0]
    }
    return { iterate, wasmBytes: storage.buffer.byteLength }
  }
  return { run, roundTrip, descent, wasmBytes: memory.buffer.byteLength }
}
