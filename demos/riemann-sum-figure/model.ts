import type { Pair, RealFunction } from 'kit/figure'

/** Midpoints of n equal parts of [a, b]. */
export function midpoints(a: number, b: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => a + ((i + 0.5) * (b - a)) / n)
}

/** One rectangle for each part, on the x axis and as high as f at its midpoint. */
export function bars(f: RealFunction, a: number, b: number, n: number): Pair[][] {
  const half = (b - a) / n / 2
  return midpoints(a, b, n).map(x => [
    [x - half, 0],
    [x + half, 0],
    [x + half, f(x)],
    [x - half, f(x)],
  ])
}

/** The points (x, signed area of the bars up to x), one at each edge between bars. */
export function runningSums(f: RealFunction, a: number, b: number, n: number): Pair[] {
  const width = (b - a) / n
  let sum = 0
  return [
    [a, 0],
    ...midpoints(a, b, n).map((x, i): Pair => {
      sum += width * f(x)
      return [a + (i + 1) * width, sum]
    }),
  ]
}

/** Read a formula in x with the names in Math, and ^ for a power. */
export function readFormula(source: string): RealFunction {
  const names = Object.getOwnPropertyNames(Math)
  const values = names.map(name => Math[name as keyof Math])
  const evaluate = new Function(...names, 'x', `return ${source.replaceAll('^', '**')}`)
  return x => evaluate(...values, x)
}
