import test from 'node:test'
import assert from 'node:assert/strict'
import { formula, scalar, space } from 'kit/math/functions'
import { triangleMesh } from 'kit/geometry'
import { implicitSurface } from 'kit/math/implicit'
import { equations } from '../../kit/math/implicit/equations.ts'
import { reportOn } from '../../kit/math/implicit/report.ts'
import { tangentFrame } from '../../kit/math/implicit/tangent.ts'
import { compute } from '../../demos/genus-two/model.ts'
import { field as clebschField, gradient as clebschGradient } from '../../demos/clebsch/cubic.ts'

const xyz = space('position', 3)
const sum = terms => terms.reduce((a, b) => a.add(b))
const cube = x => x.square().mul(x)
const ball = radius => scalar(xyz, (...p) => sum(p.map(x => x.square())).sub(radius ** 2))
const close = (a, b, tolerance) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${a} is not within ${tolerance} of ${b}`)

const sphere = ball(1)
const torus = scalar(xyz, (x, y, z) => {
  const ring = x.square().add(y.square()).sqrt()
  return ring
    .sub(1)
    .square()
    .add(z.square())
    .sub(0.45 ** 2)
})

/** Area of flat triangles in any dimension. */
function area({ x, faces }, n = 3) {
  const edge = (i, j) => Array.from({ length: n }, (_, k) => x[n * j + k] - x[n * i + k])
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0)
  let total = 0
  for (let i = 0; i < faces.length; i += 3) {
    const u = edge(faces[i], faces[i + 1])
    const v = edge(faces[i], faces[i + 2])
    total += Math.sqrt(dot(u, u) * dot(v, v) - dot(u, v) ** 2) / 2
  }
  return total
}

const point = (x, i) => Array.from(x.subarray(3 * i, 3 * i + 3))

test('sphere and torus have the right topology and their area converges to second order', () => {
  for (const [F, seed, exact, euler] of [
    [sphere, [1, 0, 0], 4 * Math.PI, 2],
    [torus, [1.45, 0, 0], 1.8 * Math.PI ** 2, 0],
  ]) {
    const errors = [0.2, 0.1].map(spacing => {
      const mesh = implicitSurface(F).grow([seed], { spacing }).mesh()
      assert.ok(mesh.report.clean)
      assert.equal(mesh.report.components, 1)
      assert.equal(mesh.report.euler, euler)
      return exact - area(mesh)
    })
    assert.ok(errors[1] > 0 && errors[1] < 0.35 * errors[0], errors.join())
    assert.ok(errors[1] < 0.004 * exact)
  }
})

test('sphere triangles face outward, their vertices are exact, and the kit mesh accepts them', () => {
  const { x, faces, report } = implicitSurface(sphere)
    .grow([[0, 0, 2]], { spacing: 0.25 })
    .mesh()
  assert.ok(report.clean)
  for (let i = 0; i < x.length / 3; i++) close(Math.hypot(...point(x, i)), 1, 1e-14)
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => point(x, faces[i + k]))
    const u = b.map((v, k) => v - a[k])
    const v = c.map((w, k) => w - a[k])
    const outward =
      (u[1] * v[2] - u[2] * v[1]) * a[0] +
      (u[2] * v[0] - u[0] * v[2]) * a[1] +
      (u[0] * v[1] - u[1] * v[0]) * a[2]
    assert.ok(outward > 0)
  }
  // The deepest point of a triangle is its centre, so the estimate is the true
  // depth 1 - sqrt(1 - r²) up to higher order, with r at most 1.2 spacings.
  assert.ok(report.error > 0 && report.error < ((1.2 * 0.25) ** 2 / 2) * 1.1)
  assert.equal(triangleMesh({ x, faces }).triangles, faces.length / 3)
})

test('curvature is exact on the torus and obeys Gauss–Bonnet on its mesh', () => {
  const surface = implicitSurface(torus)
  const [R, r] = [1, 0.45]
  for (const angle of [0, 0.7, 2, Math.PI]) {
    const { gauss, mean, largest } = surface.curvature([
      0,
      R + r * Math.cos(angle),
      r * Math.sin(angle),
    ])
    const across = Math.cos(angle) / (R + r * Math.cos(angle))
    close(gauss, across / r, 1e-12)
    close(mean, Math.abs(across + 1 / r) / 2, 1e-12)
    close(largest, Math.max(Math.abs(across), 1 / r), 1e-12)
  }
  const integral = (F, seed, spacing) => {
    const s = implicitSurface(F)
    const { x, faces } = s.grow([seed], { spacing }).mesh()
    let total = 0
    for (let i = 0; i < faces.length; i += 3) {
      const corners = faces.slice(i, i + 3)
      const mean = corners.reduce((k, j) => k + s.curvature(point(x, j)).gauss / 3, 0)
      total += mean * area({ x, faces: corners })
    }
    return total
  }
  const [coarse, fine] = [0.2, 0.1].map(spacing => Math.abs(integral(torus, [1.45, 0, 0], spacing)))
  assert.ok(fine < 0.1 && fine < 0.4 * coarse, `${coarse}, ${fine}`)
})

test('Morse theory predicts the genus of the quartic and the sextic, even at coarse spacing', () => {
  const quartic = scalar(xyz, (...p) => sum(p.map(x => x.square().sub(1).square())).sub(1.5))
  const sextic = scalar(xyz, (...p) =>
    sum(p.map(x => cube(x).sub(x.mul(3)).div(2).square())).sub(1.5),
  )
  const seedQ = [Math.sqrt(1 + Math.sqrt(1.5)), 1, 1]
  for (const spacing of [0.4, 0.28, 0.18]) {
    const { report } = implicitSurface(quartic).grow([seedQ], { spacing }).mesh()
    assert.ok(report.clean)
    assert.equal(report.euler, -8)
  }
  const { report } = implicitSurface(sextic)
    .grow([[2.05, Math.sqrt(3), Math.sqrt(3)]], { spacing: 0.3 })
    .mesh()
  assert.ok(report.clean)
  assert.equal(report.euler, -54)
})

const clebsch = scalar(xyz, (x, y, z) => {
  const s = x.add(y).add(z)
  const q = sum([x, y, z].map(t => t.square()))
  const c = sum([x, y, z].map(cube))
  return c
    .mul(270)
    .sub(s.mul(189).add(72).mul(q))
    .add(x.mul(y).mul(z).mul(54))
    .add(s.mul(63).sub(9).mul(s))
    .add(1)
})

test('the clipped Clebsch cubic agrees with the study: genus three, one rim, area 10.54', () => {
  let previous = Infinity
  for (const spacing of [0.12, 0.06]) {
    const mesh = implicitSurface(clebsch, { inside: ball(1.2) })
      .grow([[0, 0, -1 / 3]], { spacing })
      .mesh()
    const { x, report } = mesh
    assert.ok(report.clean)
    assert.equal(report.components, 1)
    assert.equal(report.euler, -5)
    assert.equal(report.rims.length, 1)
    close(area(mesh), 10.54, 0.03)
    assert.ok(report.error < 0.8 * previous)
    previous = report.error
    // The study's own hand-written field, not the formula used for growing.
    for (let i = 0; i < x.length / 3; i++) {
      const p = point(x, i)
      assert.ok(Math.abs(clebschField(...p)) / Math.hypot(...clebschGradient(...p)) < 2e-11)
      assert.ok(Math.hypot(...p) < 1.2 + 1e-10)
    }
    for (const i of report.rims[0]) close(Math.hypot(...point(x, i)), 1.2, 1e-10)
  }
})

test('the genus-two surface gives the period matrix of the study', () => {
  const bend = 0.55
  const F = scalar(xyz, (x, y, z) => {
    const y2 = y.square()
    const A = x.div(1.35).square().add(y.div(0.84).square()).mul(-1).add(1)
    const [B, C] = [0.62, -0.62].map(d =>
      x
        .add(d)
        .square()
        .add(y2)
        .sub(0.31 ** 2),
    )
    const thickness = A.mul(0.32)
      .mul(B.div(B.add(0.34)))
      .mul(C.div(C.add(0.34)))
    return z.sub(x.mul(y).mul(bend)).square().sub(thickness)
  })
  // At this spacing the necks are found only because sharp bends make wide
  // neighbouring charts smaller.
  const coarse = implicitSurface(F)
    .grow([[1.35, 0, 0]], { spacing: 0.2 })
    .mesh().report
  assert.ok(coarse.clean)
  assert.equal(coarse.euler, -2)
  const { x, faces, report } = implicitSurface(F)
    .grow([[1.35, 0, 0]], { spacing: 0.06 })
    .mesh()
  assert.ok(report.clean)
  assert.equal(report.euler, -2)
  // The study's mesh winds the other way, and X changes sign with orientation.
  const { X, Y } = compute(triangleMesh({ x, faces: faces.toReversed() }), bend)
  close(X[0][1], 0.0133, 0.0005)
  close(Y[0][1], 0.0473, 0.0008)
})

test('two equations in four variables give the flat Clifford torus', () => {
  const xyzw = space('four coordinates', 4)
  const F = formula(xyzw, space('two circles', 2), (x, y, z, w) => [
    x.square().add(y.square()).sub(1),
    z.square().add(w.square()).sub(1),
  ])
  const surface = implicitSurface(F)
  const mesh = surface.grow([[1, 0, 1, 0]], { spacing: 0.3 }).mesh()
  assert.ok(mesh.report.clean)
  assert.equal(mesh.report.euler, 0)
  close(area(mesh, 4), 4 * Math.PI ** 2, 0.5)
  const { gauss, mean } = surface.curvature([0.6, 0.8, 0, 1])
  close(gauss, 0, 1e-12)
  close(mean, Math.SQRT1_2, 1e-12)
})

test('the shapes of a pentagon with equal rods form a surface of genus four', () => {
  // The rod from (0, 0) to (1, 0) is fixed, leaving three joints and four rods.
  const joints = space('joints', 6)
  const rods = formula(joints, space('rods', 4), (a, b, c, d, e, f) => {
    const stretch = (x, y) => x.square().add(y.square()).sub(1)
    return [
      stretch(a.sub(1), b),
      stretch(c.sub(a), d.sub(b)),
      stretch(e.sub(c), f.sub(d)),
      stretch(e, f),
    ]
  })
  const radius = 1 / (2 * Math.sin(Math.PI / 5))
  const regular = [2, 3, 4].flatMap(k => {
    const angle = (2 * k * Math.PI) / 5 - (7 * Math.PI) / 10
    return [0.5 + radius * Math.cos(angle), radius * (Math.cos(Math.PI / 5) + Math.sin(angle))]
  })
  const { report } = implicitSurface(rods).grow([regular], { spacing: 0.5 }).mesh()
  assert.ok(report.clean)
  assert.equal(report.components, 1)
  assert.equal(report.euler, -6)
})

test('a cone point is reported from both sides and left open', () => {
  const center = [0.1, -0.2, 0.3]
  const cone = scalar(xyz, (...p) => {
    const [x, y, z] = p.map((t, i) => t.sub(center[i]).square())
    return x.add(y).sub(z)
  })
  const { x, report } = implicitSurface(cone, { inside: ball(1.5) })
    .grow(
      [
        [0.6, -0.2, 0.8],
        [0.6, -0.2, -0.2],
      ],
      { spacing: 0.2 },
    )
    .mesh()
  assert.equal(report.clean, false)
  assert.equal(report.components, 2)
  assert.equal(report.rims.length, 2)
  assert.equal(report.holes.length, 2)
  for (const { singular, reasons, loop } of report.holes) {
    singular.forEach((v, i) => close(v, center[i], 1e-9))
    assert.deepEqual(reasons, ['sharp'])
    for (const i of loop) assert.ok(Math.hypot(...point(x, i).map((v, k) => v - center[k])) < 0.15)
  }
})

test('the apex of a shallow cone is found although the normal hardly turns there', () => {
  // The normal turns by less than 6 degrees from side to side. With this apex a
  // chart fan around it once fitted exactly and the mesh was called clean.
  const apex = [0.07380581697160649, 0.05436584179027276]
  const slope = 0.05
  const cone = scalar(xyz, (x, y, z) =>
    x
      .sub(apex[0])
      .square()
      .add(y.sub(apex[1]).square())
      .mul(slope ** 2)
      .sub(z.square()),
  )
  const seed = [0.7, 0, slope * Math.hypot(0.7 - apex[0], apex[1])]
  const atlas = implicitSurface(cone, { inside: ball(1) }).grow([seed], { spacing: 0.2 })
  const fromApex = ({ point }) => Math.hypot(point[0] - apex[0], point[1] - apex[1], point[2])
  assert.ok(atlas.stops.length > 0)
  assert.ok(atlas.stops.every(stop => stop.reason === 'sharp' && fromApex(stop) < 0.06))
  assert.equal(atlas.mesh().report.clean, false)
})

test('the Cayley cubic comes apart at its four nodes', () => {
  // x² + y² + z² − 2xyz = 1: a pillow with a cone attached at each corner.
  const cayley = scalar(xyz, (x, y, z) =>
    sum([x, y, z].map(t => t.square()))
      .sub(x.mul(y).mul(z).mul(2))
      .sub(1),
  )
  const surface = implicitSurface(cayley, { inside: ball(2.4) })
  const side = [-2.4, 2.4]
  const { report } = surface.grow(surface.scan([side, side, side], 11), { spacing: 0.25 }).mesh()
  assert.equal(report.components, 5)
  assert.equal(report.rims.length, 4)
  assert.equal(report.badEdges.length + report.reversed.length, 0)
  const found = report.holes.map(
    ({ singular }) => singular && Array.from(singular, Math.round).join(),
  )
  const nodes = ['1,1,1', '1,-1,-1', '-1,1,-1', '-1,-1,1']
  for (const node of nodes) assert.ok(found.filter(p => p === node).length >= 2, node)
  assert.ok(found.every(p => nodes.includes(p)))
})

test('a line of double points is never reported as clean', () => {
  const umbrella = scalar(xyz, (x, y, z) => x.square().sub(y.square().mul(z)))
  const { report } = implicitSurface(umbrella, { inside: ball(1.2) })
    .grow([[0.4, 0.4, 1]], { spacing: 0.3, finest: 0.06 })
    .mesh()
  assert.equal(report.clean, false)
  assert.ok(report.holes.some(({ reasons }) => reasons.includes('turned')))
})

test('scanning finds the piece a single seed cannot reach', () => {
  const pair = scalar(xyz, (x, y, z) => {
    const rest = y.square().add(z.square()).sub(1)
    return x.sub(1.5).square().add(rest).mul(x.add(1.5).square().add(rest))
  })
  const surface = implicitSurface(pair)
  const points = surface.scan(
    [
      [-3, 3],
      [-2, 2],
      [-2, 2],
    ],
    13,
  )
  const half = surface.grow([[2.5, 0, 0]], { spacing: 0.25 })
  assert.ok(half.mesh().report.clean)
  const missed = half.missed(points)
  assert.equal(missed.length, points.filter(([x]) => x < 0).length)
  assert.ok(missed.length > 0)
  const both = surface.grow(points, { spacing: 0.25 })
  assert.equal(both.missed(points).length, 0)
  const { report } = both.mesh()
  assert.ok(report.clean)
  assert.equal(report.components, 2)
  assert.equal(report.euler, 4)
})

test('a scan does not mistake a pole for the surface', () => {
  // 1/(x − 0.1) + 1 changes sign twice: at the plane x = −0.9 and across its pole.
  const F = scalar(xyz, x => x.sub(0.1).reciprocal().add(1))
  const points = implicitSurface(F).scan(
    [
      [-2, 2],
      [0, 1],
      [0, 1],
    ],
    7,
  )
  assert.equal(points.length, 64)
  for (const [x] of points) close(x, -0.9, 1e-9)
})

test('an isolated point found by scanning is reported beside the rest of the surface', () => {
  // x⁴ + y⁴ + z⁴ = x² + y² + z² is a rounded cube and the origin.
  const tooth = scalar(xyz, (...p) => sum(p.map(x => x.square().square().sub(x.square()))))
  const surface = implicitSurface(tooth)
  const atlas = surface.grow(
    surface.scan(
      [
        [-2, 2],
        [-2, 2],
        [-2, 2],
      ],
      8,
    ),
    { spacing: 0.25 },
  )
  const { report } = atlas.mesh()
  assert.equal(report.components, 1)
  assert.equal(report.euler, 2)
  assert.equal(report.holes.length, 0)
  assert.equal(report.clean, false)
  assert.deepEqual(
    atlas.stops.map(({ reason, point }) => [reason, ...point]),
    [['lost', 0, 0, 0]],
  )
})

test('a sheet closer than the spacing is reported, and resolved by a smaller spacing', () => {
  const shells = scalar(xyz, (...p) => {
    const r2 = sum(p.map(x => x.square()))
    return r2.sub(1).mul(r2.sub(1.15 ** 2))
  })
  const grow = spacing =>
    implicitSurface(shells, { inside: undefined }).grow(
      [
        [1, 0, 0],
        [1.15, 0, 0],
      ],
      { spacing },
    )
  const coarse = grow(0.3)
  assert.equal(coarse.mesh().report.clean, false)
  assert.ok(coarse.stops.some(({ reason }) => reason === 'crowded'))
  const { report } = grow(0.12).mesh()
  assert.ok(report.clean)
  assert.equal(report.euler, 4)
})

/** Concentric unit and larger sphere as one equation. */
const shellsWithGap = gap =>
  scalar(xyz, (...p) => {
    const r2 = sum(p.map(x => x.square()))
    return r2.sub(1).mul(r2.sub((1 + gap) ** 2))
  })

test('a seed on a second sheet close by is reported, not taken for covered', () => {
  // The seeds are 0.27 of a spacing apart along the sheets, so the second rises
  // gently from the plane of the first. Only its normal tells the two apart.
  const [gap, angle] = [0.05, 0.12]
  const seeds = [
    [1, 0, 0],
    [(1 + gap) * Math.cos(angle), (1 + gap) * Math.sin(angle), 0],
  ]
  const atlas = implicitSurface(shellsWithGap(gap)).grow(seeds, { spacing: 0.3 })
  assert.ok(atlas.stops.some(({ reason }) => reason === 'crowded'))
  assert.equal(atlas.mesh().report.clean, false)
})

test('a chart covers 1.2 of its spacings and no more', () => {
  const one = implicitSurface(sphere).grow([[1, 0, 0]], { spacing: 0.2, limit: 1 })
  const at = length => Float64Array.of(Math.cos(length), Math.sin(length), 0)
  assert.deepEqual(one.missed([at(0.23), at(0.25)]), [at(0.25)])
})

test('a scan shows that a sheet much closer than the spacing was missed', () => {
  const surface = implicitSurface(shellsWithGap(0.1))
  const points = surface.scan(
    [
      [-1.5, 1.5],
      [-1.5, 1.5],
      [-1.5, 1.5],
    ],
    9,
  )
  const outer = points.filter(p => Math.hypot(...p) > 1.05)
  const inner = surface.grow([[1, 0, 0]], { spacing: 0.2 })
  assert.ok(inner.mesh().report.clean)
  assert.ok(outer.length > 0)
  assert.equal(inner.missed(points).length, outer.length)
})

test('each defect of a hand-made mesh is reported and makes it not clean', () => {
  const F = equations(sphere)
  const axes = [
    [1, 0, 0],
    [0, 1, 0],
    [-1, 0, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ]
  const charts = axes.map(p => ({
    point: Float64Array.from(p),
    frame: tangentFrame(F(p)),
    spacing: 1.4,
    rim: false,
  }))
  const sides = [0, 1, 2, 3].map(i => [i, (i + 1) % 4])
  const octahedron = [...sides.map(([a, b]) => [a, b, 4]), ...sides.map(([a, b]) => [b, a, 5])]
  const check = (faces, change = {}) =>
    reportOn(F, undefined, { charts, stops: [], exits: [], limited: false, ...change }, faces)

  assert.ok(check(octahedron).clean)
  assert.equal(check(octahedron, { limited: true }).clean, false)
  assert.equal(
    check(octahedron, { stops: [{ reason: 'lost', point: charts[0].point }] }).clean,
    false,
  )

  const open = check(octahedron.slice(1))
  assert.deepEqual([open.clean, open.holes.length, open.pinched.length], [false, 1, 0])

  // Two opposite missing faces of the upper half leave two fans at the top.
  const fans = check(octahedron.filter((_, i) => i !== 0 && i !== 2))
  assert.deepEqual([fans.clean, fans.pinched], [false, [4]])

  const flipped = check(octahedron.with(0, [1, 0, 4]))
  assert.deepEqual([flipped.clean, flipped.reversed], [false, [0]])
  assert.equal(flipped.badEdges.length, 3)

  const extra = check([...octahedron, [0, 1, 2]])
  assert.equal(extra.clean, false)
  assert.ok(extra.badEdges.some(edge => edge.join() === '0,1'))

  // The edge of the region was traced through one chart, but no loop shows it.
  const filled = check(octahedron, {
    charts: charts.map((chart, i) => ({ ...chart, rim: i === 0 })),
  })
  assert.deepEqual([filled.clean, filled.rims.length, filled.holes.length], [false, 0, 0])
})

test('unbounded surfaces, edges of the domain and tangent regions are reported', () => {
  const plane = scalar(xyz, (_x, _y, z) => z)
  const endless = implicitSurface(plane).grow([[0, 0, 0]], { spacing: 0.1, limit: 300 })
  assert.equal(endless.charts.length, 300)
  assert.ok(endless.limited && !endless.mesh().report.clean)

  // z = x log x stops at x = 0.
  const graph = scalar(xyz, (x, _y, z) => z.sub(x.mul(x.log())))
  const { report } = implicitSurface(graph, { inside: ball(0.6) })
    .grow([[0.4, 0, -0.37]], { spacing: 0.1 })
    .mesh()
  assert.equal(report.clean, false)

  // The cylinder meets the sphere in Viviani's figure eight, which crosses itself.
  const cylinder = scalar(xyz, (x, y) => x.square().add(y.square()).sub(x))
  const window = implicitSurface(sphere, { inside: cylinder }).grow([[0.5, 0, 1]], {
    spacing: 0.15,
  })
  assert.ok(window.stops.some(({ reason }) => reason === 'rim'))
  assert.equal(window.mesh().report.clean, false)
})

test('bad input is refused with a reason', () => {
  const surface = implicitSurface(sphere)
  assert.throws(() => surface.grow([], { spacing: 0.1 }), /seed/)
  assert.throws(() => surface.grow([[1, 0]], { spacing: 0.1 }), /3 finite coordinates/)
  assert.throws(
    () => surface.grow([[0, 0, 0]], { spacing: 0.1 }),
    /No usable seed. lost at \(0, 0, 0\)/,
  )
  assert.throws(() => surface.project([0, 0, 0]), /No surface point/)
  assert.throws(() => surface.grow([[1, 0, 0]], { spacing: 0 }), /positive spacing/)
  assert.throws(() => surface.grow([[1, 0, 0]], { spacing: 0.1, turn: 2 }), /turning angle/)
  assert.throws(() => surface.grow([[1, 0, 0]], { spacing: 0.1, finest: 0.2 }), /finest/)
  assert.throws(
    () => implicitSurface(sphere, { inside: ball(0.5) }).grow([[1, 0, 0]], { spacing: 0.1 }),
    /outside/,
  )
  assert.throws(() => implicitSurface(scalar(space('plane', 2), x => x)), /two fewer equations/)
  assert.throws(
    () => implicitSurface(scalar(xyz, x => x.square())).curvature([0, 0, 0]),
    /No surface point|singular/,
  )
})
