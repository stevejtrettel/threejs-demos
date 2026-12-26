import * as T from 'three-study/webgpu'
import type { Triple } from 'kit/math'

export interface RodsOptions {
  /** Radius of the rods. */
  radius?: number
  /** Radius of the balls at the points. Defaults to the radius of the rods. */
  joint?: number
  /** One color, or a color for each path. */
  color?: T.ColorRepresentation | ((path: number) => T.ColorRepresentation)
  /** Multiplies the color. Yours to dispose of if you supply it. */
  material?: T.Material
}

type Paths = readonly (readonly Triple[])[]

const upright = new T.Vector3(0, 1, 0)

/**
 * Draw polygonal paths as straight rods with balls at their points. However many
 * paths there are, this takes two draw calls. Repeated points are allowed.
 *
 * Instances are stored by their place along a path: every first rod, then every
 * second rod, and so on. Showing the first part of each path is then a matter
 * of drawing fewer instances.
 */
export function rods(paths: Paths, options: RodsOptions = {}) {
  const { radius = 0.025, joint = radius, color = 0xff5017 } = options
  if (!(radius > 0 && joint > 0)) throw new RangeError('Rods and joints need a positive radius')
  const material =
    options.material ?? new T.MeshPhysicalNodeMaterial({ roughness: 0.28, clearcoat: 0.4 })
  const cylinder = new T.CylinderGeometry(radius, radius, 1, 12, 1, true)
  const sphere = new T.SphereGeometry(joint, 16, 12)
  const group = new T.Group()
  const capacity = Math.max(1, countPoints(paths, Infinity))
  let bars = instances(cylinder, material, capacity)
  let balls = instances(sphere, material, capacity)
  group.add(bars, balls)

  let drawn: Paths = []
  let shown = Infinity
  let disposed = false

  const matrix = new T.Matrix4()
  const middle = new T.Vector3()
  const along = new T.Vector3()
  const turn = new T.Quaternion()
  const size = new T.Vector3()

  function placeBar(k: number, p: Triple, q: Triple, part: number) {
    along.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).multiplyScalar(part)
    middle.set(...p).addScaledVector(along, 0.5)
    const length = along.length()
    if (length > 0) turn.setFromUnitVectors(upright, along.divideScalar(length))
    // A rod of length zero has no normals, so make it merely very short.
    bars.setMatrixAt(k, matrix.compose(middle, turn, size.set(1, Math.max(length, 1e-9), 1)))
  }

  function placeBall(k: number, p: Triple, q: Triple, part: number) {
    balls.setMatrixAt(
      k,
      matrix.makeTranslation(
        p[0] + part * (q[0] - p[0]),
        p[1] + part * (q[1] - p[1]),
        p[2] + part * (q[2] - p[2]),
      ),
    )
  }

  /** Place the rod that ends at point i of each path, and the ball there. If
   * part < 1 they have come only that far from point i - 1. */
  function placeLayer(i: number, part = 1) {
    let ball = countPoints(drawn, i)
    let bar = ball - countPoints(drawn, 1)
    for (const path of drawn) {
      const q = path[i]
      if (!q) continue
      const p = path[i - 1]
      placeBall(ball++, p ?? q, q, part)
      if (p) placeBar(bar++, p, q, part)
    }
  }

  function paint() {
    const tints = drawn.map((_, k) => new T.Color(typeof color === 'function' ? color(k) : color))
    let ball = 0
    const first = countPoints(drawn, 1)
    for (let i = 0; i < longest(drawn); i++) {
      drawn.forEach((path, k) => {
        if (i >= path.length) return
        balls.setColorAt(ball, tints[k]!)
        if (i > 0) bars.setColorAt(ball - first, tints[k]!)
        ball++
      })
    }
  }

  /** Draw only the first n rods of each path. If n is not whole, the last rod
   * is partly grown. */
  function showFirst(n: number) {
    if (!(n >= 0)) throw new RangeError('Expected a number of rods')
    // Put the layer that was growing back to its full length.
    if (shown % 1 > 0) placeLayer(Math.ceil(shown))
    if (n % 1 > 0) placeLayer(Math.ceil(n), n % 1)
    if (shown % 1 > 0 || n % 1 > 0)
      bars.instanceMatrix.needsUpdate = balls.instanceMatrix.needsUpdate = true
    shown = n
    balls.count = countPoints(drawn, Math.ceil(n) + 1)
    bars.count = balls.count - countPoints(drawn, 1)
  }

  /** Draw other paths instead. The part shown stays the same. */
  function update(next: Paths) {
    if (disposed) throw new Error('Cannot update disposed rods')
    for (const p of next.flat()) {
      if (!p.every(x => Number.isFinite(Math.fround(x))))
        throw new RangeError(`Expected a finite point, received (${p})`)
    }
    drawn = next
    const points = countPoints(next, Infinity)
    if (points > balls.instanceMatrix.count) {
      bars = replace(bars, 2 * points)
      balls = replace(balls, 2 * points)
    }
    for (let i = 0; i < longest(next); i++) placeLayer(i)
    paint()
    for (const mesh of [bars, balls]) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.boundingSphere = boundsOf(next, Math.max(radius, joint))
      mesh.boundingBox = null // Three.js computes it when asked
    }
    const n = shown
    shown = Infinity
    showFirst(n)
  }

  function replace(old: T.InstancedMesh, capacity: number) {
    const mesh = instances(old.geometry, material, capacity)
    mesh.castShadow = old.castShadow
    mesh.receiveShadow = old.receiveShadow
    group.remove(old)
    group.add(mesh)
    old.dispose()
    return mesh
  }

  function dispose() {
    if (disposed) return
    disposed = true
    group.removeFromParent()
    for (const mesh of [bars, balls]) {
      mesh.geometry.dispose()
      mesh.dispose()
    }
    if (!options.material) material.dispose()
  }

  update(paths)
  return Object.assign(group, { showFirst, update, dispose })
}

function instances(geometry: T.BufferGeometry, material: T.Material, capacity: number) {
  const mesh = new T.InstancedMesh(geometry, material, capacity)
  mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(3 * capacity), 3)
  return mesh
}

/** The number of points among the first n of each path. */
function countPoints(paths: Paths, n: number) {
  return paths.reduce((sum, path) => sum + Math.min(n, path.length), 0)
}

function longest(paths: Paths) {
  return paths.reduce((most, path) => Math.max(most, path.length), 0)
}

function boundsOf(paths: Paths, margin: number) {
  const bounds = new T.Box3()
  const point = new T.Vector3()
  for (const p of paths.flat()) bounds.expandByPoint(point.set(...p))
  const sphere = bounds.getBoundingSphere(new T.Sphere())
  if (!bounds.isEmpty()) sphere.radius += margin
  return sphere
}
