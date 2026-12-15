import { apply, formula, space, stack } from 'kit/math/functions'
import type { platformLoop } from './platform.ts'
import { liftPath } from './transport.ts'
import { max } from './rows.ts'

type Platform = ReturnType<typeof platformLoop>

// At each corner change just one squared leg length. Keeping these
// offsets dyadic lets the proof reconstruct the inputs exactly.
export function squareLoop(
  P: Platform,
  {
    start = 0,
    reverse = false,
    side = 2,
    steps = 64,
  }: { start?: number; reverse?: boolean; side?: number; steps?: number } = {},
) {
  const { model, drivers, lengths, matches } = P
  if (!matches[start] || !(side > 0 && side < lengths[5]! ** 2)) throw new RangeError('Invalid pose or side')
  const offsets = formula(model.coords, space('squared leg length changes', lengths.length), (...q) =>
    apply(drivers, ...q).map((l, i) => l.square().sub(lengths[i]! ** 2)),
  )
  const map = stack(model.constraints, offsets)
  const vertices = [
    [0, 0],
    [0, -side],
    [side, -side],
    [side, 0],
    [0, 0],
  ].map(([x, y]) => {
    const b = new Float64Array(map.target.size)
    b[16] = x!
    b[17] = y!
    return b
  })
  if (reverse) vertices.reverse()
  const path = liftPath(map, matches[start].point, vertices, { steps })
  const arrival = path.complete
    ? matches.findIndex((m) => max(m.point.map((x, i) => x - path.end.point[i]!)) < 1e-8)
    : -1
  // Recenter on the actual arrival, even if our catalog has no label for it.
  const branch = path.complete ? model.chart(path.end.point, { drivers }) : undefined
  return { ...path, vertices, arrival, branch }
}
