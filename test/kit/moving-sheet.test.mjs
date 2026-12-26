import assert from 'node:assert/strict'
import test from 'node:test'
import { MeshPhysicalNodeMaterial, Raycaster, Vector3 } from 'three-study/webgpu'
import { chart, EvaluationError, grid, sampleInto, surface } from 'kit/math'
import { formula, space, surfaceFromFormula } from 'kit/math/functions'
import { sheet, sheetFromSnapshot } from 'kit/three'
import { sampleFormula } from '../../kit/three/formula-grid.ts'

const tau = 2 * Math.PI
const uv = space('chart', 2)
const xyz = space('space', 3)
const at = (attribute, k) => new Vector3().fromBufferAttribute(attribute, k)

const turn = chart([0, tau], [0, tau])
const torus = (R, r) =>
  surfaceFromFormula(
    turn,
    formula(uv, xyz, (u, v) => {
      const ring = v.cos().mul(r).add(R)
      return [ring.mul(u.cos()), ring.mul(u.sin()), v.sin().mul(r)]
    }),
  )
// X_u × X_v for the torus above points outward.
const torusNormal = (u, v) =>
  new Vector3(Math.cos(v) * Math.cos(u), Math.cos(v) * Math.sin(u), Math.sin(v))

const square = chart([-1, 1], [-1, 1])
const ripple = phase =>
  surface(square, (x, y) => [x, y, 0.3 * Math.sin(3 * x + phase) * Math.cos(2 * y)])
/** A plane with every point within r of the origin missing. */
const punctured = r => surface(square, (x, y) => [x, y, x * x + y * y < r * r ? NaN : r])

function drawnTriangles({ geometry: { index } }) {
  const triangles = []
  for (let i = 0; i < index.count; i += 3) {
    const triangle = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
    if (new Set(triangle).size === 3) triangles.push(triangle)
  }
  return triangles
}

function assertSameDrawing(moved, fresh) {
  for (const name of ['position', 'normal', 'uv']) {
    assert.deepEqual(
      moved.geometry.attributes[name].array,
      fresh.geometry.attributes[name].array,
      name,
    )
  }
  assert.deepEqual(drawnTriangles(moved), drawnTriangles(fresh))
  assert.deepEqual(moved.geometry.boundingSphere, fresh.geometry.boundingSphere)
  assert.deepEqual(moved.issues, fresh.issues)
}

test('a moved sheet is a fresh sheet in the same buffers', () => {
  const samples = [23, 17]
  const mesh = sheet(ripple(0), { samples })
  const { geometry, material } = mesh
  const {
    index,
    attributes: { position, normal, uv },
  } = geometry
  for (const phase of [0.4, 1.7, -2, 0]) {
    mesh.update(ripple(phase))
    const fresh = sheet(ripple(phase), { samples })
    assertSameDrawing(mesh, fresh)
    fresh.dispose()
  }
  assert.equal(mesh.geometry, geometry)
  assert.equal(mesh.material, material)
  assert.equal(geometry.index, index)
  assert.equal(index.version, 0, 'the triangles did not change, so they are not sent again')
  for (const [name, buffer] of Object.entries({ position, normal, uv })) {
    assert.equal(geometry.attributes[name], buffer)
  }
  assert.ok(position.version > 0 && normal.version > 0)
  mesh.dispose()
  assert.throws(() => mesh.update(ripple(1)), /disposed/)
})

test('holes open and close, and the index is replaced at most once', () => {
  const samples = [21, 19]
  for (const start of [0, 0.5, 5]) {
    const mesh = sheet(punctured(start), { samples })
    const seen = new Set([mesh.geometry.index])
    for (const r of [0.3, 0.8, 0.05, 5, 0, 0.5]) {
      mesh.update(punctured(r))
      seen.add(mesh.geometry.index)
      const fresh = sheet(punctured(r), { samples })
      assertSameDrawing(mesh, fresh)
      fresh.dispose()
    }
    assert.equal(seen.size, start === 0 ? 1 : 2)
    mesh.dispose()
  }
})

