import assert from 'node:assert/strict'
import test from 'node:test'
import { distance, dot, norm } from 'kit/math'
import {
  carry,
  curvatureInside,
  grounds,
  moved,
  pathOf,
  windings,
} from '../../demos/holonomy/model.ts'

const { PI, cos, sin, atan } = Math
const near = (x, y, eps = 1e-6) => assert.ok(Math.abs(x - y) <= eps, `${x} and ${y}`)
const hills = grounds['Hills and saddles']
const { Sphere: sphere } = grounds

/** A shape drawn by hand: a wobbly loop, run through either way. */
const drawn = (wobble, way = 1, [x, y] = [0.3, -0.2]) => ({
  points: Array.from({ length: 24 }, (_, i) => {
    const t = (way * 2 * PI * i) / 24
    const r = 0.9 + wobble * cos(3 * t) + 0.1 * sin(2 * t)
    return [x + r * cos(t), y + r * sin(t)]
  }),
})
const eight = {
  points: Array.from({ length: 28 }, (_, i) => [
    1.2 * sin((2 * PI * i) / 28),
    0.8 * sin((4 * PI * i) / 28),
  ]),
}

test('around a parallel of the sphere the arrow turns by the area of the cap', () => {
  for (const radius of [0.2, 1, 3]) {
    const journey = carry(sphere, pathOf({ center: [0, 0], radius }, sphere))
    const polar = 2 * atan(radius)
    near(journey.turn, 2 * PI * (1 - cos(polar)))
    near(journey.length, 2 * PI * sin(polar))
  }
})

test('the turn is the curvature inside, for circles and for loops drawn by hand', () => {
  for (const ground of [hills, sphere]) {
    for (const loop of [
      ground.start,
      { center: [-0.4, 0.7], radius: 1.4 },
      drawn(0),
      drawn(0.25),
      drawn(0.25, -1),
      eight,
    ]) {
      const path = pathOf(loop, ground)
      near(carry(ground, path).turn, curvatureInside(ground, path), 2e-5)
    }
  }
  // Going around the other way turns the arrow the other way.
  const turns = [1, -1].map(way => carry(hills, pathOf(drawn(0.2, way), hills)).turn)
  near(turns[0], -turns[1], 1e-5)
})

test('the arrow keeps its length and stays in the surface, and never turns within it', () => {
  for (const ground of [hills, sphere]) {
    const { at } = carry(ground, pathOf(drawn(0.2), ground))
    const h = 1e-4
    for (const t of [0.1, 0.45, 0.8]) {
      const { point, arrow, normal } = at(t)
      near(norm(arrow), 1, 1e-12)
      near(dot(arrow, normal), 0, 1e-12)
      near(distance(point, ground.X.evaluate(...ground.coordinates(point))), 0, 1e-12)
      // Its change is along the normal only.
      const change = at(t + h).arrow.map((x, i) => (x - at(t - h).arrow[i]) / (2 * h))
      const along = dot(change, normal)
      assert.ok(norm(change) > 0.01)
      near(norm(change.map((x, i) => x - along * normal[i])), 0, 1e-3)
    }
  }
})

test('a point is inside as often as the loop goes around it', () => {
  assert.equal(windings(pathOf(drawn(0.2), hills), [0.3, -0.2]), 1)
  assert.equal(windings(pathOf(drawn(0.2, -1), hills), [0.3, -0.2]), -1)
  assert.equal(windings(pathOf(drawn(0.2), hills), [2.5, 0]), 0)
  assert.deepEqual(
    [
      [0.7, 0],
      [-0.7, 0],
    ].map(p => Math.abs(windings(pathOf(eight, hills), p))),
    [1, 1],
  )
})

test('a loop that is moved stays in the room there is', () => {
  const { center } = moved({ center: [0, 0], radius: 1 }, [9, 0], 3)
  assert.deepEqual([...center], [2, 0])
  const loop = drawn(0)
  assert.equal(moved(loop, [9, 0], 3), loop)
})

test('the strongest curvature is what the colors expect', () => {
  near(hills.g.frame(PI / 2 / 1.35, PI / 2 / 1.35).K, hills.strongest, 1e-9)
  near(sphere.g.frame(0.3, 2).K, 1, 1e-9)
})
