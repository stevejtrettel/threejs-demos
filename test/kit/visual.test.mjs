import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readMeshFields } from 'kit/mesh-fields'
import { reference, compare } from './browser/sphere-reference.mjs'

const data = readMeshFields(readFileSync('demos/sphere-heat-replay/sphere.ktmf'))
const size = 256
const full = reference(data, size, false),
  cut = reference(data, size, true)

test('sphere image comparison tolerates small channel errors and detects missing cuts and blank exports', () => {
  const noise = cut.map((v, i) => (i % 4 === 3 ? v : v + 3))
  assert.ok(compare(cut, noise, size).pass)
  assert.ok(!compare(cut, full, size).pass)
  assert.ok(!compare(full, cut, size).pass)
  assert.ok(!compare(cut, new Uint8ClampedArray(cut.length), size).pass)
})

test('sphere image comparison detects a reversed palette and misplaced field', () => {
  const reversed = full.map((v, i) => (i % 4 === 0 ? full[i + 2] : i % 4 === 2 ? full[i - 2] : v))
  const mirrored = full.map((v, i) => full[i + 4 * (size - 1 - 2 * (Math.floor(i / 4) % size))])
  for (const image of [reversed, mirrored]) {
    const result = compare(full, image, size)
    assert.ok(!result.pass && result.color > result.interior * 0.1)
  }
})