test('a replaced index releases its buffer and can address a large grid', () => {
  // The first triangles use only the lower rows, which fit in 16 bits.
  const long = chart([0, 1], [0, 1])
  const upTo = height => surface(long, (u, v) => [u, v, v > height ? NaN : 0])
  const mesh = sheet(upTo(0.7), { samples: [300, 300] })
  const first = mesh.geometry.index
  assert.ok(first.array instanceof Uint16Array)
  let released = 0
  first.addEventListener('dispose', () => released++)
  mesh.update(upTo(0.8))
  mesh.update(upTo(1))
  assert.equal(released, 1)
  assert.ok(mesh.geometry.index.array instanceof Uint32Array)
  assert.equal(mesh.geometry.index.array.at(-1), 300 * 300 - 1)
  mesh.dispose()
})

test('a formula gives exact normals, matching across the seam of a torus', () => {
  const samples = [33, 25]
  const mesh = sheet(torus(2, 0.5), { samples })
  for (const [R, r] of [[], [2, 0.7], [3, 0.2]]) {
    // The first drawing is exact too.
    if (R) mesh.update(torus(R, r))
    const { normal } = mesh.geometry.attributes
    mesh.plan.forEach((u, v, k) => assert.ok(at(normal, k).distanceTo(torusNormal(u, v)) < 1e-6))
    for (let j = 0; j < 25; j++)
      assert.ok(at(normal, 33 * j).distanceTo(at(normal, 33 * j + 32)) < 1e-6)
    for (let i = 0; i < 33; i++) assert.ok(at(normal, i).distanceTo(at(normal, 33 * 24 + i)) < 1e-6)
  }
  mesh.dispose()
})

test('any surface with partials gives exact normals, and one without uses its triangles', () => {
  const X = torus(2, 0.5)
  const byHand = {
    ...surface(turn, (u, v) => X.evaluate(u, v)),
    partials: (u, v) => {
      const [c, s, C, S] = [Math.cos(u), Math.sin(u), Math.cos(v), Math.sin(v)]
      return { u: [-(2 + C / 2) * s, (2 + C / 2) * c, 0], v: [(-S * c) / 2, (-S * s) / 2, C / 2] }
    },
  }
  const worst = Y => {
    const mesh = sheet(X, { samples: [33, 25] })
    mesh.update(Y)
    let error = 0
    mesh.plan.forEach((u, v, k) => {
      error = Math.max(error, at(mesh.geometry.attributes.normal, k).distanceTo(torusNormal(u, v)))
    })
    mesh.dispose()
    return error
  }
  assert.ok(worst(byHand) < 1e-6)
  assert.ok(worst(surface(turn, (u, v) => X.evaluate(u, v))) > 0.01)
})

test('a sheet can go from exact normals to averaged ones and back', () => {
  const samples = [33, 25]
  const smooth = torus(2, 0.5)
  const plain = surface(turn, (u, v) => smooth.evaluate(u, v))
  const mesh = sheet(smooth, { samples })
  for (const X of [plain, smooth, plain]) {
    mesh.update(X)
    const fresh = sheet(X, { samples })
    assertSameDrawing(mesh, fresh)
    fresh.dispose()
  }
  mesh.dispose()
})

test('the units of the chart do not decide whether a normal exists', () => {
  // The unit square again, with v running over a very short interval.
  const short = 1e-13
  const D = chart([0, 1], [0, short])
  const X = surfaceFromFormula(
    D,
    formula(uv, xyz, (u, v) => [u, v.div(short), u.square()]),
  )
  const byHand = {
    ...surface(D, (u, v) => [u, v / short, u * u]),
    partials: u => ({ u: [1, 0, 2 * u], v: [0, 1 / short, 0] }),
  }
  for (const Y of [X, byHand]) {
    const mesh = sheet(Y, { samples: [9, 5] })
    const { normal } = mesh.geometry.attributes
    mesh.plan.forEach((u, _v, k) => {
      assert.ok(at(normal, k).distanceTo(new Vector3(-2 * u, 0, 1).normalize()) < 1e-6)
    })
    mesh.dispose()
  }
})

