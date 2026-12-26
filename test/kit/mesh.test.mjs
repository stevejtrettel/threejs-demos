import test from 'node:test'
import assert from 'node:assert/strict'
import { cut, insideBall } from 'kit/geometry'
import { kernels } from 'kit/math/discrete'
import { prepare, requireComplete, solve } from 'kit/math/problems'
import {
  backwardEulerHeat,
  connectivity,
  curvature,
  distance,
  edgeWeights,
  harmonicExtension,
  harmonicForm,
  meanCurvatureStep,
  meshMetric,
  sample,
} from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { assemble, sphere, torus } from '../../demos/ddg/mesh.ts'
import { distance as oldDistance } from '../../demos/ddg/fields.ts'
import { example } from '../../demos/half-edge/examples.ts'
import { adjacency, distances } from '../../demos/half-edge/operators.ts'
import { Topology } from '../../demos/half-edge/topology.ts'
import { capChart, stereographicGap } from '../../demos/harmonic-cap/model.ts'
import { disk } from '../../demos/harmonic-map/model.ts'

const { relative } = kernels
const wave = n => Float64Array.from({ length: n }, (_, i) => Math.sin(13 * i))
const tetrahedron = [0, 1, 2, 1, 0, 3, 2, 1, 3, 0, 2, 3]
const points = n => Float64Array.from({ length: 3 * n }, (_, i) => Math.cos(i * i))
const mesh = faces =>
  triangleMesh({ x: points(Math.max(...faces) + 1), faces: Uint32Array.from(faces) })

function near(actual, expected, tolerance) {
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' vs ' + expected)
}
/** The meshes together, as separate pieces of one surface. */
function together(a, b) {
  const n = a.x.length / 3
  return triangleMesh({
    x: Float64Array.of(...a.x, ...b.x),
    faces: Uint32Array.of(...a.faces, ...b.faces.map(i => i + n)),
  })
}

test('connectivity agrees with the half-edge study, with and without boundary', () => {
  for (const shape of [0, 1, 2, 3]) {
    const { x, faces } = example(shape)
    const C = connectivity(triangleMesh({ x, faces }))
    const reference = new Topology(x.length / 3, faces)
    assert.equal(C.euler, reference.chi)
    assert.equal(C.loops().length, reference.boundary.length)
    for (let h = 0; h < 2 * C.edges; h++) {
      const interior = !reference.exterior(h)
      assert.equal(C.tail(h), reference.tail[h])
      assert.equal(C.head(h), reference.head(h))
      assert.equal(C.next(h), reference.next[h])
      assert.equal(C.previous(h), reference.prev[h])
      assert.equal(C.face(h), interior ? reference.face[h] : undefined)
      assert.equal(C.opposite(h), interior ? reference.tail[reference.prev[h]] : undefined)
      assert.equal(C.find(C.tail(h), C.head(h)), h)
    }
    for (let v = 0; v < C.vertices; v++) {
      assert.deepEqual([...C.fan(v)], [...reference.ring(v)])
      assert.equal(C.onBoundary(v), reference.onBoundary(v))
    }
    for (let f = 0; f < C.triangles; f++) {
      for (let k = 0; k < 3; k++) assert.equal(C.tail(C.side(f, k)), faces[3 * f + k])
    }
  }
})

test('a boundary loop keeps the surface on its left', () => {
  // A disk in the plane, counterclockwise from above.
  const { x, faces } = disk('plane', 4)
  const [loop] = connectivity(triangleMesh({ x, faces })).loops()
  const turn = loop.reduce((sum, i, k) => {
    const j = loop[(k + 1) % loop.length]
    return sum + x[3 * i] * x[3 * j + 1] - x[3 * j] * x[3 * i + 1]
  }, 0)
  const up = faces => {
    const [a, b, c] = faces.map(i => [x[3 * i], x[3 * i + 1]])
    return Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]))
  }
  assert.equal(loop.length, 24)
  assert.equal(Math.sign(turn), up([...faces.slice(0, 3)]))
})

