import assert from 'node:assert/strict'
import test from 'node:test'
import { distance, dot } from 'kit/math'
import {
  euclidean,
  hyperbolic,
  poincare,
  reflectionGroup,
  reflectionPolygon,
  spherical,
} from 'kit/math/spaces'

const near = (x, y, eps = 1e-10) => assert.ok(Math.abs(x - y) <= eps, `${x} and ${y}`)
const order = (orders, options) => reflectionPolygon(orders).elements(options).length

// ── How many elements have each length, from the abstract group alone ──

/** 1 + t + … + t^(d-1), and the product of these for the degrees of a finite group. */
const poincarePolynomial = degrees =>
  degrees.reduce(
    (p, d) => {
      const out = Array(p.length + d - 1).fill(0)
      p.forEach((x, i) => {
        for (let j = 0; j < d; j++) out[i + j] += x
      })
      return out
    },
    [1],
  )

/** 1 / p as a power series. */
function reciprocal(p, terms) {
  const out = []
  for (let n = 0; n < terms; n++) {
    let sum = n === 0 ? 1 : 0
    for (let j = 1; j <= n; j++) sum -= (p[j] ?? 0) * out[n - j]
    out.push(sum / p[0])
  }
  return out
}

/** Steinberg: 1/W(1/t) is the sum of (-1)^|T| / W_T(t) over the finite subgroups W_T
 * made by some of the walls. With 1/t for t, W_T(1/t) = W_T(t) / t^N. */
function growth(finite, terms) {
  const sum = Array(terms).fill(0)
  for (const { rank, degrees } of finite) {
    const p = poincarePolynomial(degrees)
    const N = p.length - 1
    reciprocal(p, terms).forEach((x, i) => {
      if (i + N < terms) sum[i + N] += (rank % 2 ? -1 : 1) * x
    })
  }
  return reciprocal(sum, terms).map(Math.round)
}

const walls = count => [{ rank: 0, degrees: [] }, ...Array(count).fill({ rank: 1, degrees: [2] })]
const polygonGrowth = (orders, terms) =>
  growth(
    [
      ...walls(orders.length),
      ...orders.filter(Number.isFinite).map(m => ({ rank: 2, degrees: [2, m] })),
    ],
    terms,
  )

function lengths(group, terms, inradius) {
  // One letter moves the center by at most twice the distance to the farthest wall.
  const list = group.elements({ within: 2 * inradius * (terms - 1) + 1e-6, limit: 200000 })
  const count = Array(terms).fill(0)
  for (const { word } of list) if (word.length < terms) count[word.length]++
  return count
}

test('finite groups have their known orders', () => {
  assert.equal(order([2, 3, 3]), 24)
  assert.equal(order([2, 3, 4]), 48)
  assert.equal(order([2, 3, 5]), 120)
  assert.equal(order([5, 2, 3]), 120)
  assert.equal(order([2, 2, 9]), 36)
  assert.equal(order([2, 2, 200]), 800)
})

test('infinite groups grow as Steinberg’s formula says', () => {
  for (const [orders, terms] of [
    [[2, 3, 7], 26],
    [[2, 3, 6], 30],
    [[3, 3, 3], 30],
    [[2, 4, 5], 14],
    [[2, 2, 2, 2], 20],
    [[2, 2, 2, 2, 2], 6],
    [[3, 2, 4, 2], 6],
    [[2, 3, Infinity], 14],
    [[Infinity, Infinity, Infinity], 6],
  ]) {
    const group = reflectionPolygon(orders)
    const inradius = -group.space.distanceTo(group.mirrors[0], group.center)
    assert.deepEqual(lengths(group, terms, inradius), polygonGrowth(orders, terms), orders.join())
  }
})