test('normals continue to the poles of a sphere, whichever way rounding tips the tangent', () => {
  // cos(π/2) rounds to a small positive number and cos(3π/2) to a small negative one.
  for (const [south, north, side] of [
    [-Math.PI / 2, Math.PI / 2, 1],
    [Math.PI / 2, (3 * Math.PI) / 2, -1],
  ]) {
    const D = chart([0, tau], [south, north])
    const X = surfaceFromFormula(
      D,
      formula(uv, xyz, (u, v) => [v.cos().mul(u.cos()), v.cos().mul(u.sin()), v.sin()]),
    )
    const mesh = sheet(X, { samples: [49, 33] })
    mesh.update(X)
    const { position, normal } = mesh.geometry.attributes
    for (let k = 0; k < position.count; k++) {
      const pole = k < 49 || k >= 49 * 32
      assert.ok(
        at(normal, k).distanceTo(at(position, k).multiplyScalar(side)) < (pole ? 2e-3 : 1e-6),
      )
    }
    mesh.dispose()
  }
})

test('a point keeps its place where only the derivative fails', () => {
  const D = chart([0, 1], [0, 1])
  const X = surfaceFromFormula(
    D,
    formula(uv, xyz, (u, v) => [u, v, u.sqrt()]),
  )
  const byHand = {
    ...surface(D, (u, v) => [u, v, Math.sqrt(u)]),
    partials(u, v) {
      if (v === 0 && u === 0) throw new EvaluationError('nonfinite', 'slope', u, v)
      return { u: [1, 0, 0.5 / Math.sqrt(u)], v: [0, 1, 0] }
    },
  }
  for (const Y of [X, byHand]) {
    const mesh = sheet(X, { samples: [9, 5] })
    mesh.update(Y)
    assert.equal(mesh.issues.size, 0)
    for (let j = 0; j < 5; j++) {
      const n = at(mesh.geometry.attributes.normal, 9 * j)
      assert.ok(Math.abs(n.length() - 1) < 1e-6)
    }
    mesh.dispose()
  }
})

test('a crease takes the normal halfway between its sides, and a cusp takes one side', () => {
  const samples = [9, 7]
  const middle = build => {
    const X = surfaceFromFormula(square, formula(uv, xyz, build))
    const mesh = sheet(X, { samples })
    mesh.update(X)
    const n = at(mesh.geometry.attributes.normal, 9 * 3 + 4)
    mesh.dispose()
    return n
  }
  const up = new Vector3(0, 0, 1)
  assert.ok(middle((u, v) => [u, v, u.square().sqrt()]).distanceTo(up) < 1e-6)
  assert.ok(middle((u, v) => [u, v, v.square().sqrt().mul(3)]).distanceTo(up) < 1e-6)
  // For (u², v, u³) the normal at u = 0 is vertical, and it reverses there.
  const cusp = middle((u, v) => [u.square(), v, u.square().mul(u)])
  assert.ok(Math.abs(cusp.length() - 1) < 1e-6 && Math.abs(cusp.z) > 0.95)
})

test('every drawn point has a normal, even where the exact one cannot be continued', () => {
  const D = chart([0, tau], [0, Math.PI])
  const sphere = surfaceFromFormula(
    D,
    formula(uv, xyz, (u, v) => [v.sin().mul(u.cos()), v.sin().mul(u.sin()), v.cos()]),
  )
  const slopeless = {
    ...ripple(0),
    partials: () => {
      throw new EvaluationError('nonfinite', 'slope')
    },
  }
  // Three rows leave each pole one neighbor with a normal, and two are needed.
  for (const [X, samples] of [
    [sphere, [9, 3]],
    [slopeless, [9, 9]],
  ]) {
    const mesh = sheet(ripple(0), { samples })
    mesh.update(X)
    const bare = new Set(
      drawnTriangles(mesh)
        .flat()
        .filter(k => at(mesh.geometry.attributes.normal, k).length() < 0.99),
    )
    // One corner of the sphere touches only a triangle that has collapsed at the pole.
    assert.ok(bare.size <= (X === sphere ? 1 : 0), `${bare.size} points without a normal`)
    mesh.dispose()
  }
})

