// node demos/complex-exponential/check.mjs
import assert from 'node:assert/strict'
import { complex, exp } from 'kit/math/complex'
import { errors, partialSums, products } from './model.ts'

const near = (z, w, size = 1e-14) => assert.ok(z.sub(w).abs() < size, `${z.re} + ${z.im}i`)

// (1 + iπ/2)² = 1 - π²/4 + iπ, and 1 + 1 + 1/2 + 1/6 + 1/24 = 65/24.
near(products(complex(0, Math.PI), 2).at(-1), complex(1 - Math.PI ** 2 / 4, Math.PI))
near(partialSums(complex(1), 4).at(-1), complex(65 / 24))
assert.equal(products(complex(1, 1), 30).length, 31)

// From log(1 + z/N) = z/N - z²/2N² + …, the product misses by about |z² e^z|/2N.
const z = complex(1, 2)
const predicted = z.mul(z).mul(exp(z)).abs() / 2
for (const N of [100, 1000, 10000]) console.log(N, (errors(z, N).product * N) / predicted)
assert.ok(Math.abs((errors(z, 10000).product * 10000) / predicted - 1) < 1e-3)
assert.ok(errors(z, 30).sum < 1e-14)
