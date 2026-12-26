// The critic's ten numbered traps, from experiments/studio/critic/traps.check.ts on the branch
// claude/overnight-critic-b16fd2. Each was something the prototype got wrong without a word.
import assert from 'node:assert/strict'
import test from 'node:test'
import { makeModel } from '../../demos/_shared/page/core/model.ts'
import { balls, boxes, mesh, rods } from '../../demos/_shared/page/web/marks.ts'

const page = () => makeModel(() => {})

test('1. A failure leaves every step on the same inputs', () => {
  const p = page()
  const a = p.control('a', 1)
  const double = p.step('double', [a], a => 2 * a)
  const root = p.step('root', [a], a => {
    if (a > 2) throw new RangeError('too big')
    return Math.sqrt(a)
  })
  const both = p.step('both', [double, root], (d, r) => [d, r])
  assert.deepEqual(both.value, [2, 1])

  a.set(4)
  assert.deepEqual([a.value, double.value, root.value, both.value], [1, 2, 1, [2, 1]])
  assert.equal(p.asked(a), 4) // the control stays where it was put
  assert.equal(p.failure?.label, 'root')
  assert.equal(p.failure?.message, 'too big')

  a.set(0)
  assert.deepEqual(both.value, [0, 0])
  assert.equal(p.failure, undefined)
})

test('2. An input that a state survives keeps the undo history', () => {
  const p = page()
  const speed = p.control('speed', 1)
  const x = p.state('x', [speed], () => 0, { carry: old => old })
  x.change(x => x + 1)
  x.change(x => x + 1)
  speed.set(2)
  assert.equal(x.value, 2)
  p.undo()
  assert.deepEqual([speed.value, x.value], [1, 2])
  p.undo()
  assert.equal(x.value, 1)
  p.undo()
  assert.equal(x.value, 0)
})

test('3. A failed carry keeps the work and says why', () => {
  const p = page()
  const a = p.control('a', 1)
  const work = p.state('work', [a], () => 'fresh', {
    carry: () => {
      throw new RangeError('could not follow')
    },
  })
  work.set('an hour of work')
  a.set(2)
  assert.equal(work.value, 'an hour of work')
  assert.equal(a.value, 1)
  assert.equal(p.failure?.label, 'work')
  assert.equal(p.failure?.message, 'could not follow')
})

test('4. advance moves a state that is not running', () => {
  const p = page()
  const t = p.state('t', [], () => 0)
  const clock = p.motion('Clock', t, [], (t, dt) => t + dt, { running: false })
  p.tick(1)
  assert.equal(t.value, 0)
  clock.advance(1)
  assert.equal(t.value, 1)
  clock.start()
  p.tick(1)
  assert.equal(t.value, 2)
})

test('5. NaN does not pass through a step', () => {
  const p = page()
  const a = p.control('a', 4)
  const root = p.step('root', [a], Math.sqrt)
  const next = p.step('next', [root], r => [r + 1, 0])
  assert.deepEqual(next.value, [3, 0])
  a.set(-1)
  assert.deepEqual(next.value, [3, 0])
  assert.equal(p.failure?.label, 'root')
  assert.match(p.failure!.message, /NaN/)
})

test('6. Marks refuse NaN and name the first bad item', () => {
  const o = [0, 0, 0] as const
  const bad = [NaN, 0, 0] as const
  assert.throws(
    () =>
      rods(
        [
          [o, o],
          [o, bad],
        ],
        0.1,
        'red',
      ),
    /rod 1 .*\(NaN, 0, 0\)/,
  )
  assert.throws(() => boxes([[o, bad]], 'red'), /box 0 .*\(NaN, 0, 0\)/)
  assert.throws(() => balls([o, null, bad], 0.1, 'red'), /ball 2 .*\(NaN, 0, 0\)/)
  assert.throws(
    () => mesh([NaN, 0, 0, 1, 0, 0, 0, 1, 0], [0, 1, 2], 'red'),
    /corner 0 .*\(NaN, 0, 0\)/,
  )
})

test('7. A control refuses NaN', () => {
  const p = page()
  const a = p.control('a', 1)
  assert.throws(() => a.set(NaN), /NaN/)
  assert.equal(a.value, 1)
  assert.equal(p.problem?.label, 'a')
})

test('8. A step that returns an equal short list wakes nothing', () => {
  const p = page()
  const a = p.control('a', 1)
  let runs = 0
  const sign = p.step('sign', [a], a => [Math.sign(a)])
  p.step('after', [sign], () => {
    runs++
    return runs
  })
  p.settle()
  for (const next of [2, 3]) {
    a.set(next)
    p.settle()
  }
  assert.equal(runs, 1)
})

test('9. Every rule the page calls by itself must list what it reads', () => {
  const p = page()
  const speed = p.control('speed', 2)
  const x = p.state('x', [], () => 0)
  const unlisted = p.motion('Go', x, [], (x, dt) => x + speed.value * dt)
  unlisted.advance(1)
  assert.equal(x.value, 0)
  assert.equal(unlisted.running, false)
  assert.match(p.problem!.message, /reads “speed”, which is not in its list/)

  const listed = p.motion('Go', x, [speed], (x, dt, speed) => x + speed * dt)
  listed.advance(1)
  speed.set(3)
  listed.advance(1)
  assert.equal(x.value, 5)
  // What the reader does happens at one moment, so it may read anything.
  x.change(x => x + speed.value)
  assert.equal(x.value, 8)
})

test('10. A run is an undo of its own', () => {
  const p = page()
  const x = p.state('x', [], () => 0)
  const run = p.motion('Run', x, [], (x, dt) => x + dt)
  x.change(x => x + 100)
  for (let i = 0; i < 10; i++) p.tick(1)
  assert.equal(x.value, 110)
  p.undo()
  assert.equal(x.value, 100)
  assert.equal(run.running, false) // or it would leave at once
  p.undo()
  assert.equal(x.value, 0)
  p.redo()
  p.redo()
  assert.equal(x.value, 110)
})