test('triangles that do not form an oriented surface are refused', () => {
  const build = faces => connectivity(mesh(faces))
  assert.throws(() => build([0, 1, 1, 0, 1, 2]), /repeats a vertex/)
  assert.throws(() => build([0, 1, 2, 0, 1, 3]), /orientation/)
  assert.throws(() => build([0, 1, 2, 1, 0, 3, 1, 0, 4]), /More than two/)
  assert.throws(() => build([0, 1, 2, 2, 1, 0]), /same vertices/)
  assert.throws(() => build([0, 1, 2, 0, 3, 4]), /touches itself/)
  assert.throws(() => build([...tetrahedron, ...tetrahedron.map(i => i && i + 3)]), /single vertex/)
  assert.throws(
    () => connectivity(triangleMesh({ x: points(5), faces: Uint32Array.from(tetrahedron) })),
    /Vertex 4/,
  )
  const C = build(tetrahedron)
  for (const h of [-1, 0.5, 12, NaN]) assert.throws(() => C.head(h), /halfedge/)
  assert.throws(() => C.fan(4), /vertex/)
  assert.throws(() => C.side(0, 3), /corner/)
})

test('pairings match the older assembly on closed surfaces', () => {
  const stretched = { ...sphere(2), x: sphere(2).x.map((v, i) => (i % 3 ? v : 4 * v)) }
  for (const data of [sphere(2), torus(12), stretched]) {
    const old = assemble(data)
    const g = meshMetric(triangleMesh(data))
    const a = wave(old.n),
      b = a.map(v => v * v)
    const u = g.mesh.field(a),
      v = g.mesh.field(b)
    const Ku = new Float64Array(old.n)
    old.stiffness(a, Ku)
    near(g.area / old.area, 1, 1e-13)
    near(g.integral(v), kernels.dot(old.mass, b), 1e-12)
    near(g.inner(u, u), kernels.dot(old.mass, b), 1e-12)
    near(g.dirichlet(u, v) / kernels.dot(Ku, b), 1, 1e-12)
  }
})

test('pairings match the half-edge study on surfaces with boundary', () => {
  for (const shape of [0, 3]) {
    const { x, faces } = example(shape)
    const topology = new Topology(x.length / 3, faces)
    const old = adjacency(topology).metric(distances(topology, x))
    const g = meshMetric(triangleMesh({ x, faces }))
    const a = wave(topology.V),
      u = g.mesh.field(a)
    near(g.integral(u), kernels.dot(old.mass, a), 1e-12)
    let energy = 0
    for (let e = 0; e < topology.E; e++) {
      energy += old.weights[e] * (a[topology.tail[2 * e]] - a[topology.tail[2 * e + 1]]) ** 2
    }
    near(g.dirichlet(u, u) / energy, 1, 1e-12)
  }
})

test('a linear function on a flat piece has exactly its area as energy', () => {
  const { x, faces } = disk('plane', 5)
  const g = meshMetric(triangleMesh({ x, faces }))
  const u = sample(g.mesh, (x, y) => 0.6 * x + 0.8 * y)
  near(g.dirichlet(u, u), g.area, 1e-13)
  near(g.integral(sample(g.mesh, () => 3)), 3 * g.area, 1e-13)
})

/** A cylinder of radius 1 and height 2, with a boundary circle at each end. */
function cylinder(rows) {
  const around = 3 * rows
  const x = [],
    faces = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i < around; i++) {
      const angle = (2 * Math.PI * i) / around
      x.push(Math.cos(angle), Math.sin(angle), (2 * j) / rows)
      if (j === rows) continue
      const [a, b] = [i, (i + 1) % around].map(k => j * around + k)
      faces.push(a, b, b + around, a, b + around, a + around)
    }
  }
  return triangleMesh({ x: Float64Array.from(x), faces: Uint32Array.from(faces) })
}

test('heat and harmonic functions on a cylinder approach the exact ones', () => {
  // With x = cos θ, separate variables: Δ(x f(z)) = x (f″ − f).
  const steps = 30,
    dt = 0.01,
    k = Math.PI / 2
  const wave = (x, y, z) => x * Math.cos(k * z)
  const decay = (1 + dt * (1 + k * k)) ** -steps
  const harmonic = (x, y, z) => x * Math.cosh(z - 1)
  const largest = (u, exact) => {
    const v = sample(u.mesh, exact)
    return Math.max(...u.coefficients().map((a, i) => Math.abs(a - v.at(i))))
  }
  let last = { heat: Infinity, harmonic: Infinity }
  for (const rows of [8, 16, 32]) {
    const g = meshMetric(cylinder(rows))
    assert.equal(connectivity(g.mesh).loops().length, 2)
    const heat = prepare(g, backwardEulerHeat({ dt }))
    const u = requireComplete(solve({ initial: sample(g.mesh, wave), steps }, heat))
    const v = requireComplete(harmonicExtension(g, sample(g.mesh, harmonic)))
    const next = { heat: largest(u, (...p) => decay * wave(...p)), harmonic: largest(v, harmonic) }
    assert.ok(next.heat < 0.3 * last.heat && next.harmonic < 0.3 * last.harmonic)
    last = next
  }
  assert.ok(last.heat < 5e-4 && last.harmonic < 2e-4)
})

