import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three-study/webgpu'
import { surface } from 'kit/math'
import { balls, sheet, type Mark } from '../../demos/_shared/page/web/marks.ts'
import { makePointer } from '../../demos/_shared/page/web/pointer.ts'

const camera = new T.PerspectiveCamera(40, 1, 0.1, 100)
camera.position.set(2, -5, 3)
camera.up.set(0, 0, 1)
camera.lookAt(0, 0, 0)
camera.updateMatrixWorld()
const canvas = {
  getBoundingClientRect: () => ({ left: 10, top: 20, width: 400, height: 400 }),
} as HTMLCanvasElement

function show(label: string, mark: Mark) {
  const drawn = new T.Group()
  function add(label: string, mark: Mark) {
    const group = new T.Group()
    group.name = label
    const object = mark.make(mark.size)
    mark.fill(object)
    drawn.add(group.add(object))
    drawn.updateMatrixWorld()
  }
  add(label, mark)
  const pointerAt = (x: number, y: number) =>
    makePointer(
      { clientX: 10 + x, clientY: 20 + y, pointerType: 'mouse' } as PointerEvent,
      camera,
      canvas,
      drawn,
    )
  /** The pointer aimed at a point in space. */
  const aimedAt = (p: readonly [number, number, number]) => {
    const s = new T.Vector3(...p).project(camera)
    return pointerAt(200 * (s.x + 1), 200 * (1 - s.y))
  }
  return { add, pointerAt, aimedAt }
}

test('A hit on a sheet reports its chart point', () => {
  const X = surface([1, 3], [-2, 0], (u, v) => [u - 2, v + 1, 0.3 * Math.sin(2 * u) * v])
  const { aimedAt, pointerAt } = show('graph', sheet(X, 'teal', { samples: [161, 161] }))
  let hits = 0
  // Not on an edge between triangles, where rounding can let a line of sight slip through.
  for (let u = 1.103; u < 3; u += 0.2) {
    for (let v = -1.898; v < 0; v += 0.2) {
      const { hit } = aimedAt([u - 2, v + 1, 0.3 * Math.sin(2 * u) * v])
      assert.equal(hit!.name, 'graph')
      const p = X.evaluate(...hit!.chart!)
      // The triangles are within h²/8 times the second derivative of the surface.
      assert.ok(Math.hypot(p.x - hit!.point[0], p.y - hit!.point[1], p.z - hit!.point[2]) < 1e-4)
      if (Math.hypot(hit!.chart![0] - u, hit!.chart![1] - v) < 1e-3) hits++
    }
  }
  assert.ok(hits > 80, `${hits} of 100`) // the others are hidden behind the surface
  assert.equal(pointerAt(0, 0).hit, null)
})

test('A hit on one of many balls reports its number in the list', () => {
  const { aimedAt } = show('beads', balls([[0, 0, 0], null, [1, 0, 0]], 0.1, 'red'))
  assert.equal(aimedAt([0, 0, 0]).hit!.index, 0)
  assert.equal(aimedAt([1, 0, 0]).hit!.index, 2)
  assert.equal(
    aimedAt([1, 0, 0]).near([
      [0, 0, 0],
      [1.01, 0, 0],
    ]),
    1,
  )
  assert.equal(
    aimedAt([0.5, 0, 0]).near([
      [0, 0, 0],
      [1, 0, 0],
    ]),
    null,
  )
})

test('A surface can be found behind what is dragged on it', () => {
  const flat = surface([-1, 1], [-1, 1], (u, v) => [u, v, 0])
  const { aimedAt, add } = show('floor', sheet(flat, 'teal', { samples: [21, 21] }))
  add('bead', balls([[0.33, 0.21, 0]], 0.1, 'red'))
  const pointer = aimedAt([0.33, 0.21, 0])
  assert.equal(pointer.hit!.name, 'bead')
  const { chart } = pointer.on('floor')!
  assert.ok(Math.hypot(chart![0] - 0.33, chart![1] - 0.21) < 1e-6)
  assert.equal(aimedAt([1.5, 1.5, 0]).on('floor'), null)
  assert.throws(() => pointer.on('flor'), /nothing is drawn under the name “flor”/)
})

test('The pointer finds planes and spheres', () => {
  const { aimedAt } = show('nothing', balls([], 1, 'red'))
  const close = (a: readonly number[], b: readonly number[]) =>
    assert.ok(Math.hypot(...a.map((x, i) => x - b[i]!)) < 1e-9, `${a} and ${b}`)
  close(aimedAt([0.3, 0.4, 0]).onPlane([0, 0, 2])!, [0.3, 0.4, 0])
  close(aimedAt([0.3, 0.4, 0.5]).beside([0.3, 0.4, 0.5]), [0.3, 0.4, 0.5])
  const [x, y, z] = aimedAt([3, 0, 0]).onSphere([0, 0, 0], 1) // misses, so the nearest point
  assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-12)
  const upward = aimedAt([0, 0, 0])
  assert.equal(upward.onPlane([0, 0, 1], [0, 0, 9]), null) // the plane is behind the camera
})
