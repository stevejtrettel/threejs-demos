import assert from 'node:assert/strict'
import test from 'node:test'
import { distance, dot } from 'kit/math'
import {
  euclidean,
  hyperbolic,
  poincare,
  reflectionGroup,
  reflectionPolygon,
  reflectionTetrahedron,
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

test('the symmetry groups of the regular solids in four dimensions', () => {
  assert.equal(reflectionTetrahedron([3, 3, 3]).elements().length, 120)
  assert.equal(reflectionTetrahedron([4, 3, 3]).elements().length, 384)
  assert.equal(reflectionTetrahedron([3, 4, 3]).elements().length, 1152)
  assert.equal(reflectionTetrahedron([5, 3, 3]).elements().length, 14400)
  assert.equal(reflectionTetrahedron([2, 2, 2]).elements().length, 16)
  // One node joined to three others: the group D₄.
  assert.equal(reflectionTetrahedron([3, 3, 2, 2, 3]).elements().length, 192)
})

test('the vertices, edges, faces and cells of a regular solid in four dimensions', () => {
  for (const [orders, counts] of [
    [
      [3, 3, 3],
      [5, 10, 10, 5],
    ],
    [
      [4, 3, 3],
      [16, 32, 24, 8],
    ],
    [
      [3, 4, 3],
      [24, 96, 96, 24],
    ],
    [
      [5, 3, 3],
      [600, 1200, 720, 120],
    ],
  ]) {
    const { corners, orbit } = reflectionTetrahedron(orders)
    assert.deepEqual(
      corners.map(corner => orbit(corner).length),
      counts,
      orders.join(),
    )
  }
})

const pairOrders = ([a, b, c, d = 2, e = 2, f = 2]) => [a, b, c, d, e, f]

test('a tetrahedron has the angles it was asked for, an inscribed sphere and its corners', () => {
  const compact = [
    [5, 3, 4],
    [4, 3, 5],
    [5, 3, 5],
    [3, 5, 3],
    [3, 3, 2, 2, 5],
    [4, 3, 3, 2, 2, 3],
    [5, 3, 5, 2, 2, 3],
  ]
  for (const orders of [...compact, [3, 3, 5], [4, 3, 4], [5, 3, 6], [3, 4, 4]]) {
    const { space, mirrors, corners, center } = reflectionTetrahedron(orders)
    const k = space.curvature
    if (compact.includes(orders)) assert.equal(k, -1)
    const wanted = pairOrders(orders)
    ;[
      [0, 1],
      [1, 2],
      [2, 3],
      [0, 2],
      [1, 3],
      [0, 3],
    ].forEach(([i, j], pair) => {
      const [a, b] = [mirrors[i], mirrors[j]]
      near(dot(a, b) + (k - 1) * a[0] * b[0], -Math.cos(Math.PI / wanted[pair]))
    })
    for (const mirror of mirrors)
      near(space.distanceTo(mirror, center), space.distanceTo(mirrors[0], center))
    corners.forEach((corner, i) => {
      if (!corner) return
      mirrors.forEach((mirror, j) => {
        const d = space.distanceTo(mirror, corner)
        if (i === j) assert.ok(d < -0.1)
        else near(d, 0, 1e-9)
      })
    })
  }
  assert.equal(reflectionTetrahedron([4, 3, 4]).space.curvature, 0)
  // Hexagonal tilings at a corner put it at infinity.
  assert.deepEqual(
    reflectionTetrahedron([5, 3, 6]).corners.map(c => c === null),
    [true, false, false, false],
  )
  assert.deepEqual(
    reflectionTetrahedron([6, 3, 3]).corners.map(c => c === null),
    [false, false, false, true],
  )
})

test('the edges of regular solids and honeycombs have their known lengths', () => {
  // Coxeter, Regular Polytopes: half an edge φ has cosine, or hyperbolic cosine,
  // cos(π/p) sin(π/r) / √(sin²(π/r) - cos²(π/q)). For the 5-cell cos 2φ = -1/4.
  const { sin, cos, cosh, sqrt, PI } = Math
  const half = (p, q, r) => (cos(PI / p) * sin(PI / r)) / sqrt(sin(PI / r) ** 2 - cos(PI / q) ** 2)
  near(2 * half(3, 3, 3) ** 2 - 1, -1 / 4)
  for (const orders of [
    [3, 3, 3],
    [5, 3, 3],
    [5, 3, 4],
    [4, 3, 5],
    [5, 3, 5],
    [3, 5, 3],
  ]) {
    const { space, corners } = reflectionTetrahedron(orders)
    const cosine = space.curvature > 0 ? cos : cosh
    near(cosine(space.distance(corners[0], corners[1])), half(...orders))
  }
})

test('hyperbolic honeycombs grow as Steinberg’s formula says', () => {
  for (const [orders, triples] of [
    [
      [5, 3, 5],
      [
        [2, 6, 10],
        [2, 2, 5],
        [2, 2, 5],
        [2, 6, 10],
      ],
    ],
    [
      [5, 3, 4],
      [
        [2, 6, 10],
        [2, 2, 5],
        [2, 2, 4],
        [2, 4, 6],
      ],
    ],
    [
      [5, 3, 6],
      [
        [2, 6, 10],
        [2, 2, 5],
        [2, 2, 6],
      ],
    ], // the fourth corner is infinite
  ]) {
    const group = reflectionTetrahedron(orders)
    const inradius = -group.space.distanceTo(group.mirrors[0], group.center)
    const pairs = pairOrders(orders).map(m => ({ rank: 2, degrees: [2, m] }))
    const threes = triples.map(degrees => ({ rank: 3, degrees }))
    assert.deepEqual(
      lengths(group, 11, inradius),
      growth([...walls(4), ...pairs, ...threes], 11),
      orders.join(),
    )
  }
})

test('an orbit has each image once, wherever the point is', () => {
  const group = reflectionTetrahedron([5, 3, 4])
  const { space, corners, center, orbit, elements } = group
  const all = elements({ within: 2.6 })
  for (const p of [...corners, center]) {
    const images = orbit(p, { within: 1.6 })
    for (const { point, motion } of images) near(distance(space.act(motion, p), point), 0, 1e-9)
    // The same images, found by moving p by every motion and dropping repeats.
    const slow = new Map()
    for (const { motion } of all) {
      const point = space.act(motion, p)
      if (space.distance(center, point) <= 1.6)
        slow.set(point.map(x => Math.round(x * 1e5) + 0).join(), point)
    }
    assert.equal(images.length, slow.size)
  }
  assert.throws(() => orbit(space.point([3, 0, 0]), { within: 1 }), /point of the chamber/)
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
  assert.throws(() => reflectionTetrahedron([3, 3, 7]), /beyond infinity/)
  assert.throws(() => reflectionTetrahedron([3, 6, 2]), /does not bound/)
  assert.throws(() => reflectionTetrahedron([3, 3]), /three to six/)
  assert.throws(
    () => reflectionPolygon([2, 3, 7]).elements({ within: 5, limit: 50 }),
    /More than 50/,
  )
})
