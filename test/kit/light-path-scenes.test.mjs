// The mathematics of three rebuilt World scenes.
import assert from 'node:assert/strict'
import test from 'node:test'
import { separations, twoPaths } from '../../demos/ray-chaos/model.ts'
import { COUNT, outcomes, reflectedAtFront } from '../../demos/rough-glass/model.ts'
import { center, radius, summary, walks } from '../../demos/cloudy-ball/model.ts'

test('two rays an eighth of a degree apart separate as they did in World', () => {
  // The worklist measured World's own paths: 0.04 apart at the first hit, 2.0 at
  // the fourth, and one ray at a lamp after 11 bounces.
  const paths = twoPaths(0, 0.1212)
  const gaps = separations(paths.map(path => path.points))
  assert.ok(Math.abs(gaps[1] - 0.04) < 0.002)
  assert.ok(Math.abs(gaps[4] - 2.0) < 0.1)
  // World counts bounces before the lamp, and the last point here is the lamp.
  assert.ok(paths.some(({ end, points }) => end === 'absorbed' && points.length - 2 === 11))
})

test('no path among the mirrors is lost in mid-air', () => {
  for (let aim = -40; aim <= 40; aim += 2)
    for (const { end } of twoPaths(aim, 0.3)) assert.notEqual(end, 'left')
})

test('smooth glass sends every ray that passes straight through to one point', () => {
  const { paths, share } = outcomes(0.1, 1.5, 0)
  const through = paths.filter(path => path.length === 4)
  assert.ok(through.length > 0.8 * COUNT)
  for (const path of through) assert.deepEqual(path, through[0])
  const reflected = paths.filter(reflectedAtFront).length
  assert.ok(Math.abs(reflected / COUNT - share) < 4 * Math.sqrt(share / COUNT))
})

test('each walk enters and leaves by the sphere and scatters inside it', () => {
  const paths = walks(0.15, 0.85, 1)
  const depth = p => radius - Math.hypot(...p.map((x, i) => x - center[i]))
  for (const path of paths) {
    assert.ok(Math.abs(depth(path[1])) < 1e-12)
    assert.ok(Math.abs(depth(path.at(-2))) < 1e-12)
    assert.ok(path.slice(2, -2).every(p => depth(p) > 0))
    assert.ok(Math.abs(Math.max(...path.at(-1).map(Math.abs)) - 5) < 1e-12)
  }
  const { scatterings, returned } = summary(paths)
  assert.ok(scatterings > 5 && returned > 0 && returned < 1)
})
