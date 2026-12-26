// The mathematics of the demos, against something independent.
import assert from 'node:assert/strict'
import test from 'node:test'
import { SU2 } from 'kit/math/lie'
import { defined, volume, wall, type Region } from '../../demos/volume-by-slices/model.ts'
import {
  rollAround,
  rollTo,
  setOut,
  turned,
  unit,
  type Point3,
} from '../../demos/rolling-home/model.ts'

test('Both orders give the exact volume', () => {
  const region: Region = { x: [1, 2.5], y: [0, 4] }
  const f = (x: number, y: number) => Math.sin(2 * x) * Math.sin(2 * y) + 1.5
  const exact = (((Math.cos(2) - Math.cos(5)) / 2) * (1 - Math.cos(8))) / 2 + 9
  for (const name of ['x', 'y'] as const)
    assert.ok(Math.abs(volume(f, region, name) - exact) < 2e-6)
  // Each halving of the cells divides the error by 16.
  const error = (cells: number) => Math.abs(volume(f, region, 'x', cells) - exact)
  assert.ok(Math.abs(error(20) / error(40) - 16) < 1)
  assert.throws(
    () =>
      volume(
        defined((x, y) => Math.log(x - 2) + y),
        region,
        'x',
      ),
    /no value at \(1, 0\)/,
  )
  assert.equal(wall(f, region, 'x', 1.5).corners.length, 6 * 81)
})

test('Rolling around a latitude is the limit of rolling along short great circles', () => {
  const radius = 0.28
  const start = setOut(unit([Math.sqrt(3), 0, 1]))
  const exact = rollAround(start, 2 * Math.PI, radius)
  const [x, , z] = start.contact
  const error = (steps: number) => {
    let trip = start
    for (let i = 1; i <= steps; i++) {
      const angle = (2 * Math.PI * i) / steps
      trip = rollTo(trip, unit([x * Math.cos(angle), x * Math.sin(angle), z]), radius)
    }
    return Math.hypot(
      ...SU2.act(trip.turn, [0, 0, 1]).map((c, i) => c - SU2.act(exact.turn, [0, 0, 1])[i]!),
    )
  }
  assert.ok(error(400) < 1e-3)
  assert.ok(Math.abs(error(200) / error(400) - 4) < 0.2) // second order
})

test('There and back along one circle returns the ball as it was, and a triangle does not', () => {
  const start = setOut([1, 0, 0])
  const roll = (...way: Point3[]) => way.reduce((trip, to) => rollTo(trip, to, 0.3), start)
  assert.ok(turned(roll([0, 1, 0], [1, 0, 0])) < 1e-7)
  assert.ok(turned(roll([0, 1, 0], [0, 0, 1], [1, 0, 0])) > 0.5)
  // Around the equator the ball turns 2π (1 + r)/r about the axis.
  const { turn } = rollAround(start, 2 * Math.PI, 0.3)
  const direct = SU2.exp([0, 0, 1], (2 * Math.PI * 1.3) / 0.3)
  assert.ok(Math.hypot(...turn.map((q, i) => q - direct[i]!)) < 1e-9)
})
