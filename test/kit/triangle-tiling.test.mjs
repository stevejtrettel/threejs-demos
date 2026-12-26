import test from 'node:test'
import assert from 'node:assert/strict'
import { fromDemo } from './demo-source.mjs'

/** The three operations the demo uses from the older library's Matrix. */
class Matrix {
  constructor(data) {
    this.data = data
  }
  static fromRows(rows) {
    return new Matrix(rows.flat())
  }
  static identity() {
    return new Matrix([1, 0, 0, 1])
  }
  multiply(other) {
    const [a, b, c, d] = this.data
    const [e, f, g, h] = other.data
    return new Matrix([a * e + b * g, a * f + b * h, c * e + d * g, c * f + d * h])
  }
}

const { buildTriangle, generateTiles, applyIsom } = fromDemo(
  'triangle-tiling',
  ['applyIsom', 'composeIsom', 'KEY_DECIMALS', 'isomKey', 'buildTriangle', 'generateTiles'],
  { Matrix },
)

// The group acts simply transitively on tiles, so distinct tiles send a point
// with no symmetry to distinct points. This never looks at the demo's keys.
function repeatedTiles(pqr, limit) {
  const triangle = buildTriangle(...pqr)
  const point = [0.3 * triangle.C[0], 0.3 * triangle.B[1] + 0.4 * triangle.C[1] + 0.3]
  const images = generateTiles(triangle, limit).map(tile => applyIsom(tile.isom, point))
  const coincide = ([x, y], [u, v]) => ((x - u) ** 2 + (y - v) ** 2) / (2 * y * v) < 1e-8
  return images.filter((image, i) => images.slice(0, i).some(earlier => coincide(image, earlier)))
    .length
}

for (const pqr of [
  [2, 3, 7],
  [2, 4, 5],
  [2, 4, 7],
  [3, 3, 4],
  [2, 3, 100],
]) {
  test(`(${pqr.join(', ')}) draws every tile once`, () => {
    assert.equal(repeatedTiles(pqr, 1500), 0)
  })
}
