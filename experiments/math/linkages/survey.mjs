import { platformLoop } from './platform.ts'
import { certifyPose, separate } from './certificate.ts'

const rows = []
for (const i of [4, 1, 0, 2, 3, 5]) {
  const { curve, matches, turns } = platformLoop(i, { limit: 2000 })
  const boxes = matches.map((m) => certifyPose(m.point))
  if (!separate(boxes) || !boxes.every((b) => b.unique)) throw new Error('Unverified root boxes')
  rows.push({
    leg: i + 1,
    stop: curve.reason,
    turns: turns.length,
    poses: matches.length,
    above: boxes.filter((b) => b.above).length,
    below: boxes.filter((b) => b.below).length,
    minZ: Math.min(
      ...curve.samples.flatMap((x) => Array.from(x.point).filter((_, j) => j % 3 === 2)),
    ).toFixed(3),
    maxError: Math.max(...curve.samples.map((t) => t.error)).toExponential(2),
  })
  if (i === 4) {
    console.table(
      matches.map((m, j) => ({
        pose: 'ABCD'[j],
        height: m.height,
        rate: m.gradient[i],
        signs: boxes[j].signs.map((x) => (x === 1 ? '+' : x === -1 ? '-' : '?')).join(''),
        contraction: Number(boxes[j].Q) / Number(boxes[j].scale ** 2n),
      })),
    )
    console.table(turns.map((t) => ({ legLength: t.value, first: t.first, second: t.second })))
  }
}
console.table(rows)
