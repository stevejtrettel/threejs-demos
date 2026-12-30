import assert from 'node:assert/strict'
import test from 'node:test'
import { fly, honeycomb, honeycombs, startingView } from '../../demos/honeycombs/model.ts'

const near = (x, y, eps = 1e-9) => assert.ok(Math.abs(x - y) <= eps, `${x} and ${y}`)
const names = Object.keys(honeycombs)

test('every point drawn is in the space, with a unit normal, and the counts are right', () => {
  const faces = { '5 3': 12, '4 3': 6, '3 5': 20, '3 3': 4, '3 4': 8 }
  for (const name of names) {
    const { group, near: close, far, vertices, cell } = honeycomb(name)
    const { space } = group
    const [p, q] = honeycombs[name].orders
    assert.equal(cell.motions.length, 2 * p * faces[`${p} ${q}`], name)
    assert.equal(vertices === null, group.corners[0] === null)
    for (const { skin } of [close, far, cell, ...(vertices ? [vertices] : [])]) {
      skin.points.forEach((point, i) => {
        // Far along an edge to infinity the numbers are large and lose digits.
        const size = point[0] ** 2
        near(space.inner(point, point) / size, -1 / size, 1e-12)
        const normal = skin.normals[i]
        near(space.inner(normal, normal), 1, 1e-9 * size)
        near(space.inner(point, normal) / size, 0, 1e-9)
      })
    }
  }
})

test('tubes keep a constant distance from their edge, and end at its vertices', () => {
  const { group, near: close, vertices } = honeycomb('5 3 4')
  const { space, corners, mirrors } = group
  // The edge is where mirrors 2 and 3 meet at a right angle or less.
  for (const point of close.skin.points) {
    const [a, b] = [mirrors[2], mirrors[3]].map(m => Math.sinh(space.distanceTo(m, point)))
    const c = Math.cos(Math.PI / 4)
    // Here a and b are lengths along two directions at the angle of the mirrors.
    near(Math.asinh(Math.sqrt((a * a + 2 * c * a * b + b * b) / (1 - c * c))), 0.045)
  }
  for (const point of vertices.skin.points) near(space.distance(point, corners[0]), 1.7 * 0.045)
})

test('flying goes through the cells for ever, through the middle of the first face or edge', () => {
  for (const name of names) {
    const made = honeycomb(name)
    const { space, corners } = made.group
    const cell = corners[3]
    const target = corners[name === '3 3 6' ? 1 : 2]
    let view = startingView(made)
    near(space.distance(space.act(view, cell), space.origin), 0, 1e-7)
    const depth = space.distance(target, cell)
    view = fly(made, view, depth)
    near(space.distance(space.act(view, target), space.origin), 0, 1e-6)
    for (let i = 0; i < 300; i++) {
      view = fly(made, view, 0.1)
      // We are always inside the first tetrahedron.
      const place = space.act(space.inverse(view), space.origin)
      assert.ok(made.group.mirrors.every(mirror => space.distanceTo(mirror, place) < 1e-6))
      assert.ok(space.distance(space.origin, place) < 2.5)
    }
  }
})
