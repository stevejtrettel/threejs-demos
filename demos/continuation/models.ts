import { differences, trace, type System, type Row } from '../_shared/equations/branch.ts'

// λ = sin u + a u gives successive ordinary folds.
const ripple: System = ([u = 0, l = 0]) => [[Math.sin(u) + 0.18 * u - l, [Math.cos(u) + 0.18, -1]]]
// Cross the nontrivial branches at λ=1. DF vanishes there.
const fork: System = ([u = 0, l = 0]) => [
  [Math.tanh(l * u) - u, [l * (1 - Math.tanh(l * u) ** 2) - 1, u * (1 - Math.tanh(l * u) ** 2)]],
]

export function bratu(n: number): System {
  return (x) => {
    const l = x[n]!,
      d = (n + 1) ** 2
    return x.slice(0, n).map((u, i): Row => {
      const e = Math.exp(u)
      const second = d * ((x[i - 1] ?? 0) - 2 * u + (i + 1 < n ? x[i + 1]! : 0))
      const grad = Array<number>(n + 1).fill(0)
      if (i > 0) grad[i - 1] = d
      grad[i] = -2 * d + l * e
      if (i + 1 < n) grad[i + 1] = d
      grad[n] = e
      return [second + l * e, grad]
    })
  }
}
export const models = [
  {
    name: 'Bratu boundary problem',
    formula: 'u″ + λ exp(u) = 0',
    label: 'u(½)',
    system: bratu(31),
    seed: Array<number>(32).fill(0),
    step: 0.16,
    max: 4.2,
    axis: 15,
  },
  {
    name: 'Tilted sine',
    formula: 'sin u + 0.18u = λ',
    label: 'u',
    system: ripple,
    seed: [0, 0],
    step: 0.16,
    max: 13,
    axis: 0,
  },
  {
    name: 'Symmetry breaking',
    formula: 'tanh(λu) = u',
    label: 'u',
    system: fork,
    seed: [0, 0],
    step: 0.073,
    max: 1,
    axis: 0,
  },
]
export function run(i: number, finite = false, factor = 1) {
  const m = models[i]!
  const sys = finite ? differences((x) => m.system(x)!.map((r) => r[0])) : m.system
  const path = trace(
    sys,
    m.seed,
    m.seed.map((_, j) => Number(j === m.seed.length - 1)),
    {
      step: m.step * factor,
      limit: 800,
      inside: (x) => x[m.axis]! <= m.max && x.at(-1)! < 5,
    },
  )
  return { ...path, system: sys }
}
