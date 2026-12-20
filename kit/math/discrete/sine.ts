import { checkIntervals, type Apply, type Vector } from './grid.ts'

// DST-I by an odd extension to 2n samples. Store bit-reversed inputs
// directly, reuse twiddles and scratch for every row and column.
export function sine(n: number) {
  checkIntervals(n)
  const w = n + 1,
    N = n * 2,
    rev = new Int32Array(N),
    re = new Float64Array(N),
    im = new Float64Array(N)
  const cos = new Float64Array(n),
    sin = new Float64Array(n),
    lambda = new Float64Array(n)
  for (let i = 1; i < N; i++) rev[i] = (rev[i >> 1]! >> 1) + (i & 1) * n
  for (let i = 0; i < n; i++) {
    cos[i] = Math.cos((Math.PI * i) / n)
    sin[i] = -Math.sin((Math.PI * i) / n)
    lambda[i] = 4 * Math.sin((Math.PI * i) / N) ** 2
  }
  function transform(x: Vector, start: number, stride: number) {
    im.fill(0)
    for (let i = 1; i < n; i++) {
      const a = x[start + i * stride]!
      re[rev[i]!] = a
      re[rev[N - i]!] = -a
    }
    re[0] = 0
    re[1] = 0
    for (let h = 1; h < N; h *= 2) {
      const step = n / h
      for (let k = 0; k < N; k += 2 * h)
        for (let i = k, t = 0; i < k + h; i++, t += step) {
          const j = i + h,
            c = cos[t]!,
            s = sin[t]!
          const a = re[j]! * c - im[j]! * s,
            b = re[j]! * s + im[j]! * c
          re[j] = re[i]! - a
          im[j] = im[i]! - b
          re[i] = re[i]! + a
          im[i] = im[i]! + b
        }
    }
    for (let i = 1; i < n; i++) x[start + i * stride] = -im[i]!
  }
  const apply: Apply = (b, x) => {
    x.set(b)
    for (let j = 1; j < n; j++) transform(x, j * w, 1)
    for (let i = 1; i < n; i++) {
      transform(x, i, w)
      for (let j = 1; j < n; j++) {
        const k = j * w + i
        x[k] = x[k]! / (N * N * (lambda[i]! + lambda[j]!))
      }
      transform(x, i, w)
    }
    for (let j = 1; j < n; j++) transform(x, j * w, 1)
  }
  return { apply, bytes: [rev, re, im, cos, sin, lambda].reduce((s, a) => s + a.byteLength, 0) }
}