test('a polygon has the angles it was asked for, and an inscribed circle', () => {
  for (const orders of [
    [2, 3, 5],
    [2, 3, 6],
    [2, 3, 7],
    [2, 4, 2, 3, 5],
    [2, 2, 2, 2],
    [2, 3, 100],
    [7, 7, 7, 7, 7, 7],
  ]) {
    const { space, mirrors, corners, center, outline } = reflectionPolygon(orders)
    const n = orders.length
    const radius = -space.distanceTo(mirrors[0], center)
    for (let k = 0; k < n; k++) {
      near(space.distanceTo(mirrors[k], center), -radius)
      const [before, corner, after] = [k + n - 1, k, k + 1].map(i => corners[i % n])
      const [u, v] = [before, after].map(p => space.direction(corner, p))
      near(Math.acos(space.inner(u, v)), Math.PI / orders[k], 1e-9)
    }
    const edge = outline(0.05)
    edge.forEach((p, i) => {
      near(Math.max(...mirrors.map(m => space.distanceTo(m, p))), 0)
      assert.ok(space.distance(p, edge[(i + 1) % edge.length]) <= 0.05 + 1e-9)
    })
  }
})

test('a corner at infinity lies on the edge of the disk', () => {
  const { space, corners, outline } = reflectionPolygon([2, 3, Infinity])
  assert.equal(corners[2], null)
  assert.ok(corners[0] && corners[1])
  const sizes = outline().map(p => Math.hypot(...poincare(space).to(p)))
  assert.ok(Math.max(...sizes) > 1 - 1e-4)
})

test('the tiles near the center are all there, and none twice', () => {
  for (const orders of [
    [2, 3, 7],
    [2, 3, 6],
    [2, 3, 5],
    [2, 4, Infinity],
  ]) {
    const { space, center, mirrors, elements, fold } = reflectionPolygon(orders)
    const list = elements({ within: 3 })
    const centers = list.map(({ motion }) => space.act(motion, center))
    centers.forEach((p, i) => {
      assert.ok(space.distance(center, p) <= 3 + 1e-9)
      for (let j = 0; j < Math.min(i, 200); j++) assert.ok(distance(p, centers[j]) > 0.05)
    })
    // Every point nearby lies in the tile that fold finds, and that tile is listed.
    const names = new Set(list.map(({ word }) => word.join()))
    for (let i = 0; i < 100; i++) {
      const p = space.point([
        1.1 * Math.cos(i * 2.4) * Math.sqrt(i / 100),
        1.1 * Math.sin(i * 2.4) * Math.sqrt(i / 100),
      ])
      const { point, motion, word } = fold(p)
      near(distance(space.act(motion, point), p), 0)
      assert.ok(mirrors.every(m => space.distanceTo(m, point) < 1e-9))
      const image = space.act(motion, center)
      if (space.distance(center, image) < 2.99) {
        assert.ok(centers.some(c => distance(c, image) < 1e-9))
        assert.equal(
          word.length % 2,
          list[centers.findIndex(c => distance(c, image) < 1e-9)].word.length % 2,
        )
      }
    }
    assert.equal(names.size, list.length)
  }
})

test('a word is the product of its reflections', () => {
  const { space, mirrors, elements } = reflectionPolygon([2, 4, 5])
  for (const { word, motion } of elements({ within: 2 })) {
    const product = word.reduce(
      (g, i) => space.mul(g, space.reflection(mirrors[i])),
      space.identity,
    )
    near(distance(product.flat(), motion.flat()), 0, 1e-9)
  }
})

// ── In three dimensions ──