test('heat stays inside a surface with boundary and settles to its mean', () => {
  const whole = triangleMesh(sphere(3))
  const { mesh: cap } = cut(whole, insideBall(0.93, [0.1, 0.05, 1]))
  const g = meshMetric(cap)
  assert.ok(connectivity(cap).loops().length === 1)
  const initial = sample(cap, (x, y, z) => 1 + x + z)
  const flow = prepare(g, backwardEulerHeat({ dt: 0.05 }))
  const u = requireComplete(solve({ initial, steps: 8 }, flow))
  near(g.integral(u), g.integral(initial), 1e-11)
  assert.ok(g.inner(u, u) < g.inner(initial, initial))
  const late = requireComplete(solve({ initial, steps: 400 }, flow)).coefficients()
  assert.ok(late.every(v => Math.abs(v - g.integral(initial) / g.area) < 1e-9))
})

test('curvature of the unit sphere is one, and a torus has total curvature zero', () => {
  const g = meshMetric(triangleMesh(sphere(4)))
  const { gaussian, mean } = curvature(g)
  assert.ok(mean.coefficients().every(H => Math.abs(H - 1) < 1e-5))
  assert.ok(gaussian.coefficients().every(K => Math.abs(K - 1) < 0.0015))
  const old = assemble(torus(12))
  const bent = curvature(meshMetric(triangleMesh(torus(12)))).gaussian.coefficients()
  assert.ok(
    relative(
      bent,
      old.defect.map((d, i) => d / old.mixed[i]),
    ) < 1e-12,
  )
  near(kernels.dot(bent, old.mixed), 0, 1e-10)
  assert.throws(() => curvature(meshMetric(triangleMesh(disk('cap', 3)))), /without boundary/)
})

test('distance on the sphere has the published errors', () => {
  // RMS great circle errors in radians from docs/library/ddg.md.
  for (const [level, published] of [
    [1, 0.0989],
    [2, 0.0448],
    [3, 0.0219],
    [4, 0.0116],
    [5, 0.00687],
  ]) {
    const { x, faces } = sphere(level)
    const d = requireComplete(distance(meshMetric(triangleMesh({ x, faces })), 0)).coefficients()
    if (level < 4) assert.ok(relative(d, oldDistance(assemble({ x, faces }), 0).u) < 1e-6)
    const squares = d.reduce((sum, v, i) => {
      const cosine = x[0] * x[3 * i] + x[1] * x[3 * i + 1] + x[2] * x[3 * i + 2]
      return sum + (v - Math.acos(Math.max(-1, Math.min(1, cosine)))) ** 2
    }, 0)
    near(Math.sqrt(squares / d.length) / published, 1, 0.01)
  }
})

test('distance along a strip stays right where the heat is tiny, or is refused', () => {
  function strip(length) {
    const x = Float64Array.from(
      { length: 6 * length + 6 },
      (_, i) => [Math.floor(i / 6), i % 6 > 2 ? 1 : 0, 0][i % 3],
    )
    const faces = Uint32Array.from(
      { length: 6 * length },
      (_, i) => 2 * Math.floor(i / 6) + [0, 2, 1, 1, 2, 3][i % 6],
    )
    return distance(meshMetric(triangleMesh({ x, faces })), 0)
  }
  near(requireComplete(strip(500)).at(1000), 500, 0.2)
  assert.equal(strip(2000).reason, 'heat too small far from the source')
})

