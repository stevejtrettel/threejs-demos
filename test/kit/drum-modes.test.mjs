import test from 'node:test'
import assert from 'node:assert/strict'
import { shape, modes, n, pluck } from '../../demos/drum-modes/model.ts'
test('discrete square frequencies including repeated pairs', () => {
  const exact = []
  for (let a = 1; a <= 6; a++)
    for (let b = 1; b <= 6; b++)
      exact.push(
        (n + 1) ** 2 *
          (4 - 2 * Math.cos((a * Math.PI) / (n + 1)) - 2 * Math.cos((b * Math.PI) / (n + 1))),
      )
  exact.sort((x, y) => x - y)
  modes(shape(1)).forEach(({ lambda }, i) => assert.ok(Math.abs(lambda - exact[i]) < 1e-6))
})
test('cut drum modes are orthonormal, pinned and have small residuals', () => {
  const mask = shape(3),
    basis = modes(mask)
  assert.equal(basis.length, 12)
  basis.forEach(({ field, error }, i) => {
    assert.ok(error < 1e-4)
    assert.ok(field.every((x, k) => mask[k] || x === 0))
    basis.forEach(({ field: b }, j) =>
      assert.ok(Math.abs(field.reduce((s, x, k) => s + x * b[k], 0) - Number(i === j)) < 1e-10),
    )
  })
  assert.ok(pluck(basis, 12, 23).some((x) => Math.abs(x) > 1))
  mask.fill(0)
  assert.deepEqual(modes(mask), [])
  mask[7] = 1
  assert.equal(modes(mask)[0].lambda, 4 * (n + 1) ** 2)
})
