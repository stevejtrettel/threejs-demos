// n intervals, (n-1)^2 interior sites. Padded vectors include a zero rim.
// A = h²(-Δ_h). Missing sites impose zero Dirichlet data.
export type Vector = Float64Array
export type Apply = (x: Vector, out: Vector) => void
export function checkIntervals(n:number) {
  if (!Number.isInteger(n) || n < 2 || n > 2048 || n & (n - 1))
    throw new RangeError('Use 2 to 2048 intervals, a power of two.')
}
export function grid(n: number, hole?: (i: number, j: number) => boolean) {
  checkIntervals(n)
  const w = n + 1,
    length = w * w
  const indices: number[] = []
  if (hole)
    for (let j = 1; j < n; j++)
      for (let i = 1; i < n; i++)
        if (hole(i,j)) indices.push(j*w+i)
  const excluded = Int32Array.from(indices)
  function project(x: Vector) {
    for (let i = 0; i < excluded.length; i++) x[excluded[i]!] = 0
  }
  const apply: Apply = (x, out) => {
    for (let j = 1; j < n; j++) {
      const end = j * w + n
      for (let k = j * w + 1; k < end; k++)
        out[k] = 4 * x[k]! - x[k - 1]! - x[k + 1]! - x[k - w]! - x[k + w]!
    }
    project(out)
  }
  return { n, w, length, project, apply, excluded, active: (n - 1) ** 2 - excluded.length }
}
export type Grid = ReturnType<typeof grid>