test('size and place do not change distance or curvature', () => {
  const { x, faces } = sphere(2)
  const at = (scale, shift = 0) =>
    meshMetric(triangleMesh({ x: x.map(v => scale * v + shift), faces }))
  const expected = requireComplete(distance(at(1), 0)).coefficients()
  const bent = curvature(at(1)).mean.at(5)
  for (const scale of [1e-60, 1e-6, 1e6, 1e60]) {
    const g = at(scale)
    assert.ok(
      relative(
        requireComplete(distance(g, 0))
          .coefficients()
          .map(d => d / scale),
        expected,
      ) < 1e-8,
    )
    near((curvature(g).mean.at(5) * scale) / bent, 1, 1e-12)
  }
  assert.ok(relative(requireComplete(distance(at(1, 1e6), 0)).coefficients(), expected) < 1e-8)
  // Beyond this the squared areas do not fit in a double.
  assert.throws(() => at(1e80), /too large/)
  assert.throws(() => at(1e-80), /too small/)
})

test('the harmonic chart of a cap has the published errors', () => {
  // Maximum vertex errors against stereographic projection, from docs/library/harmonic-map.md.
  for (const [rings, published] of [
    [8, 1.0e-3],
    [16, 2.55e-4],
    [32, 6.4e-5],
  ]) {
    const { x, faces } = disk('cap', rings)
    const g = meshMetric(triangleMesh({ x, faces }))
    const [u, v] = [0, 1].map(axis => {
      // Junk inside must not matter.
      const rim = sample(g.mesh, (...p) => (p[2] > 1e-9 ? 7 : p[axis]))
      return requireComplete(harmonicExtension(g, rim)).coefficients()
    })
    const gaps = u.map((_, i) => {
      const height = 1 + x[3 * i + 2]
      return Math.hypot(u[i] - x[3 * i] / height, v[i] - x[3 * i + 1] / height)
    })
    near(Math.max(...gaps) / published, 1, 0.01)
  }
})

test('a cap cut from a sphere flattens by stereographic projection', () => {
  let last = { gap: Infinity, excess: Infinity }
  for (const level of [2, 3, 4]) {
    const chart = capChart(level, -0.3, 0)
    const gap = stereographicGap(chart, -0.3),
      excess = chart.energy / Math.PI - 1
    assert.ok(gap < 0.4 * last.gap && excess > 0 && excess < 0.4 * last.excess)
    last = { gap, excess }
  }
  assert.ok(last.gap < 5e-4)
  // Any other way around the rim costs energy.
  assert.ok(capChart(3, -0.3, 0.3).energy > capChart(3, -0.3, 0).energy + 0.05)
})

test('equal weights average the neighbors and ignore the shape', () => {
  const { x, faces } = disk('waves', 6)
  const g = meshMetric(triangleMesh({ x, faces })),
    C = connectivity(g.mesh)
  const weights = new Float64Array(C.edges).fill(3)
  const rim = sample(g.mesh, (x, y) => x * x - y)
  const u = requireComplete(harmonicExtension(g, rim, { weights }))
  const stretched = meshMetric(triangleMesh({ x: x.map((v, i) => (i % 3 ? v : 5 * v)), faces }))
  const again = requireComplete(
    harmonicExtension(stretched, stretched.mesh.field(rim.coefficients()), { weights }),
  )
  for (let v = 0; v < C.vertices; v++) {
    const around = C.fan(v).map(h => u.at(C.head(h)))
    near(
      u.at(v),
      C.onBoundary(v) ? rim.at(v) : around.reduce((a, b) => a + b) / around.length,
      1e-10,
    )
    near(again.at(v), u.at(v), 1e-10)
  }
  // The weights of the surface itself give the usual answer back, and the energy.
  const w = edgeWeights(g),
    own = requireComplete(harmonicExtension(g, rim))
  const energy = w.reduce(
    (sum, w, e) => sum + w * (own.at(C.head(2 * e)) - own.at(C.tail(2 * e))) ** 2,
    0,
  )
  near(energy / g.dirichlet(own, own), 1, 1e-12)
  for (const bad of [new Float64Array(3).fill(1), new Float64Array(C.edges)])
    assert.throws(() => harmonicExtension(g, rim, { weights: bad }), /weight/)
})

