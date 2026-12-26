import assert from 'node:assert/strict'
import test from 'node:test'
import { chart, grid, sample, sampleInto, patchInto, R3, surface } from 'kit/math'
import { X, data } from './saddle.ts'

test('asymmetric grid has u fastest and exact endpoints', () => {
  assert.ok(data.values instanceof Float64Array)
  assert.deepEqual([...data.values], [-2, -1, 2, 0, -1, -0, 2, -1, -2, -2, 1, -2, 0, 1, 0, 2, 1, 2])
  assert.deepEqual([...data.valid], [1, 1, 1, 1, 1, 1])
  assert.equal(data.issues.size, 0)
  const D = chart([0, 0.1], [0, 1])
  const counts = [12, 50]
  const plan = grid(D, { samples: counts })
  counts[0] = 2
  assert.deepEqual(plan.coordinate(11, 49), [0.1, 1])
  assert.deepEqual(plan.coordinate(0, 0), [0, 0])
  assert.throws(() => plan.coordinate(12, 2), RangeError)
  assert.throws(() => plan.coordinate(1, 0.5), RangeError)
})

test('invalid counts and unrepresentable distinct points fail', () => {
  for (const n of [1, 1.5, NaN, Infinity]) {
    assert.throws(() => grid(X.domain, { samples: [n, 2] }), RangeError)
  }
  const D = chart([1, 1 + Number.EPSILON], [-1, 1])
  assert.throws(() => grid(D, { samples: [3, 2] }), /distinct/)
  assert.throws(() => grid(D, { samples: [4, 2], periodic: [true, false] }), /unjoined/)
})

test('reused storage, including disjoint views on one backing buffer', () => {
  const buffer = new ArrayBuffer(78)
  const values = new Float32Array(buffer, 0, 18)
  const valid = new Uint8Array(buffer, 72, 6)
  const fast = patchInto(X.domain, R3, (p, u, v) => {
    p.x = u
    p.y = v
    p.z = u * v
  })
  const result = sampleInto(fast, data.plan, values, valid)
  assert.equal(result.values, values)
  assert.equal(result.valid, valid)
  assert.deepEqual([...values], [...data.values])
  const other = surface(X.domain, () => [2, 0, 0])
  sampleInto(other, data.plan, values, valid)
  assert.equal(values[0], 2)
  assert.equal(data.values[0], -2)
})

test('reject wrong shape, aliasing and chart mismatches before writing', () => {
  const values = new Float32Array(18).fill(9)
  const valid = new Uint8Array(6)
  assert.throws(() => sampleInto(X, data.plan, values.subarray(1), valid), RangeError)
  assert.throws(() => sampleInto(X, data.plan, values, valid.subarray(1)), RangeError)
  assert.throws(
    () => sampleInto(X, data.plan, values, new Uint8Array(values.buffer, 4, 6)),
    /overlap/,
  )
  assert.throws(
    () =>
      sample(
        surface([-2, 2], [-1, 1], () => [0, 0, 0]),
        data.plan,
      ),
    /charts/,
  )
  assert.ok(values.every(x => x === 9))
})

test('invalid coordinates and float32 overflow leave finite holes with provenance', () => {
  const Y = surface(X.domain, (u, v) => [u, v, u === 2 ? 1e40 : 1 / u])
  const ref = sample(Y, data.plan)
  assert.deepEqual([...ref.valid], [1, 0, 1, 1, 0, 1])
  const values = new Float32Array(18).fill(7)
  const valid = new Uint8Array(6)
  const out = sampleInto(Y, data.plan, values, valid)
  assert.deepEqual([...valid], [1, 0, 0, 1, 0, 0])
  assert.deepEqual(out.issues.get(1), {
    kind: 'nonfinite',
    operation: 'patch',
    coordinates: [0, -1],
  })
  assert.equal(out.issues.get(2).operation, 'sampleInto')
  assert.ok(values.every(Number.isFinite))
  assert.deepEqual([...values.slice(3, 9)], [0, 0, 0, 0, 0, 0])
  sampleInto(X, data.plan, values, valid)
  assert.ok(valid.every(x => x === 1))
})

test('ordinary exceptions in an equation are never swallowed', () => {
  const bug = new RangeError('bug in equation')
  const Y = surface(X.domain, () => {
    throw bug
  })
  assert.throws(
    () => sample(Y, data.plan),
    error => error === bug,
  )
})
