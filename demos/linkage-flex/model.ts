// Rendering-independent cases for comparing linear prediction and correction.
import { evaluate, linearize } from 'kit/math/functions'
import { coupled, octa, platform, web } from '../../experiments/math/linkages/examples.ts'
import { linkage, type Edge } from '../../experiments/math/linkages/graph.ts'

export const cases = {
  cells: [
    'Eight coupled cells',
    'Six long braces couple eight flexible octahedra. Move either of the two local coordinates.',
  ],
  flex: [
    'Bricard octahedron',
    'A half-turn symmetry gives this assembly a genuine flex. Three gold joints stay fixed.',
  ],
  locked: [
    'Locked octahedron',
    'The same graph admits a first-order motion here, but no acceleration can preserve every bar. The solid pose stays fixed.',
  ],
  platform: [
    'Six-leg platform',
    'Change one gold leg length while keeping the other five fixed. The upper frame moves as a rigid body.',
  ],
  web: [
    'Braced ring',
    'Twelve triangles share hinges. Six extra bars connect distant tips. Crossing bars have no joint.',
  ],
} as const
export type Case = keyof typeof cases
export function study(key: Case) {
  const stage = key === 'platform' ? platform() : undefined
  const graph =
    stage?.graph ??
    (key === 'cells'
      ? coupled()
      : key === 'web'
        ? web(12)
        : octa(key === 'locked' ? 'locked' : 'bricard'))
  const M = stage?.model ?? linkage(graph)
  const { rank, basis, second } = M.inspect(M.seed)
  const gap = basis.length === 1 ? second(basis[0]!).gap : undefined
  const blocked = gap !== undefined && gap > 1e-8
  const C = blocked
    ? null
    : M.chart(M.seed, stage ? { drivers: stage.drivers } : { probeDependencies: true })
  const A = C && linearize(C.lift, C.origin)
  const motions =
    A && C ? basis.map((_, i) => A.push(C.origin.map((_, j) => Number(j === i)))) : basis
  const limits =
    key === 'platform'
      ? [0.035, 0.043, 0.14, 0.045, 0.035, 0.15]
      : key === 'cells'
        ? [1.35, 1.35]
        : key === 'web'
          ? [0.33, 0.13]
          : [key === 'locked' ? 0.65 : 1.15]
  const fixed = graph.bars
  const edges: Edge[] = [...fixed, ...(stage?.legs ?? [])]
  function error(p: number[][]) {
    let worst = 0
    for (const [i, [a, b]] of fixed.entries()) {
      const length = Math.hypot(...p[a]!.map((x, j) => x - p[b]![j]!))
      worst = Math.max(worst, Math.abs(length - M.lengths[i]!))
    }
    return worst
  }
  function sample(index: number, t: number) {
    const h = limits[index]! * t
    const v = motions[index]!
    const prediction = M.unpack(M.seed.map((x, i) => x + h * v[i]!))
    const corrected = C
      ? M.unpack(
          evaluate(
            C.lift,
            C.origin.map((x, i) => (i === index ? x + h : x)),
          ),
        )
      : M.unpack(M.seed)
    return { corrected, prediction, actual: error(corrected), linear: error(prediction), h }
  }
  return { graph, edges, sample, rank, dimension: basis.length, limits, blocked, gap }
}
