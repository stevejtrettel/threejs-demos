import { chartCapture } from '../../demos/torus-pde/capture.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, metric, n, step } from '../../demos/torus-pde/model.ts'
test('heat preserves surface area integral and constants', () => {
  const w = metric(),
    a = initial(0)
  const mass = u =>
    u.reduce((s, x, i) => s + (i % 2 ? 0 : x * w[4 * Math.floor(i / (2 * n)) + 3]), 0)
  assert.ok(Math.abs(mass(step(a, w, 0)) - mass(a)) < 1e-4)
  a.fill(0.25)
  assert.deepEqual(step(a, w, 0), a)
})

test('a cancelled copy cannot replace a retry or change its selected step', async () => {
  const jobs = []
  const chart = chartCapture(() => new Promise((resolve, reject) => jobs.push({ resolve, reject })))
  const state = { step: 2, kind: 1, flat: true }
  const old = chart.take(state)
  chart.cancel()
  state.step = 6
  const retry = chart.take(state)
  state.step = 12
  assert.equal(jobs.length, 2)
  jobs[1].resolve(new Float32Array([6]))
  const result = await retry
  assert.equal(result.step, 6)
  assert.equal(result.data[0], 6)
  jobs[0].resolve(new Float32Array([2]))
  assert.equal(await old, undefined)
  assert.equal(chart.pending, false)
})

test('stale readback errors stay local and current failures allow retry', async () => {
  const state = { step: 4, kind: 0, flat: false }
  let calls = 0
  const chart = chartCapture(async () => {
    if (++calls < 3) throw Error('map failed')
    return new Float32Array([4])
  })
  const old = chart.take(state)
  const current = chart.take(state)
  assert.equal(await old, undefined)
  await assert.rejects(current, /map failed/)
  assert.equal(chart.pending, false)
  assert.equal((await chart.take(state)).step, 4)
})
