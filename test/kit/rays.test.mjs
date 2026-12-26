import assert from 'node:assert/strict'
import test from 'node:test'
import { formula, scalar, space } from 'kit/math/functions'
import {
  absorb,
  ball,
  box,
  clear,
  diffuse,
  facet,
  firstHit,
  fresnel,
  glass,
  implicitSolid,
  march,
  matte,
  mirror,
  pointAt,
  ray,
  reflect,
  refract,
  scatter,
  seeded,
  trace,
  wall,
} from 'kit/math/rays'

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const minus = (a, b) => a.map((x, i) => x - b[i])
const length = a => Math.hypot(...a)
const near = (a, b, tolerance = 1e-12) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b} within ${tolerance}`)
const nearPoint = (p, q, tolerance = 1e-12) => near(length(minus(p, q)), 0, tolerance)
const up = [0, 0, 1]
/** A unit vector coming down onto the plane z = 0 at angle a from the normal. */
const down = a => [Math.sin(a), 0, -Math.cos(a)]
function sphere(random) {
  const z = 2 * random() - 1,
    a = 2 * Math.PI * random(),
    r = Math.sqrt(1 - z * z)
  return [r * Math.cos(a), r * Math.sin(a), z]
}
const mean = (n, sample) => Array.from({ length: n }, sample).reduce((a, b) => a + b) / n

const xyz = space('position', 3)
const sphereFormula = r =>
  scalar(xyz, (x, y, z) =>
    x
      .square()
      .add(y.square())
      .add(z.square())
      .sub(r * r),
  )
const everywhere = box([-20, -20, -20], [20, 20, 20])

test('rays meet balls, walls and boxes where geometry says', () => {
  const b = ball([1, 2, 3], 2)
  const hit = b.meet(ray([1, 2, 10], [0, 0, -3]))
  near(hit.distance, 5)
  nearPoint(hit.normal, up)
  assert.equal(hit.entering, true)
  assert.equal(b.meet(ray([1, 2, 10], up)), undefined)
  assert.equal(b.meet(ray([3, 2, 10], [0, 0, -1])), undefined, 'touching is not crossing')
  const out = b.meet(ray([1, 2, 3], [1, 1, 0]))
  near(out.distance, 2)
  assert.equal(out.entering, false)

  const w = wall([0, 0, 1], [0, 0, 5])
  near(w.meet(ray([0, 0, 3], [1, 0, -1])).distance, 2 * Math.SQRT2)
  assert.equal(w.meet(ray([0, 0, 3], [1, 0, 0])), undefined)
  assert.equal(w.meet(ray([0, 0, 0], up)).entering, false)

  const room = box([0, 0, 0], [1, 2, 3])
  near(room.meet(ray([0.5, 1, 1], [0, 1, 0])).distance, 1)
  near(room.meet(ray([-1, 1, 1], [1, 0, 0])).distance, 1)
  nearPoint(room.meet(ray([-1, 1, 1], [1, 0, 0])).normal, [-1, 0, 0])
  assert.equal(room.meet(ray([-1, 5, 1], [1, 0, 0])), undefined)
  near(room.distance([2, 4, 1]), Math.sqrt(5))
  near(room.distance([0.4, 1, 1]), -0.4)
})

test('a ray that skims a box does not cross it', () => {
  const block = box([-1, -1, -1], [1, 1, 1])
  assert.equal(block.meet(ray([-5, 1, 0], [1, 0, 0])), undefined, 'along a face')
  assert.equal(block.meet(ray([-5, 1, 1], [1, 0, 0])), undefined, 'along an edge')
  near(block.meet(ray([-5, 1 - 1e-9, 0], [1, 0, 0])).distance, 4)
  // Leaving the face x = 1 from just below it, close to the edge y = -1.
  const leaving = { point: [1 - 1e-15, -1 + 1e-7, 0], direction: [1e-10, 1, 0] }
  assert.equal(block.meet(leaving, false), undefined)
})

test('a box agrees with its six walls, and an implicit sphere with a ball', () => {
  const random = seeded(3)
  const corner = [1, 2, 1.5]
  const room = box(
    corner.map(x => -x),
    corner,
  )
  const walls = [0, 1, 2].flatMap(i =>
    [-1, 1].map(s => {
      const n = [0, 0, 0]
      n[i] = s
      return wall(
        n.map(x => x * corner[i]),
        n,
      )
    }),
  )
  const implicit = implicitSolid(sphereFormula(1.7), { within: everywhere, step: 3 })
  const exact = ball([0, 0, 0], 1.7)
  let hits = 0
  for (let k = 0; k < 3000; k++) {
    const r = ray(
      sphere(random).map(x => 4 * random() * x),
      sphere(random),
    )
    // The first point of the line in all six half-spaces, by trying each wall.
    const inBox = p => walls.every(w => w.distance(p) < 1e-9)
    const crossings = walls
      .map(w => -w.distance(r.point) / (w.distance(pointAt(r, 1)) - w.distance(r.point)))
      .filter(t => t > 0 && inBox(pointAt(r, t)))
      .sort((a, b) => a - b)
    const found = room.meet(r)
    assert.equal(found === undefined, crossings.length === 0)
    if (found) near(found.distance, crossings[0], 1e-10)

    const a = implicit.meet(r),
      b = exact.meet(r)
    assert.equal(a === undefined, b === undefined)
    if (!a) continue
    hits++
    near(a.distance, b.distance, 1e-9)
    nearPoint(a.normal, b.normal, 1e-9)
    assert.equal(a.entering, b.entering)
  }
  assert.ok(hits > 500)
})

test('a torus is met at the first root of its quartic', () => {
  const R = 2,
    r = 0.5
  const torus = scalar(xyz, (x, y, z) => {
    const s = x
      .square()
      .add(y.square())
      .add(z.square())
      .add(R * R - r * r)
    return s.square().sub(
      x
        .square()
        .add(y.square())
        .mul(4 * R * R),
    )
  })
  const shape = implicitSolid(torus, { within: ball([0, 0, 0], 3), step: 0.05 })
  const depth = ([x, y, z]) => Math.hypot(Math.hypot(x, y) - R, z) - r
  const random = seeded(8)
  let hits = 0
  for (let k = 0; k < 400; k++) {
    const start = sphere(random).map(x => 6 * x)
    const aim = ray(
      start,
      minus(
        sphere(random).map(x => 2.4 * x),
        start,
      ),
    )
    const found = shape.meet(aim)
    // The distance to a torus is known, so marching gives an independent answer.
    const marched = march(depth, aim, { reach: 12, tolerance: 1e-11, maxSteps: 100000 })
    assert.equal(found === undefined, marched.end === 'left')
    if (!found) continue
    hits++
    near(found.distance, marched.distance, 1e-8)
    // Go on through the solid and out again.
    const inside = ray(pointAt(aim, found.distance), aim.direction)
    const out = shape.meet(inside, true)
    assert.equal(out.entering, false)
    near(depth(pointAt(inside, out.distance)), 0, 1e-10)
    assert.ok(depth(pointAt(inside, out.distance / 2)) < 0)
  }
  assert.ok(hits > 100)
})

test('a grazing chord between two samples is still found', () => {
  // A chord of length 0.02 across the unit sphere, with samples 3 apart.
  const height = Math.sqrt(1 - 0.01 ** 2)
  const shape = implicitSolid(sphereFormula(1), { within: everywhere, step: 3 })
  const r = ray([-5, height, 0], [1, 0, 0])
  near(shape.meet(r).distance, 4.99, 1e-10)
  near(shape.meet(ray(pointAt(r, shape.meet(r).distance), r.direction), true).distance, 0.02, 1e-10)
})

test('a turn exactly at a sample does not hide a crossing', () => {
  // Along the x axis F = x⁴ - x² + 1/5 has its maximum at the start and dips
  // below zero once before x = 1.
  const F = scalar(xyz, x => x.square().square().sub(x.square()).add(0.2))
  const first = Math.sqrt((1 - Math.sqrt(0.2)) / 2)
  const shape = implicitSolid(F, { within: ball([0, 0, 0], 1), step: 1 })
  near(shape.meet(ray([0, 0, 0], [1, 0, 0])).distance, first)
  near(shape.meet(ray([1, 0, 0], [-1, 0, 0])).distance, 1 - Math.sqrt((1 + Math.sqrt(0.2)) / 2))
  // The same dip between two samples that are both maxima.
  const wave = implicitSolid(
    scalar(xyz, x =>
      x
        .mul(2 * Math.PI)
        .cos()
        .add(0.5),
    ),
    { within: box([-1, -1, -1], [1, 1, 1]), step: 1 },
  )
  near(wave.meet(ray([0, 0, 0], [1, 0, 0])).distance, 1 / 3)
})

test('a ray that starts on a surface does not meet it again at once', () => {
  const random = seeded(5)
  const shapes = [
    [ball([1, 0, 0], 1.3), n => [1 + 1.3 * n[0], 1.3 * n[1], 1.3 * n[2]]],
    [
      implicitSolid(sphereFormula(1.3), { within: everywhere, step: 0.4 }),
      n => n.map(x => 1.3 * x),
    ],
  ]
  for (const [shape, place] of shapes)
    for (let k = 0; k < 1000; k++) {
      const n = sphere(random)
      const d = sphere(random)
      const found = shape.meet(ray(place(n), d))
      if (dot(d, n) > 0) assert.equal(found, undefined)
      else near(found.distance, -2 * 1.3 * dot(d, n), 1e-9)
    }
  assert.equal(wall([0, 0, 0.1], up).meet(ray([3, 1, 0.1], [1, 0, 0.001])), undefined)
  const room = box([0, 0, 0], [1, 1, 1])
  near(room.meet(ray([0, 0.5, 0.5], [1, 0, 0])).distance, 1)
  assert.equal(room.meet(ray([0, 0.5, 0.5], [-1, 0, 0])), undefined)
})

test('a caller who knows the side is believed at the surface, whatever the rounding', () => {
  const n = [0.6, 0, 0.8]
  const implicit = implicitSolid(sphereFormula(1), { within: everywhere, step: 0.5 })
  for (const s of [1 - 2e-16, 1, 1 + 4e-16]) {
    const p = n.map(x => s * x)
    for (const shape of [ball([0, 0, 0], 1), implicit, wall(n, n)]) {
      const inward = ray(
        p,
        n.map(x => -x),
      )
      const { distance } = shape.meet(inward, false)
      assert.ok(distance >= 0 && distance < 1e-15, `distance ${distance}`)
      assert.equal(shape.meet(ray(p, n), false), undefined)
    }
    near(ball([0, 0, 0], 1).meet(ray(p, n), true).distance, 0, 1e-15)
    // Along a face, from a point that may be just beyond it.
    const slide = box([-1, -1, -1], [1, 1, 1]).meet(ray([s, 0, 0], [0, 1, 0]), true)
    near(slide.distance, 1)
  }
})

test('reflection keeps speed and tangential direction, and undoes itself', () => {
  const random = seeded(1)
  for (let k = 0; k < 200; k++) {
    const n = sphere(random),
      d = sphere(random)
    const r = reflect(d, n)
    near(length(r), 1)
    near(dot(r, n), -dot(d, n))
    nearPoint(reflect(r, n), d)
  }
})

test("Snell's law holds both ways, and stops at the critical angle", () => {
  // World's own example: 30 degrees inside glass leaves at 48.59 degrees.
  const out = refract(down(Math.PI / 6), up, 1.5, 1)
  near((Math.asin(out[0]) * 180) / Math.PI, 48.59037789, 1e-7)
  for (const [from, to] of [
    [1, 1.5],
    [1.5, 1],
    [1.33, 2.4],
  ])
    for (const a of [0, 0.2, 0.6, 1.1, 1.5]) {
      const d = down(a)
      const t = refract(d, up, from, to)
      const critical = from > to ? Math.asin(to / from) : Infinity
      assert.equal(t === undefined, a > critical)
      if (!t) continue
      near(from * Math.sin(a), to * t[0])
      near(length(t), 1)
      nearPoint(refract(d, [0, 0, -1], from, to), t)
      // Send it back the way it came.
      nearPoint(
        refract(
          t.map(x => -x),
          up,
          to,
          from,
        ),
        d.map(x => -x),
        1e-9,
      )
      near(fresnel(d, up, from, to), fresnel(t, up, to, from), 1e-12)
    }
})

test('the Fresnel share takes its known values', () => {
  near(fresnel(down(0), up, 1, 1.5), 0.04)
  near(fresnel(down(0), up, 1.5, 1), 0.04)
  assert.equal(fresnel(down(0.8), up, 1.5, 1), 1)
  assert.equal(fresnel(down(0.8), up, 1, 1), 0)
  // At Brewster's angle one polarization vanishes and the other is ((n²-1)/(n²+1))².
  near(fresnel(down(Math.atan(1.5)), up, 1, 1.5), ((1.5 ** 2 - 1) / (1.5 ** 2 + 1)) ** 2 / 2)
  // The diffuse average for index 1.5 is 0.0918 (Judd 1942).
  const n = 20000
  const average =
    Array.from({ length: n }, (_, i) =>
      fresnel(down(Math.acos(Math.sqrt((i + 0.5) / n))), up, 1, 1.5),
    ).reduce((a, b) => a + b) / n
  near(average, 0.0918, 1e-4)
})

test('glass reflects the Fresnel share of many rays', () => {
  const random = seeded(12)
  for (const [a, index] of [
    [0, 1.5],
    [1.3, 1.5],
    [0.5, 1 / 1.5],
  ]) {
    const law = glass(index)
    const n = 100000
    const share = mean(n, () =>
      law({ point: [0, 0, 0], direction: down(a), normal: up, entering: true }, random)[2] > 0
        ? 1
        : 0,
    )
    const expected = fresnel(down(a), up, 1, index)
    near(share, expected, 4 * Math.sqrt((expected * (1 - expected)) / n) + 1e-9)
  }
})

test('a seed fixes the stream, and the stream is uniform', () => {
  const take = seed => {
    const r = seeded(seed)
    return Array.from({ length: 20 }, r)
  }
  assert.deepEqual(take(7), take(7))
  assert.notDeepEqual(take(7), take(8))
  const bins = new Array(100).fill(0)
  const r = seeded(4)
  for (let i = 0; i < 100000; i++) bins[Math.floor(100 * r())]++
  const chi = bins.reduce((s, x) => s + (x - 1000) ** 2 / 1000, 0)
  assert.ok(chi > 60 && chi < 150, `chi squared ${chi} on 99 degrees of freedom`)
  // The first numbers of successive seeds, which a scene uses one per path.
  near(
    mean(20000, (_, i) => seeded(i)()),
    0.5,
    0.01,
  )
})

test('different seeds give unrelated streams', () => {
  assert.notEqual(seeded(0)(), seeded(2 ** 32)())
  assert.notEqual(seeded(-1)(), seeded(2 ** 32 - 1)())
  const n = 20000
  const covariance = mean(n, (_, k) => (seeded(k)() - 0.5) * (seeded(k + 1)() - 0.5))
  near(12 * covariance, 0, 4 / Math.sqrt(n))
})

test('diffuse light follows the cosine law', () => {
  const random = seeded(2)
  const n = [0.6, 0, 0.8]
  const cosines = Array.from({ length: 100000 }, () => dot(diffuse(n, random), n))
  assert.ok(cosines.every(c => c >= 0))
  near(
    mean(1e5, (_, i) => cosines[i]),
    2 / 3,
    0.004,
  )
  near(
    mean(1e5, (_, i) => cosines[i] ** 2),
    1 / 2,
    0.004,
  )
})

test('roughness is the median slope of the facets', () => {
  const random = seeded(6)
  for (const roughness of [0.1, 0.5, 2]) {
    const slopes = Array.from({ length: 40000 }, () => {
      const m = facet(down(0), up, roughness, random)
      return Math.hypot(m[0], m[1]) / m[2]
    }).sort((a, b) => a - b)
    near(slopes[20000] / roughness, 1, 0.03)
  }
  nearPoint(facet(down(1), up, 0, random), up)
})

test('a slanted ray sees facets by their projected area', () => {
  const roughness = 0.7,
    a = 1.2
  const toward = down(a).map(x => -x)
  // Integrate over slopes s, where a facet covers unit area on the plane and
  // shows area toward·(n + s) to the ray.
  let total = 0,
    tilt = 0,
    height = 0
  const N = 1000
  for (let i = 0; i < N; i++)
    for (let j = 0; j < 200; j++) {
      const u = (i + 0.5) / N,
        turn = (2 * Math.PI * (j + 0.5)) / 200
      const s = roughness * Math.sqrt(u / (1 - u))
      const v = [s * Math.cos(turn), s * Math.sin(turn), 1]
      const seen = Math.max(0, dot(toward, v))
      total += seen
      tilt += (seen * v[0]) / length(v)
      height += seen / length(v)
    }
  const random = seeded(9)
  const n = 100000
  const facets = Array.from({ length: n }, () => facet(down(a), up, roughness, random))
  near(
    mean(n, (_, i) => facets[i][0]),
    tilt / total,
    0.012,
  )
  near(
    mean(n, (_, i) => facets[i][2]),
    height / total,
    0.012,
  )
})

test('rough surfaces never send light the wrong way, even at grazing angles', () => {
  const random = seeded(10)
  for (const roughness of [0.01, 0.3, 1, 3])
    for (const a of [0, 1, 1.57, Math.PI / 2 - 1e-12]) {
      const arrival = { point: [0, 0, 0], direction: down(a), normal: up, entering: true }
      for (let k = 0; k < 2000; k++) {
        assert.ok(mirror(roughness)(arrival, random)[2] >= 0)
        near(length(glass(1.5, roughness)(arrival, random)), 1)
      }
    }
})

test('scattering has the stated mean cosine', () => {
  const random = seeded(11)
  const d = [0, 0.6, 0.8]
  for (const g of [-0.8, 0, 1e-9, 0.3, 0.95])
    near(
      mean(1e5, () => dot(scatter(d, g, random), d)),
      g,
      0.008,
    )
})

test('the measured mean free path is the stated one', () => {
  const random = seeded(13)
  const fog = {
    shape: ball([0, 0, 0], 1e6),
    surface: absorb,
    medium: { meanFreePath: 0.05, forward: 0.5 },
  }
  const { points, end } = trace([fog], ray([0, 0, 0], up), { bounces: 50000, random })
  assert.equal(end, 'bounces')
  near(mean(50000, (_, i) => length(minus(points[i + 1], points[i]))) / 0.05, 1, 0.02)
})

test('overlapping media add their rates', () => {
  const layer = (meanFreePath, forward) => ({
    shape: ball([0, 0, 0], 1e6),
    surface: absorb,
    medium: { meanFreePath, forward },
  })
  const { points } = trace([layer(1, 0), layer(1 / 3, 0)], ray([0, 0, 0], up), {
    bounces: 40000,
    random: seeded(16),
  })
  near(
    mean(40000, (_, i) => length(minus(points[i + 1], points[i]))),
    1 / 4,
    0.006,
  )
})

test('light spends 4V/S inside a cloudy ball, whatever the cloud', () => {
  // S. Blanco and R. Fournier, Europhysics Letters 61 (2003): for diffuse light
  // coming in evenly, the mean length of the walk does not depend on the medium.
  const random = seeded(14)
  const n = 20000
  for (const medium of [
    undefined,
    { meanFreePath: 0.3, forward: 0 },
    { meanFreePath: 0.1, forward: 0.8 },
  ]) {
    const cloud = { shape: ball([0, 0, 0], 1), surface: clear, ...(medium && { medium }) }
    const walk = mean(n, () => {
      const p = sphere(random)
      const { points, end } = trace(
        [cloud],
        ray(
          p,
          diffuse(
            p.map(x => -x),
            random,
          ),
        ),
        { bounces: 100000, random },
      )
      assert.equal(end, 'left')
      return points.slice(1).reduce((sum, q, i) => sum + length(minus(q, points[i])), 0)
    })
    near(walk, 4 / 3, 0.05)
  }
})

test('a ball lens focuses at nR/2(n-1) from its center', () => {
  const index = 1.5,
    R = 2
  const F = (index * R) / (2 * (index - 1))
  const lens = { shape: ball([0, 0, 0], R), surface: glass(index) }
  const focus = h => {
    const { points, direction } = trace([lens], ray([h, 0, 10], [0, 0, -1]), {
      bounces: 2,
      random: () => 0.999,
    })
    const [x, , z] = points.at(-1)
    return -(z - (x * direction[2]) / direction[0])
  }
  near(focus(1e-4), F, 1e-6)
  // The error is of second order in the height.
  near((F - focus(0.02)) / (F - focus(0.01)), 4, 0.01)
})

test('a ball bends light by exact angles, through it and in a rainbow', () => {
  const n = 1.5
  const refracted = ({ direction, normal, entering }) =>
    entering ? refract(direction, normal, 1, n) : refract(direction, normal, n, 1)
  for (const h of [0.01, 0.4, 0.9, 0.999]) {
    const i = Math.asin(h),
      r = Math.asin(h / n)
    const { direction } = trace(
      [{ shape: ball([0, 0, 0], 1), surface: refracted }],
      ray([-3, h, 0], [1, 0, 0]),
      { bounces: 5 },
    )
    near(Math.atan2(-direction[1], direction[0]), 2 * (i - r))
    // One reflection inside turns the light by π + 2i - 4r, as Descartes found.
    let arrivals = 0
    const drop = arrival =>
      arrivals++ === 1 ? reflect(arrival.direction, arrival.normal) : refracted(arrival)
    const bow = trace([{ shape: ball([0, 0, 0], 1), surface: drop }], ray([-3, h, 0], [1, 0, 0]), {
      bounces: 5,
    })
    near(bow.direction[0], Math.cos(Math.PI + 2 * i - 4 * r))
  }
})

test('light knows which nested and overlapping balls it is in', () => {
  const log = []
  const body = (name, x, radius) => ({
    shape: ball([x, 0, 0], radius),
    surface: ({ direction, entering }) => {
      log.push(name + (entering ? '+' : '-'))
      return direction
    },
  })
  const scene = [body('A', 0, 1), body('B', 0.8, 1), body('C', 0, 0.3), body('A2', 0, 1)]
  const order = start => {
    log.length = 0
    trace(scene, start, { bounces: 50 })
    return log.join(' ')
  }
  assert.equal(order(ray([-5, 0, 0], [1, 0, 0])), 'A+ A2+ C+ B+ C- A- A2- B-')
  assert.equal(order(ray([0, 0, 0], [1, 0, 0])), 'C- A- A2- B-')
  assert.equal(order(ray([-1, 0, 0], [-1, 0, 0])), '')
})

test('light retraces its path', () => {
  const random = seeded(15)
  const scene = [
    { shape: box([-5, -5, -5], [5, 5, 5]), surface: mirror() },
    { shape: ball([-2, -3, -2], 2), surface: mirror() },
  ]
  for (let k = 0; k < 50; k++) {
    const there = trace(scene, ray([0, 0, 4.8], sphere(random)), { bounces: 5 })
    // The last bounce has already turned the ray, so go back from the one before.
    const back = trace(scene, ray(there.points[5], minus(there.points[4], there.points[5])), {
      bounces: 5,
    })
    for (let i = 0; i < 5; i++) nearPoint(back.points[i], there.points[5 - i], 1e-7)
  }
})

test('a billiard in an ellipse keeps its caustic for ten thousand bounces', () => {
  const a = 2,
    b = 1,
    c = Math.sqrt(a * a - b * b)
  const table = scalar(xyz, (x, y) => x.div(a).square().add(y.div(b).square()).sub(1))
  const edge = { shape: implicitSolid(table, { within: everywhere, step: 1 }), surface: mirror() }
  // The product of the angular momenta about the foci is conserved. It is
  // positive for a caustic ellipse and negative for a hyperbola.
  const invariant = (p, d) => ((p[0] - c) * d[1] - p[1] * d[0]) * ((p[0] + c) * d[1] - p[1] * d[0])
  for (const [start, angle] of [
    [[0.3, 0.2, 0], 0.7],
    [[1.9, 0, 0], 1.4],
    [[1.999999, 0, 0], 1.5707],
  ]) {
    const direction = [Math.cos(angle), Math.sin(angle), 0]
    const { points, end } = trace([edge], ray(start, direction), { bounces: 10000 })
    assert.equal(end, 'bounces')
    const expected = invariant(start, direction)
    let worst = 0
    for (let i = 1; i < points.length; i++) {
      const d = minus(points[i], points[i - 1])
      worst = Math.max(
        worst,
        Math.abs(
          invariant(
            points[i],
            d.map(x => x / length(d)),
          ) - expected,
        ),
      )
      near((points[i][0] / a) ** 2 + (points[i][1] / b) ** 2, 1, 1e-13)
    }
    assert.ok(worst < 1e-10, `invariant drifts by ${worst}`)
  }
})

test('nothing leaks out of a mirrored room, even through its corners', () => {
  const room = { shape: box([-5, -5, -5], [5, 5, 5]), surface: mirror() }
  const planes = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ].map(n => ({
    shape: wall(
      n.map(x => -5 * x),
      n,
    ),
    surface: mirror(),
  }))
  const balls = [
    [[-1, -4, 3], 1],
    [[3, -3.5, 0], 1.5],
    [[-2, -3, -2], 2],
  ].map(([center, radius]) => ({ shape: ball(center, radius), surface: mirror() }))
  const starts = [
    ray([0, 0, 0], [1, 1, 1]),
    ray([1, 0, 0], [0, 1, 1]),
    ray([0, 0, 4.8], [-0.03, -0.1, -0.4]),
  ]
  for (const shell of [[room], planes])
    for (const start of starts)
      for (const inside of [[], balls]) {
        const { points, end } = trace([...shell, ...inside], start, { bounces: 20000 })
        assert.equal(end, 'bounces')
        assert.ok(points.every(p => p.every(x => Math.abs(x) < 5 + 1e-9)))
      }
  // Three mirrors at right angles send light straight back.
  const { direction } = trace(planes, ray([0.1, 0.2, 0.3], [1, 1.1, 1.2]), { bounces: 3 })
  nearPoint(direction, ray([0, 0, 0], [-1, -1.1, -1.2]).direction)
})

test('light that skims the inside of a mirrored ball stays inside', () => {
  const random = seeded(17)
  const implicit = implicitSolid(sphereFormula(1), { within: everywhere, step: 0.5 })
  for (const shape of [ball([0, 0, 0], 1), implicit])
    for (const surface of [mirror(), glass(1.5)])
      for (const angle of [1e-6, 1e-8, 1e-9, 1e-12])
        for (let k = 0; k < 40; k++) {
          const a = 2 * Math.PI * random()
          const outward = [Math.cos(a), Math.sin(a), 0],
            along = [-Math.sin(a), Math.cos(a), 0]
          const aim = ray(
            outward,
            along.map((x, i) => x - angle * outward[i]),
          )
          assert.equal(trace([{ shape, surface }], aim, { bounces: 100, random }).end, 'bounces')
        }
})

test('light from far away bounces off an implicit mirror, not into it', () => {
  // After a flight of 10⁸ the point of the bounce is known to about 10⁻⁸.
  const mirrored = {
    shape: implicitSolid(sphereFormula(1), { within: ball([0, 0, 0], 1.5), step: 0.5 }),
    surface: mirror(),
  }
  const random = seeded(18)
  for (const far of [1e2, 1e6, 1e8])
    for (let k = 0; k < 100; k++) {
      const aim = ray([-far, 1.2 * random() - 0.6, 1.2 * random() - 0.6], [1, 0, 0])
      const { points, end } = trace([mirrored], aim, { bounces: 5 })
      assert.equal(end, 'left')
      assert.equal(points.length, 2)
    }
})

test('a path says how it ended', () => {
  const lamp = { shape: ball([0, 0, 5], 1), surface: absorb }
  const pane = { shape: ball([0, 0, 0], 1), surface: clear }
  const found = trace([pane, lamp], ray([0, 0, -5], up), { bounces: 10 })
  assert.equal(found.end, 'absorbed')
  assert.equal(found.absorbedBy, lamp)
  assert.deepEqual(
    found.points.map(p => p[2]),
    [-5, -1, 1, 4],
  )
  assert.equal(trace([pane], ray([0, 0, -5], up), { bounces: 10 }).end, 'left')
  assert.deepEqual(trace([pane], ray([0, 0, 5], up), { bounces: 10 }).points, [[0, 0, 5]])
  assert.equal(firstHit([pane, lamp], ray([0, 0, 2], up)).body, lamp)
  assert.throws(
    () => trace([{ ...pane, surface: matte }], ray([0, 0, -5], up), { bounces: 3 }),
    /seeded/,
  )
})

test('marching takes safe steps to the same place', () => {
  const b = ball([0.4, 0, 6], 1),
    w = wall([0, 0, 10], [0, 0, -1])
  const distance = p => Math.min(b.distance(p), w.distance(p))
  for (const d of [
    [0, 0, 1],
    [0.3, 0.1, 1],
  ]) {
    const r = ray([0, 0, 0], d)
    const { steps, distance: t, end } = march(distance, r, { reach: 50, tolerance: 1e-10 })
    assert.equal(end, 'met')
    near(t, firstHit([{ shape: b }, { shape: w }], r).distance, 1e-9)
    for (let i = 1; i < steps.length; i++)
      near(length(minus(steps[i].point, steps[i - 1].point)), steps[i - 1].radius)
  }
  const away = march(distance, ray([0, 0, 0], [0, 0, -1]), { reach: 50 })
  assert.equal(away.end, 'left')
  assert.ok(away.steps.every(({ point }) => point[2] >= -50))
  assert.equal(
    march(w.distance, ray([0, 0, 9.999], [1, 0, 0]), { reach: 50, maxSteps: 100 }).end,
    'tooManySteps',
  )
  assert.throws(() => march(distance, ray([0, 0, 11], up), { reach: 5 }), /outside/)
})

test('the laws refuse vectors that are not unit', () => {
  const long = [0, 0, 2],
    random = seeded(1)
  for (const law of [
    reflect,
    (d, n) => refract(d, n, 1, 1.5),
    (d, n) => fresnel(d, n, 1, 1.5),
    (d, n) => facet(d, n, 0.1, random),
  ]) {
    assert.throws(() => law(down(1), long), /unit/)
    assert.throws(() => law(long, up), /unit/)
  }
  assert.throws(() => diffuse(long, random), /unit/)
  assert.throws(() => scatter(long, 0.5, random), /unit/)
})

test('bad input throws', () => {
  assert.throws(() => ray([0, 0, 0], [0, 0, 0]), RangeError)
  assert.throws(() => ray([0, NaN, 0], up), RangeError)
  assert.throws(() => ball([0, 0, 0], -1), RangeError)
  assert.throws(() => box([0, 0, 0], [1, 0, 1]), RangeError)
  assert.throws(() => ball([0, 0, 0], 1).meet({ point: [0, 0, 5], direction: [0, 0, -2] }), /unit/)
  assert.throws(() => refract(down(1), up, 1, 0), RangeError)
  assert.throws(() => scatter(up, 1, Math.random), RangeError)
  assert.throws(() => facet(down(1), up, -1, Math.random), RangeError)
  assert.throws(() => seeded(0.5), RangeError)
  assert.throws(
    () =>
      implicitSolid(
        formula(xyz, xyz, (x, y, z) => [x, y, z]),
        { within: everywhere, step: 1 },
      ),
    TypeError,
  )
  assert.throws(() => trace([], ray([0, 0, 0], up), { bounces: -1 }), RangeError)
  for (const meanFreePath of [0, Infinity, NaN]) {
    const sea = { shape: wall([0, 0, 0], up), surface: clear, medium: { meanFreePath, forward: 0 } }
    assert.throws(
      () => trace([sea], ray([0, 0, 1], [0, 0, -1]), { bounces: 3, random: seeded(1) }),
      /mean free path/,
    )
  }
})
