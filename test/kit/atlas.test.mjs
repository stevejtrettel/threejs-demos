import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import {
  shapeDisk,
  thirdVertex,
  freeFallStart,
  equalMassGravity,
  escapeCandidate,
  longestSide,
} from '../../demos/falling-triangles/free-fall.ts'
import { archive, fromChart, toChart, fold, angles } from '../../demos/falling-triangles/map.ts'
import {
  simulate,
  integrate,
  warning,
  cutoff,
  stride,
  horizon,
} from '../../demos/falling-triangles/compute.ts'
import { cell, level, side, pending } from '../../demos/falling-triangles/survey.ts'

const raw = readFileSync('demos/falling-triangles/escape.bin')
const data = archive(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
const near = (x, y, eps = 1e-12) => assert.ok(Math.abs(x - y) < eps, x + ' vs ' + y)

test('triangle, shape disk and Hopf coordinates agree on centered releases', () => {
  for (const [x, y] of [
    [0, Math.sqrt(3) / 2],
    [0.22, 0.4],
    [0.499, 0.0004],
    [-0.91, 0.3],
    [2, 0.05],
  ]) {
    const [u, v] = shapeDisk(x, y)
    const [X, Y] = thirdVertex(u, v)
    near(x, X)
    near(y, Y)
    const q = freeFallStart(u, v)
    near(equalMassGravity.energy(q), -1)
    near(q[0] + q[2] + q[4], 0, 1e-9)
    near(q[1] + q[3] + q[5], 0, 1e-9)
    const s = equalMassGravity.shape(q)
    near(u, s[0] / Math.sqrt(1 + s[2]))
    near(v, s[1] / Math.sqrt(1 + s[2]))
    assert.ok(q.slice(6).every(v => v === 0))
  }
  assert.throws(() => thirdVertex(1, 0), RangeError)
  assert.equal(fromChart(0.4, 0.6, 'triangle'), null)
  assert.equal(fromChart(0.8, 0.8, 'disk'), null)
})

test('survey keeps undecided cells and identifies each node in the Anosova region', () => {
  let decided = 0,
    unresolved = 0
  data.codes.forEach((code, i) => {
    if (code === 255) return
    const u = ((i % 511) + 1) / 512,
      v = -(Math.floor(i / 511) + 1) / 512
    const p = data.read({ u, v })
    assert.equal(p.body, code)
    const [x, y] = toChart(p, 'triangle')
    assert.ok(fromChart(x, y, 'triangle'))
    if (code === 3) {
      unresolved++
      assert.equal(p.time, null)
    } else {
      decided++
      assert.ok(p.time >= 1)
    }
  })
  assert.equal(unresolved, 15378)
  assert.equal(decided, 121613)
  assert.throws(() => archive(new ArrayBuffer(8)), /size/)
})

test('disk symmetries permute the escaping mass in both the survey and dynamics', () => {
  const base = data.read({ u: 0.55664, v: -0.39453 })
  assert.equal(base.body, 1)
  for (const [j, [c, s]] of angles.entries())
    for (const sign of [1, -1]) {
      const p = data.read({ u: c * base.u - sign * s * base.v, v: s * base.u + sign * c * base.v })
      assert.equal(p.body, ((sign === 1 ? 1 : 0) + j) % 3)
      assert.equal(p.time, base.time)
      near(fold(p).u, base.u)
      near(fold(p).v, base.v)
      assert.equal(simulate(p, false).body, p.body)
    }
})

test('outgoing and bound pair alone are insufficient without positive outer energy', () => {
  const y = Float64Array.of(-0.5, 0, 0.5, 0, 20, 0, 0, 0, 0, 0, 0.01, 0)
  assert.equal(escapeCandidate(y, 1), -1)
  y[10] = 1
  assert.equal(escapeCandidate(y, 1), 2)
  y[10] = -1
  assert.equal(escapeCandidate(y, 1), -1)
  y[10] = 1
  y[7] = 3
  assert.equal(escapeCandidate(y, 1), -1)
})

test('a trajectory preview stops with an ordered, finite physical time series', () => {
  const p = data.read({ u: 142 / 512, v: -170 / 512 })
  const result = simulate(p)
  assert.equal(result.reason, 'escape')
  assert.equal(result.body, p.body)
  const { rows } = result
  assert.equal(rows[0], 0)
  assert.ok(rows.at(-stride) <= horizon && rows.at(-stride) > p.time)
  assert.equal(rows.length % stride, 0)
  assert.ok(rows.every(Number.isFinite))
  for (let i = stride; i < rows.length; i += stride) assert.ok(rows[i] > rows[i - stride])
  near(longestSide(rows.subarray(1)), longestSide(freeFallStart(p.u, p.v)))
  assert.equal(simulate({ u: 1, v: 0 }).body, 3)
})

test('pinning resumes both integrators past the preview and stops at the last agreement', () => {
  const orbit = integrate({ u: 200 / 512, v: -160 / 512 })
  const short = orbit.next().value
  assert.equal(short.reason, 'limit')
  assert.equal(short.rows.at(-stride), horizon)
  const { value: long, done } = orbit.next()
  assert.ok(done)
  assert.equal(long.reason, 'diverged')
  assert.ok(long.rows.at(-stride) > horizon)
  assert.deepEqual(long.rows.subarray(0, short.rows.length), short.rows)
  assert.deepEqual(long.differences.subarray(0, short.differences.length), short.differences)
  assert.equal(long.rows.at(-stride), (long.differences.length - 1) / 10)
  assert.ok(long.differences.every((d, i, a) => d <= cutoff && (!i || d >= a[i - 1])))
  assert.equal(warning(long.differences, 0), 0)
  assert.ok(warning(long.differences, long.rows.at(-stride)) > 0.5)
  assert.equal(warning(Float64Array.of(0, cutoff), 0.05), 0.5)
})

test('a pinned orbit can escape after the hover cutoff without losing agreement', () => {
  const orbit = integrate({ u: 330 / 512, v: -284 / 512 })
  assert.equal(orbit.next().value.reason, 'limit')
  const { value: long, done } = orbit.next()
  assert.ok(done)
  assert.equal(long.reason, 'escape')
  assert.ok(long.rows.at(-stride) > horizon)
  assert.equal(long.rows.at(-stride), (long.differences.length - 1) / 10)
  assert.ok(long.differences.at(-1) < cutoff)
})

test('local refinement visits every point once with interfaces first', () => {
  const grid = new Uint8Array(side * side).fill(pending)
  const center = { u: 0.2, v: -0.4 }
  assert.deepEqual(cell(center, 16, 16), center)
  near(cell(center, 17, 16).u - center.u, 1 / 4096)
  for (const step of [4, 2, 1]) {
    const jobs = level(grid, step)
    for (const { i } of jobs) {
      assert.equal(grid[i], pending)
      grid[i] = i % side < 16 ? 0 : 1
    }
    if (step === 2) assert.equal(jobs[0].i % side, 14)
    assert.equal(grid.filter(c => c !== pending).length, (32 / step + 1) ** 2)
  }
})
