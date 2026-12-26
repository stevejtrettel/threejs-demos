import assert from 'node:assert/strict'
import test from 'node:test'
import { frameEdits, latestRequest } from 'kit/interactive'
import { study as geodesic } from '../../demos/associate-geodesic/model.ts'
import { drawing } from '../../demos/associate-geodesic/drawing.ts'
import { study as plate, amplitude } from '../../demos/field-sensor/model.ts'
import { space } from 'kit/math/functions'
import { complexFamily } from 'kit/math/continuation'

function clock() {
  const frames = new Map()
  let id = 0
  return {
    requestAnimationFrame(fn) {
      frames.set(id, fn)
      return id++
    },
    cancelAnimationFrame(id) {
      frames.delete(id)
    },
    frames,
    tick() {
      for (const [id, fn] of [...frames]) if (frames.delete(id)) fn()
    },
  }
}

test('merge edits, flush before a command, and ignore late callbacks even across retries', () => {
  const host = clock(),
    seen = []
  const updates = frameEdits(host, (patch, n) => {
    seen.push([patch, n])
    if (patch.fail) throw new Error('rejected')
    if (patch.more) updates.edit({ next: 1 })
  })
  const input = { angle: 1 }
  updates.edit(input)
  input.angle = 10
  updates.edit({ dv: 0.2 })
  updates.edit({ dv: 0.3 })
  const old = host.frames.get(0)
  assert.equal(host.frames.size, 1)
  assert.equal(seen.length, 0)
  updates.flush()
  updates.flush()
  assert.deepEqual(seen, [[{ angle: 1, dv: 0.3 }, 3]])
  updates.edit({ fail: true })
  old()
  assert.throws(() => host.tick(), /rejected/)
  assert.equal(updates.pending, false)
  updates.edit({ more: true })
  host.tick()
  assert.equal(updates.pending, true)
  host.tick()
  assert.deepEqual(seen.at(-1), [{ next: 1 }, 1])
  updates.edit({ skip: true })
  updates.cancel()
  assert.equal(host.frames.size, 0)
  updates.edit({})
  const [late] = host.frames.values()
  updates.dispose()
  updates.dispose()
  late()
  updates.edit({})
  assert.equal(host.frames.size, 0)
  assert.equal(seen.length, 4)
})

test('a burst of stretched bends and launches costs one integration and one tube pass', () => {
  const host = clock(),
    run = geodesic(),
    art = drawing(run.current, 48)
  const initial = run.current
  const frames = frameEdits(host, change => art.show(run.update(change), 48))
  try {
    for (let i = 1; i <= 100; i++) frames.edit({ angle: i / 100 })
    host.tick()
    assert.equal(run.current.shot, initial.shot)
    assert.equal(run.solves, 1)
    assert.equal(art.counts.tubePasses, 2)
    frames.edit({ stretch: 1.4 })
    for (let i = 1; i <= 100; i++) {
      frames.edit({ angle: i / 200 })
      frames.edit({ dv: -i / 500 })
    }
    assert.equal(run.solves, 1)
    host.tick()
    assert.deepEqual(run.current.inputs, { stretch: 1.4, angle: 0.5, dv: -0.2 })
    assert.equal(run.solves, 2)
    assert.equal(art.counts.tubePasses, 3)
    assert.equal(art.counts.blends, 3)
    assert.equal(art.counts.replacements, 0)
    const previous = run.current
    frames.edit({ angle: 2 })
    frames.edit({ dv: 0.3 })
    assert.throws(() => host.tick(), /range/)
    assert.equal(run.current, previous)
    assert.equal(run.solves, 2)
    frames.edit({ dv: 0.3 })
    host.tick()
    assert.equal(run.solves, 3)
  } finally {
    frames.dispose()
    art.dispose()
  }
})

test('a sensor command sees the latest settings, with one preparation for a combined edit', () => {
  const host = clock(),
    run = plate({ intervals: 16, contrast: 2, strength: 1 })
  const initial = run.current
  const frames = frameEdits(host, change => run.update(change))
  for (let i = 0; i < 100; i++) frames.edit({})
  host.tick()
  assert.equal(run.current, initial)
  assert.equal(run.solves, 1)
  frames.edit({ strength: 0.5 })
  frames.edit({ strength: 1.5 })
  host.tick()
  assert.equal(run.preparations, 1)
  assert.equal(run.solves, 2)
  frames.edit({ contrast: 0 })
  frames.edit({ intervals: 32 })
  frames.edit({ strength: 2 })
  frames.flush()
  assert.equal(run.preparations, 2)
  assert.equal(run.solves, 3)
  assert.ok(Math.abs(run.current.read.evaluate([0.5, 0.5]) - 2 * amplitude(32)) < 1e-12)
  const { forward, adjoint } = run.current.sensitivity([0.5, 0.5])
  assert.ok(Math.abs(forward - adjoint) < 1e-10)
  host.tick()
  assert.equal(run.solves, 5)
  const before = run.current
  assert.throws(() => run.update({ intervals: -1 }))
  assert.equal(run.current, before)
  assert.equal(run.intervals, 32)
})

test('cancel as soon as the input changes, before the replacement starts', () => {
  const left = latestRequest(),
    right = latestRequest()
  const first = left.start(),
    other = right.start()
  left.cancel()
  assert.equal(first(), false)
  const stale = left.start(),
    failed = left.start()
  assert.equal(stale(), false)
  assert.equal(left.pending, true)
  assert.equal(failed(), true)
  assert.equal(failed(), false)
  assert.equal(left.pending, false)
  const retry = left.start()
  left.dispose()
  assert.equal(retry(), false)
  assert.equal(left.start()(), false)
  assert.equal(other(), true)
})

test('continue z²=w around the origin in order, drawing just the final branch', () => {
  const z = space('z', 2),
    w = space('w', 2)
  const family = complexFamily(z, w, (x, y) => x.pow(2).sub(y))
  let branch = family.branch([1, 0], [1, 0])
  const host = clock(),
    seen = []
  const frames = frameEdits(host, ({ value }) => seen.push([...value]))
  for (const target of [
    [0, 1],
    [-1, 0],
    [0, -1],
    [1, 0],
  ]) {
    const step = branch.transport([[...branch.base], target])
    assert.ok(step.complete)
    branch = step.arrival
    frames.edit({ value: branch.value })
  }
  assert.equal(seen.length, 0)
  host.tick()
  assert.equal(seen.length, 1)
  assert.ok(Math.hypot(seen[0][0] + 1, seen[0][1]) < 1e-9)
})
