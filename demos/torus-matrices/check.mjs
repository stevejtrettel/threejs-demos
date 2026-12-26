// node demos/torus-matrices/check.mjs
import assert from 'node:assert/strict'
import {
  examples,
  identity,
  inverse,
  isInvertible,
  kind,
  loopLengths,
  power,
  times,
} from './model.ts'

// One twist repeated n times slides by n. World's matrix slides by 2n.
assert.deepEqual(power(examples.Twist, 5), [
  [1, 5],
  [0, 1],
])
assert.deepEqual(loopLengths(power(examples.Twist, 3)), [1, Math.sqrt(10)])
assert.equal(kind(examples.Twist).type, 'shear')

// Powers of the cat map hold Fibonacci numbers, and its stretch is the golden ratio squared.
assert.deepEqual(power(examples['Cat map'], 5), [
  [89, 55],
  [55, 34],
])
const cat = kind(examples['Cat map'])
const golden = (1 + Math.sqrt(5)) / 2
assert.ok(Math.abs(cat.factor - golden ** 2) < 1e-15)

// Every invertible matrix with small entries: the inverse is exact and the kind is right.
const counts = {}
for (let a = -3; a <= 3; a++)
  for (let b = -3; b <= 3; b++)
    for (let c = -3; c <= 3; c++)
      for (let d = -3; d <= 3; d++) {
        const A = [
          [a, b],
          [c, d],
        ]
        if (!isInvertible(A)) continue
        assert.equal(
          times(A, inverse(A))
            .flat()
            .every((x, i) => x === identity.flat()[i]),
          true,
        )
        const found = kind(A)
        const name = found.type === 'finite' ? `order ${found.order}` : found.type
        counts[name] = (counts[name] ?? 0) + 1
        if (found.type !== 'stretch') continue
        for (const [[x, y], size] of [
          [found.along, found.factor],
          [found.across, 1 / found.factor],
        ]) {
          assert.ok(x || y)
          assert.ok(
            Math.abs(Math.hypot(a * x + b * y, c * x + d * y) / Math.hypot(x, y) - size) < 1e-12,
          )
        }
      }
// The only finite orders of integer matrices are 1, 2, 3, 4 and 6.
console.log(counts)
assert.equal(counts['order 5'], undefined)