test('the harmonic form around a flat torus is constant, with the same periods', () => {
  // Folded into a square, so that every triangle is flat. See mesh-eigenfunctions.test.mjs.
  const n = 12,
    fold = i => Math.min(i, n - i) / n
  const x = [],
    faces = [],
    id = (i, j) => (j % n) * n + (i % n)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      x.push(fold(i), fold(j), 0)
      faces.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1))
    }
  const g = meshMetric(triangleMesh({ x: Float64Array.from(x), faces: Uint32Array.from(faces) }))
  const C = connectivity(g.mesh)
  const step = (a, b) =>
    ((b % n) - (a % n) + n) % n === 1 ? 1 : ((a % n) - (b % n) + n) % n === 1 ? -1 : 0
  const bumpy = v => Math.sin(7 * v)
  const jump = (a, b) =>
    step(a, b) === 1 && b % n === 0 ? 1 : step(a, b) === -1 && a % n === 0 ? -1 : 0
  const start = Float64Array.from({ length: C.edges }, (_, e) => {
    const [a, b] = [C.tail(2 * e), C.head(2 * e)]
    return jump(a, b) + bumpy(b) - bumpy(a)
  })
  const { form, potential } = requireComplete(harmonicForm(g, start))
  form.forEach((z, e) => {
    const [a, b] = [C.tail(2 * e), C.head(2 * e)]
    near(z, step(a, b) / n, 1e-9)
    near(z, start[e] + potential.at(b) - potential.at(a), 1e-14)
  })
  start[0] += 1
  assert.throws(() => harmonicForm(g, start), /not closed/)
  assert.throws(() => harmonicForm(g, new Float64Array(3)), /per edge/)
})

test('mean curvature flow shrinks a sphere on time, at second order', () => {
  const run = (steps, options) => {
    let g = meshMetric(triangleMesh(sphere(3)))
    for (let k = 0; k < steps; k++)
      g = meshMetric(requireComplete(meanCurvatureStep(g, 0.16 / steps, options)))
    return Math.abs(Math.sqrt(g.area / meshMetric(triangleMesh(sphere(3))).area) - 0.6)
  }
  const once = run(12),
    fine = run(24)
  assert.ok(fine < 0.0005 && fine < 0.3 * once)
  assert.ok(fine < 0.1 * run(24, { extrapolate: false }))
  // This sphere is gone at time 1/4. A step far past that must not pass.
  const late = meanCurvatureStep(meshMetric(triangleMesh(sphere(2))), 1)
  assert.equal(late.kind, 'failed')
  assert.match(late.reason, /too large/)
  assert.throws(
    () => meanCurvatureStep(meshMetric(triangleMesh(disk('cap', 3))), 0.1),
    /without boundary/,
  )
  assert.throws(() => meanCurvatureStep(meshMetric(triangleMesh(sphere(1))), 0), /time step/)
})

test('questions with no single answer are refused', () => {
  const closed = meshMetric(triangleMesh(sphere(1)))
  assert.throws(
    () =>
      harmonicExtension(
        closed,
        sample(closed.mesh, x => x),
      ),
    /needs a boundary/,
  )
  // One piece with a boundary does not help the other.
  const pieces = meshMetric(together(disk('cap', 3), sphere(1)))
  assert.throws(
    () =>
      harmonicExtension(
        pieces,
        sample(pieces.mesh, x => x),
      ),
    /needs a boundary/,
  )
  assert.throws(() => distance(pieces, 0), /cannot be reached/)
  assert.throws(() => distance(closed, 42), /source/)
})

test('fields from another mesh, thin triangles and unfinished solves are refused', () => {
  const g = meshMetric(triangleMesh(sphere(1)))
  const other = sample(triangleMesh(sphere(1)), x => x)
  for (const use of [u => g.integral(u), u => g.dirichlet(u, u), u => harmonicExtension(g, u)]) {
    assert.throws(() => use(other), /field on this mesh|boundary/)
  }
  assert.throws(() => distance({ ...g }, 0), /Expected a mesh metric/)
  const rushed = prepare(g, backwardEulerHeat({ dt: 0.1, maxIterations: 1 }))
  const run = solve({ initial: sample(g.mesh, (x, y, z) => 1 + x + y * z), steps: 2 }, rushed)
  assert.equal(run.kind, 'failed')
  assert.equal(run.report.completed, 0)
  const flat = triangleMesh({
    x: Float64Array.of(0, 0, 0, 1, 0, 0, 2, 0, 0),
    faces: Uint32Array.of(0, 1, 2),
  })
  assert.throws(() => meshMetric(flat), /Degenerate/)
  const huge = triangleMesh({
    x: Float64Array.of(0, 0, 0, 1e200, 0, 0, 0, 1e200, 0),
    faces: Uint32Array.of(0, 1, 2),
  })
  assert.throws(() => meshMetric(huge), /too large/)
})
