import assert from 'node:assert/strict'
import test from 'node:test'
import { distance } from 'kit/math'
import {
  clip,
  images,
  pattern,
  settle,
  tiles,
  trace,
} from '../../demos/reflection-tilings/model.ts'

const still = ({ group }) => ({ motion: group.space.identity, flipped: false })
const different = points =>
  points.filter((p, i) => points.findIndex(q => distance(p, q) < 1e-6) === i)

test('a point at a corner of the triangle 2, 3, 5 gives the known solids', () => {
  const solid = pattern([2, 3, 5])
  const corners = solid.group.corners.map(corner =>
    images(solid, tiles(solid, still(solid)), corner),
  )
  // The icosidodecahedron, the dodecahedron and the icosahedron.
  assert.deepEqual(
    corners.map(({ points }) => different(points).length),
    [30, 20, 12],
  )
  for (const { segments } of corners) {
    const lengths = segments.map(ends => solid.group.space.distance(...ends))
    assert.ok(Math.max(...lengths) - Math.min(...lengths) < 1e-9)
  }
})

test('moving the pattern far keeps the same pattern, colors included', () => {
  for (const orders of [
    [2, 3, 7],
    [2, 3, 6],
    [2, 3, 5],
  ]) {
    const mirrors = pattern(orders)
    const { space, center } = mirrors.group
    const step = space.translation(space.origin, space.point([0.11, 0.07]))
    let view = still(mirrors)
    for (let i = 0; i < 400; i++)
      view = settle(mirrors, { ...view, motion: space.mul(step, view.motion) })
    const middle = space.act(view.motion, center)
    assert.ok(space.distance(space.origin, middle) < 1.5)

    // One more step out and back changes nothing, though the first tile may change.
    const back = space.translation(space.point([0.11, 0.07]), space.origin)
    const out = settle(mirrors, { ...view, motion: space.mul(step, view.motion) })
    const home = settle(mirrors, { ...out, motion: space.mul(back, out.motion) })
    const near = view =>
      tiles(mirrors, view)
        .map(tile => ({ dark: tile.dark, at: space.act(tile.motion, center) }))
        .filter(({ at }) => space.distance(space.origin, at) < 1)
    const [before, after] = [near(view), near(home)]
    assert.equal(before.length, after.length)
    for (const { at, dark } of before) {
      assert.ok(after.some(tile => tile.dark === dark && distance(tile.at, at) < 1e-7))
    }
  }
})

test('clipping keeps the part in view, and traced segments join their ends', () => {
  const loop = [
    [1, 0, 0],
    [0, 1, 0],
    [-1, 0, 0],
    [0, -1, 0],
  ]
  assert.deepEqual(clip(loop, 0.5), [
    [1, 0, 0],
    [0.5, 0.5, 0],
    [0.5, -0.5, 0],
  ])
  const { space } = pattern([2, 3, 7]).group
  const [p, q] = [space.point([0.2, 0]), space.point([0, 1])]
  const path = trace(space, [p, q], 0.1)
  assert.ok(distance(path[0], p) < 1e-12 && distance(path.at(-1), q) < 1e-12)
})
