export const grids = [32, 64, 128, 256]
const pi = Math.PI
export function rms(a: Float64Array, b: Float64Array) {
  return Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]!) ** 2, 0) / a.length)
}
// Dirichlet endpoints. Eliminate the lower diagonal, then back substitute.
export function backward(a: Float64Array, b: Float64Array, c: Float64Array, r: number) {
  const n = a.length - 1
  for (let i = 1; i < n; i++) {
    const d = 1 + 2 * r + r * c[i - 1]!
    c[i] = -r / d
    b[i] = (a[i]! + r * b[i - 1]!) / d
  }
  for (let i = n - 2; i > 0; i--) b[i] = b[i]! - c[i]! * b[i + 1]!
}
function heat(n: number, t: number, r: number, mode: number) {
  function exact(time: number) {
    return Float64Array.from({ length: n + 1 }, (_, i) => {
      const term = (k: number) => Math.exp(-time * (k * pi) ** 2) * Math.sin((i * k * pi) / n)
      return i === 0 || i === n ? 0 : 0.52 * term(1) + 0.36 * term(mode) + 0.12 * term(15)
    })
  }
  let a = exact(0),
    b = a.slice(),
    u = new Float64Array(n + 1),
    v = u.slice()
  const c = u.slice()
  let remaining = t * n * n,
    overflow = false
  while (remaining > 1e-12) {
    const step = Math.min(remaining, r)
    if (!overflow) {
      for (let i = 1; i < n; i++) {
        u[i] = a[i]! + step * (a[i + 1]! + a[i - 1]! - 2 * a[i]!)
        if (Math.abs(u[i]!) > 1e8) overflow = true
      }
      ;[a, u] = [u, a]
    }
    backward(b, v, c, step)
    ;[b, v] = [v, b]
    remaining -= step
  }
  const reference = exact(t)
  return {
    a,
    b,
    reference,
    errorA: overflow ? Infinity : rms(a, reference),
    errorB: rms(b, reference),
  }
}
// Dimensionless frequency on a periodic interval of length 1.
// kind 1 is a right-moving leapfrog wave. Kind 2 uses exact time evolution
// of the finite-difference Schrödinger Hamiltonian, isolating spatial error.
export function frequency(kind: number, n: number, k: number, courant: number, stencil: boolean) {
  const q = (pi * k) / n
  if (kind === 1) return stencil ? (2 * n * Math.asin(courant * Math.sin(q))) / courant : 2 * pi * k
  return stencil ? 2 * (n * Math.sin(q)) ** 2 : 2 * (pi * k) ** 2
}
export function compare(kind: number, n: number, t: number, param: number, mode: number) {
  if (kind === 0) return heat(n, t, param, mode)
  const a = new Float64Array(n),
    b = a.slice(),
    imag = a.slice(),
    other = a.slice()
  let total = 0
  for (let k = 1; k <= 15; k++) {
    const w = Math.exp(-0.5 * ((k - mode) / 1.55) ** 2)
    const exact = frequency(kind, n, k, param, false) * t
    const discrete = frequency(kind, n, k, param, true) * t
    total += w
    for (let j = 0; j < n; j++) {
      const phase = 2 * pi * k * (j / n - 0.22)
      a[j] = a[j]! + w * Math.cos(phase - exact)
      b[j] = b[j]! + w * Math.cos(phase - discrete)
      imag[j] = imag[j]! + w * Math.sin(phase - exact)
      other[j] = other[j]! + w * Math.sin(phase - discrete)
    }
  }
  for (const v of [a, b, imag, other]) for (let i = 0; i < n; i++) v[i] = v[i]! / total
  const errorB = Math.hypot(rms(a, b), kind === 2 ? rms(imag, other) : 0)
  return { a, b, reference: a, errorA: 0, errorB }
}
export function symbol(kind: number, p: number, method: number) {
  return Float64Array.from({ length: 161 }, (_, i) => {
    const q = (i * pi) / 320
    if (kind === 0) {
      const z = 4 * p * Math.sin(q) ** 2
      return method === 0 ? 1 - z : 1 / (1 + z)
    }
    return i === 0 ? 1 : frequency(kind, 320, i, p, !!method) / frequency(kind, 320, i, p, false)
  })
}
