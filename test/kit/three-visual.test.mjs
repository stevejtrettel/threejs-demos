import test from 'node:test'
import assert from 'node:assert/strict'
import { catenoid, saddle, shapes } from './browser/three-reference.mjs'

const size = 384
test('a one-pixel displacement passes but a seam through the annulus fails', () => {
  const expected = catenoid(size, false)
  const shifted = new Uint8ClampedArray(expected.length)
  shifted.set(expected.subarray(4))
  assert.ok(shapes(expected, shifted, size).pass)
  const slit = expected.slice()
  slit.fill(0, 4 * size * (size / 2), 4 * size * (size / 2 + 0.5))
  const result = shapes(expected, slit, size)
  assert.ok(!result.pass && result.extra > 50)
  assert.ok(shapes(slit, expected, size).missing > 50)
  assert.ok(!shapes(expected, catenoid(size, true), size).pass)
})

test('cutting the saddle changes the outer curvature circle into four visible arcs', () => {
  for (const [radius, expected] of [
    [1.1, 1],
    [0.95, 4],
  ]) {
    const pixels = saddle(size, radius)
    const r = Math.sqrt(1 / Math.sqrt(0.3) - 1)
    const visible = Array.from({ length: 360 }, (_, i) => {
      const angle = (i * Math.PI) / 180
      const col = Math.floor(size * (0.5 + (r * Math.cos(angle)) / 2.5))
      const row = Math.floor(size * (0.5 - (r * Math.sin(angle)) / 2.5))
      return pixels[4 * (row * size + col)] === 255
    })
    const starts = visible.filter((on, i) => on && !visible.at(i - 1)).length
    assert.equal(visible.every(Boolean) ? 1 : starts, expected)
    const noContours = pixels.slice()
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i] === 255) noContours.set([17, 106, 130, 255], i)
    assert.ok(!shapes(pixels, noContours, size).pass)
  }
})
