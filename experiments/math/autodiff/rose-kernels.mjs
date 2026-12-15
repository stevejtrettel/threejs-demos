// Optional second implementation. Rose transforms the mathematical definitions
// itself. Keep vectors flat at the public boundary, including tangent seeds.
const list = (n, f) => Array.from({ length: n }, (_, i) => f(i))
const read = (x, n, start = 0) => list(n, (i) => x[start + i])

export function roseKernels(r) {
  const { Real, Dual, Vec, fn, add, sub, mul, div, sqrt, opaque, jvp, vjp } = r
  const vector = (n) => Vec(n, Real)
  const V = vector(12)

  function field(masses) {
    return fn([V], V, (y) => {
      const a = Array(6).fill(0)
      for (let i = 0; i < 3; i++)
        for (let j = i + 1; j < 3; j++) {
          const x = sub(y[2 * j], y[2 * i]),
            dy = sub(y[2 * j + 1], y[2 * i + 1])
          const s = add(mul(x, x), mul(dy, dy))
          const inv = div(1, mul(s, sqrt(s)))
          for (const [k, d] of [x, dy].entries()) {
            const force = mul(d, inv)
            a[2 * i + k] = add(a[2 * i + k], mul(force, masses[j]))
            a[2 * j + k] = sub(a[2 * j + k], mul(force, masses[i]))
          }
        }
      return [...read(y, 6, 6), ...a]
    })
  }

  function variation(f, includeValue) {
    const df = jvp(f)
    return fn([vector(24)], vector(includeValue ? 24 : 12), (x) => {
      const z = df(list(12, (i) => ({ re: x[i], du: x[12 + i] })))
      const velocities = list(12, (i) => z[i].du)
      return includeValue ? [...list(12, (i) => z[i].re), ...velocities] : velocities
    })
  }

  function transpose(f) {
    const backward = vjp(f)
    return fn([vector(24)], V, (x) => backward(read(x, 12)).grad(read(x, 12, 12)))
  }

  function matrix(f) {
    const backward = vjp(f)
    return fn([V], vector(144), (x) => {
      const { grad } = backward(x)
      return list(12, (i) => read(grad(list(12, (j) => Number(i === j))), 12)).flat()
    })
  }

  function hessian() {
    const U = vector(3)
    const objective = fn([U], Real, ([x, y, m]) => {
      const s = add(mul(x, x), mul(y, y))
      const scale = div(m, mul(s, sqrt(s)))
      const u = mul(x, scale),
        v = mul(y, scale)
      return mul(0.5, add(mul(u, u), mul(v, v)))
    })
    const backward = vjp(objective)
    const derivative = fn([U], U, (x) => backward(x).grad(1))
    const d = jvp(derivative)
    return fn([vector(6)], U, (x) => {
      const result = d(list(3, (i) => ({ re: x[i], du: x[3 + i] })))
      return list(3, (i) => result[i].du)
    })
  }

  function torusJet() {
    const sin = opaque([Real], Real, Math.sin),
      cos = opaque([Real], Real, Math.cos)
    sin.jvp = fn([Dual], Dual, ({ re, du }) => ({ re: sin(re), du: mul(du, cos(re)) }))
    cos.jvp = fn([Dual], Dual, ({ re, du }) => ({ re: cos(re), du: mul(du, r.neg(sin(re))) }))
    const U = vector(2),
      W = vector(3)
    const X = fn([U], W, ([u, v]) => {
      const radius = add(2, cos(v))
      return [mul(radius, cos(u)), mul(radius, sin(u)), sin(v)]
    })
    function partial(f, axis) {
      const d = jvp(f)
      return fn([U], W, (x) => {
        const y = d(list(2, (i) => ({ re: x[i], du: Number(i === axis) })))
        return list(3, (i) => y[i].du)
      })
    }
    const u = partial(X, 0),
      v = partial(X, 1)
    const parts = [X, u, v, partial(u, 0), partial(u, 1), partial(v, 1)]
    return fn([U], vector(18), (x) => {
      const rows = parts.map((f) => f(x))
      return list(3, (i) => rows.map((y, j) => (j === 3 || j === 5 ? mul(0.5, y[i]) : y[i]))).flat()
    })
  }
  // Keep successive steps inside the compiled module to amortize the
  // boundary. This is a throughput control, separate from the DOP853 solve.
  function steps(f, h, count) {
    const step = fn([V], V, (y) => {
      const rhs = f(y)
      const v = list(6, (i) => add(y[i + 6], mul(h, rhs[i + 6])))
      return [...list(6, (i) => add(y[i], mul(h, v[i]))), ...v]
    })
    return fn([V], V, (x) => {
      for (let i = 0; i < count; i++) x = step(x)
      return x
    })
  }
  return { field, variation, transpose, matrix, hessian, torusJet, steps }
}