/** The simplex whose walls i and j meet at angle π / m[i][j], from the products of its walls. */
function simplex(space, m) {
  const G = m.map(row => row.map(m => -Math.cos(Math.PI / m)))
  // G = V S Vᵀ, where S is 1 except for the sign of the curvature in the last place.
  const V = G.map(() => Array(4).fill(0))
  for (let j = 0; j < 4; j++) {
    const s = j === 3 ? space.curvature : 1
    const pivot = G[j][j] - dot(V[j].slice(0, j), V[j].slice(0, j))
    V[j][j] = Math.sqrt(s * pivot)
    for (let i = j + 1; i < 4; i++)
      V[i][j] = (G[i][j] - dot(V[i].slice(0, j), V[j].slice(0, j))) / (s * V[j][j])
  }
  const mirrors = V.map(([a, b, c, d]) => [d, a, b, c])
  // The point on the negative side of all walls, at equal distances: V p = -1.
  const p = []
  for (let i = 0; i < 4; i++) p.push((-1 - dot(V[i].slice(0, i), p)) / V[i][i])
  const [x, y, z, first] = p
  // On a hyperboloid turn the simplex over if it lies on the lower sheet.
  const up = space.curvature < 0 && first < 0 ? -1 : 1
  const center = space.normalize([up * first, x, y, z])
  return reflectionGroup(
    space,
    mirrors.map(([a, ...n]) => [up * a, ...n]),
    center,
  )
}
const chain = (a, b, c) => [
  [1, a, 2, 2],
  [a, 1, b, 2],
  [2, b, 1, c],
  [2, 2, c, 1],
]

test('the symmetry groups of the regular solids in four dimensions', () => {
  assert.equal(simplex(spherical(3), chain(3, 3, 3)).elements().length, 120)
  assert.equal(simplex(spherical(3), chain(4, 3, 3)).elements().length, 384)
  assert.equal(simplex(spherical(3), chain(3, 4, 3)).elements().length, 1152)
  assert.equal(simplex(spherical(3), chain(5, 3, 3)).elements().length, 14400)
})

test('the hyperbolic honeycomb of dodecahedra, five around an edge', () => {
  const group = simplex(hyperbolic(3), chain(5, 3, 5))
  const inradius = -group.space.distanceTo(group.mirrors[0], group.center)
  const pairs = [5, 2, 2, 3, 2, 5].map(m => ({ rank: 2, degrees: [2, m] }))
  const threes = [
    [2, 6, 10],
    [2, 2, 5],
    [2, 2, 5],
    [2, 6, 10],
  ].map(degrees => ({ rank: 3, degrees }))
  assert.deepEqual(lengths(group, 14, inradius), growth([...walls(4), ...pairs, ...threes], 14))
})

test('cubes fill flat space', () => {
  const X = euclidean(3)
  const mirrors = [
    [-0.5, 1, 0, 0],
    [-0.5, -1, 0, 0],
    [-0.5, 0, 1, 0],
    [-0.5, 0, -1, 0],
    [-0.5, 0, 0, 1],
    [-0.5, 0, 0, -1],
  ]
  let expected = 0
  for (let x = -4; x <= 4; x++)
    for (let y = -4; y <= 4; y++)
      for (let z = -4; z <= 4; z++) if (x * x + y * y + z * z <= 14.5) expected++
  assert.equal(reflectionGroup(X, mirrors).elements({ within: Math.sqrt(14.5) }).length, expected)
})

test('what cannot tile is refused', () => {
  assert.throws(() => reflectionPolygon([2, 3]), /three angles/)
  assert.throws(() => reflectionPolygon([2, 3, 6.5]), /whole numbers/)
  assert.throws(() => reflectionPolygon([1, 3, 7]), /whole numbers/)
  const E = euclidean(2)
  const at = degrees =>
    E.mirror(E.point([0, 0]), [
      0,
      Math.cos((degrees * Math.PI) / 180),
      Math.sin((degrees * Math.PI) / 180),
    ])
  assert.throws(() => reflectionGroup(E, [at(0), at(50)], E.point([1, 1])), /not 180° divided/)
  assert.throws(() => reflectionGroup(E, [at(0)]), /lies on mirror 0/)
  assert.throws(() => reflectionPolygon([2, 3, 7]).elements(), /infinite/)
  assert.throws(
    () => reflectionPolygon([2, 3, 7]).elements({ within: 5, limit: 50 }),
    /More than 50/,
  )
})
