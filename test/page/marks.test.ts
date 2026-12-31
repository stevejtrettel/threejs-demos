// A page keeps the drawing of a mark and updates it, so that redrawing is cheap.
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three-study/webgpu'
import { curve, surface } from 'kit/math'
import { colorOf } from '../../kit/page/look/roles.ts'
import {
  ball,
  balls,
  mark,
  moved,
  realize,
  sheet,
  tube,
  type Mark,
} from '../../kit/page/web/marks.ts'

const line = (height: number) => curve([0, 1], t => [t, 0, height])
const heightOf = (object: T.Object3D) => new T.Box3().setFromObject(object).max.z

test('A new curve bends the tube that is there, and a new radius needs another tube', () => {
  const first = realize(tube(line(0), { radius: 0.1, color: 'red' }), undefined)
  const { drawing } = first
  const second = realize(tube(line(2), { radius: 0.1, color: 'blue' }), first)
  assert.equal(second.drawing, drawing)
  assert.ok(Math.abs(heightOf(drawing) - 2.1) < 1e-5)
  const { color } = (drawing as unknown as T.Mesh).material as T.MeshPhysicalNodeMaterial
  assert.equal(color.getHexString(), '0000ff')
  assert.notEqual(realize(tube(line(2), { radius: 0.2, color: 'blue' }), second).drawing, drawing)
  // Without a color it takes that of its role.
  assert.equal(realize(tube(line(2), { radius: 0.1 }), second).drawing, drawing)
  assert.equal('#' + color.getHexString(), colorOf('curve'))
  assert.notEqual(realize(ball([0, 0, 0]), second).drawing, drawing)
})

test('Nothing is worked out again for a mark with the same data and options', () => {
  let evaluations = 0
  const c = curve([0, 1], t => {
    evaluations++
    return [t, 0, 0]
  })
  const X = surface([0, 1], [0, 1], (u, v) => {
    evaluations++
    return [u, v, 0]
  })
  const drawn = [tube(c), sheet(X, { samples: [5, 5] })].map(mark => realize(mark, undefined))
  const before = evaluations
  const again = [tube(c), sheet(X, { samples: [5, 5] })].map((mark, i) => realize(mark, drawn[i]))
  assert.deepEqual([evaluations, again], [before, drawn])
})

test('After a failure the drawing goes back to what it showed', () => {
  // Two marks of one picture: the first is redrawn, and then the second fails.
  const good = balls([[0, 0, 0]], { radius: 1 })
  const first = realize(good, undefined)
  realize(balls([[0, 0, 5]], { radius: 1 }), first)
  assert.throws(() => realize(balls([[0, 0, NaN]], { radius: 1 }), first), /Ball 0/)
  assert.ok(Math.abs(heightOf(first.holder) - 6) < 1e-5)
  realize(good, first)
  assert.ok(Math.abs(heightOf(first.holder) - 1) < 1e-5)
})

test('Shifts add up, and leave a ball with a place of its own alone', () => {
  const marble = moved(moved(ball([1, 0, 0], { radius: 0.5 }), [0, 0, 1]), [0, 0, 2])
  const shown = realize(marble, undefined)
  assert.ok(Math.abs(heightOf(shown.holder) - 3.5) < 1e-5)
  realize(ball([1, 0, 0], { radius: 0.5 }), shown)
  assert.ok(Math.abs(heightOf(shown.holder) - 0.5) < 1e-5)
  assert.throws(() => realize(moved(marble, [NaN, 0, 0]), shown), RangeError)
})

test('A drawing of your own becomes a mark, and its material may be glass', () => {
  const updates: unknown[] = []
  function plate(size: number, { color = 'red' }: { color?: string; thick?: boolean } = {}) {
    const glass = new T.MeshPhysicalNodeMaterial({ color, transparent: true })
    const mesh = new T.Mesh(new T.PlaneGeometry(size, size), glass)
    return Object.assign(mesh, {
      update: (size: number, changes: { color?: string }) => updates.push([size, changes]),
      dispose() {},
    })
  }
  const plates = mark(plate, ['color'])
  const shown = realize(plates(1, { color: 'red' }), undefined)
  assert.equal(shown.drawing.castShadow, false)
  assert.equal(realize(plates(2, { color: 'red' }), shown), shown)
  assert.equal(realize(plates(2, { color: 'blue' }), shown), shown)
  assert.deepEqual(updates, [
    [2, {}],
    [2, { color: 'blue' }],
  ])
  assert.notEqual(realize(plates(2, { color: 'blue', thick: true }) as Mark, shown), shown)
})

test('A role gives a thing its color, and a veil is glass that casts no shadow', () => {
  const at = [[0, 0, 0]] as const
  const shown = realize(balls(at, { role: 'accent' }), undefined)
  // Another role only colors the balls that are there.
  assert.equal(realize(balls(at, { role: 'second' }), shown), shown)
  const veil = realize(ball([0, 0, 0], { role: 'surface', veil: true }), undefined)
  const { material, castShadow } = veil.drawing as unknown as T.Mesh
  assert.deepEqual([(material as T.Material).transparent, castShadow], [true, false])
  assert.throws(() => balls(at, { role: 'accent', color: 'red' }), /not both/)
})
