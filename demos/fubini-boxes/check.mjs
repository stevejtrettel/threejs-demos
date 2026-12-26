// node demos/fubini-boxes/check.mjs
import assert from 'node:assert/strict'
import { doubleSum, examples, signedVolume, solids } from './model.ts'

const total = boxes => boxes.reduce((sum, box) => sum + signedVolume(box), 0)
const T = 0.9

for (const [name, { height, volume }] of Object.entries(examples)) {
  // The solids that are drawn have one volume, however they are cut.
  let spread = 0
  for (const n of [1, 2, 7, 20, 61]) {
    const sum = doubleSum(height(T), n)
    const { cells, rows, columns, block } = solids(sum)
    assert.deepEqual([cells.length, rows.length, columns.length, block.length], [n * n, n, n, 1])
    for (const other of [
      total(rows),
      total(columns),
      total(block),
      sum.byBoxes,
      sum.byRows,
      sum.byColumns,
    ]) {
      spread = Math.max(spread, Math.abs(total(cells) - other))
    }
    // Each slab has the volume of its own row or column of boxes.
    for (let j = 0; j < n; j++) {
      spread = Math.max(
        spread,
        Math.abs(signedVolume(rows[j]) - total(cells.slice(n * j, n * j + n))),
      )
      spread = Math.max(
        spread,
        Math.abs(signedVolume(columns[j]) - total(cells.filter((_, k) => k % n === j))),
      )
    }
  }
  // The error of a midpoint sum falls by 4 when n doubles.
  const errors = [40, 80, 160].map(n => doubleSum(height(T), n).byBoxes - volume(T))
  const orders = [Math.log2(errors[0] / errors[1]), Math.log2(errors[1] / errors[2])]
  console.log(
    `${name}: exact ${volume(T).toFixed(6)}, with 160² boxes off by ${errors[2].toExponential(1)},`,
    `orders ${orders.map(p => p.toFixed(3)).join(' ')}, volumes agree to ${spread.toExponential(1)}`,
  )
  assert.ok(spread < 1e-9)
  assert.ok(
    orders.every(p => Math.abs(p - 2) < 0.15),
    String(orders),
  )
}