test('formulas agree with point by point sampling, with the same holes and issues', () => {
  const D = chart([-1, 1], [-2, 2])
  const cases = [
    (u, v) => [u, v, u.mul(v).sin()],
    (u, v) => [u, v, u.square().add(v.square()).sub(0.5).sqrt()],
    (u, v) => [u, v, v.atan2(u)],
    (u, v) => [u, v, u.reciprocal()],
    (u, v) => [u, v, v.log()],
    // The outputs are finite at the origin. An operation on the way is not.
    (u, v) => [u, v, u.square().add(v.square()).reciprocal().mul(-1).exp()],
    (u, v) => [u, v, u.square().reciprocal().mul(-1).exp()],
    // Finite in double precision, too large to draw.
    (u, v) => [u, v, u.mul(100).exp()],
    () => [0, 0, 1],
    (_u, v) => [v, v, 2],
  ]
  for (const build of cases) {
    const X = surfaceFromFormula(D, formula(uv, xyz, build))
    const plan = grid(D, { samples: [21, 17] })
    const n = 21 * 17
    const expected = sampleInto(X, plan, new Float32Array(3 * n), new Uint8Array(n))
    const values = new Float32Array(3 * n).fill(7),
      valid = new Uint8Array(n).fill(9)
    const issues = sampleFormula(X.formula, plan, values, valid, new Float32Array(3 * n))
    assert.deepEqual(values, expected.values)
    assert.deepEqual(valid, expected.valid)
    assert.deepEqual(issues, expected.issues)
  }
})

test('a surface that throws leaves the last drawing intact', () => {
  const mesh = sheet(ripple(0), { samples: [9, 9] })
  mesh.update(ripple(1))
  const { position, normal } = mesh.geometry.attributes
  const before = [
    position.array.slice(),
    normal.array.slice(),
    position.version,
    mesh.issues,
    mesh.plan,
  ]
  let calls = 0
  const broken = surface(square, (x, y) => {
    if (++calls > 40) throw new Error('mistake in the equation')
    return [x, y, 9]
  })
  assert.throws(() => mesh.update(broken), /mistake/)
  assert.deepEqual([position.array, normal.array, position.version, mesh.issues, mesh.plan], before)
  mesh.dispose()
})

test('the domain may change, and the plan follows it', () => {
  const strip = b => surface([0, b], [0, 1], (u, v) => [u, v, 0])
  const mesh = sheet(strip(1), { samples: [5, 3] })
  mesh.update(strip(4))
  assert.equal(mesh.plan.domain.u.b, 4)
  assert.deepEqual(mesh.plan.samples, [5, 3])
  assert.equal(mesh.geometry.attributes.position.getX(4), 4)
  mesh.dispose()
})

test('picking follows the surface, even with a cached box, and misses its holes', () => {
  const mesh = sheet(punctured(0), { samples: [41, 41] })
  const pick = (x, y) =>
    new Raycaster(new Vector3(x, y, 9), new Vector3(0, 0, -1)).intersectObject(mesh)[0]
  mesh.geometry.computeBoundingBox()
  mesh.update(surface(square, (x, y) => [x, y, 5]))
  assert.ok(Math.abs(pick(0.33, 0.21).point.z - 5) < 1e-6)
  assert.ok(Math.abs(pick(0.33, 0.21).uv.x - 0.665) < 1e-6)
  assert.equal(mesh.geometry.boundingBox.max.z, 5)
  mesh.update(punctured(0.5))
  assert.equal(pick(0.1, 0.1), undefined)
  assert.ok(pick(0.8, 0.8))
  mesh.dispose()
})

test('updates leave a borrowed material alone, and a snapshot stays a fixed observation', () => {
  const material = new MeshPhysicalNodeMaterial()
  const mesh = sheet(ripple(0), { samples: [9, 9], material })
  mesh.update(ripple(1))
  assert.equal(mesh.material, material)
  mesh.dispose()
  const still = sheetFromSnapshot({
    source: 'square',
    revision: 0,
    reconstruction: 'none',
    u: [0, 1],
    v: [0, 1],
    samples: [2, 2],
    values: new Float64Array(12),
    valid: new Uint8Array(4).fill(1),
    issues: new Map(),
  })
  assert.equal(still.update, undefined)
  still.dispose()
  material.dispose()
})
