import assert from 'node:assert/strict'
import test from 'node:test'
import { makeModel } from '../../kit/page/core/model.ts'
import { randomNumbers } from './random.ts'

const page = () => makeModel(() => {})

test('Two inputs changed at once are seen together, once', () => {
  const p = page()
  const a = p.control('A', 1)
  const d = p.control('D', 3)
  let runs = 0
  const b = p.step('B', [a], a => 2 * a)
  const c = p.step('C', [a, d], (a, d) => a + d)
  const e = p.step('E', [b, c], (b, c) => {
    runs++
    return b + c
  })
  assert.equal(e.value, 6)
  runs = 0
  p.edit('both', () => {
    a.set(2)
    d.set(5)
  })
  assert.deepEqual([e.value, runs], [11, 1])
  p.edit('there and back', () => {
    a.set(9)
    a.set(2)
  })
  assert.deepEqual([e.value, runs], [11, 1])
})

test('A drawing that fails takes back those already made', () => {
  const p = page()
  const a = p.control('a', 1)
  const screen: Record<string, number> = {}
  const cleaned: string[] = []
  p.drawing(
    'first',
    [a],
    a => a,
    0,
    value => {
      const old = screen.first
      screen.first = value
      return () => {
        cleaned.push(`${old}`)
      }
    },
  )
  p.drawing(
    'second',
    [a],
    a => a,
    0,
    value => {
      screen.second = value
      if (value > 2) throw new RangeError('cannot draw')
    },
  )
  p.settle()
  a.set(4)
  assert.deepEqual(screen, { first: 1, second: 1 })
  // What was drawn for 4 is cleaned up, and the drawing for 1 is not.
  assert.deepEqual(cleaned, ['undefined', '4'])
  assert.equal(p.failure?.label, 'second')
  a.set(2)
  assert.deepEqual(screen, { first: 2, second: 2 })
})

test('A failed press of a button leaves states alone and says why', () => {
  const p = page()
  const x = p.state('x', [], () => 1)
  p.step('root', [x], x => {
    if (x < 0) throw new RangeError('below 0')
    return x
  })
  p.edit('Jump', () => x.set(-1))
  assert.equal(x.value, 1)
  assert.equal(p.failure, undefined)
  assert.equal(p.problem?.message, 'below 0')
  assert.equal(p.canUndo, false)
  p.edit('Move', () => x.set(2))
  assert.equal(p.problem, undefined)
})

test('A drag may pass through a place that does not work', () => {
  const p = page()
  const x = p.state('x', [], () => 1)
  const inverse = p.step('1/x', [x], x => {
    if (x === 0) throw new RangeError('no inverse')
    return 1 / x
  })
  const hand = p.take(x)
  hand.move(() => 0)
  p.settle()
  assert.deepEqual([x.value, inverse.value], [1, 1])
  assert.equal(p.failure?.label, '1/x')
  hand.move(x => x - 2) // from 0, where the hand was
  p.settle()
  assert.deepEqual([x.value, inverse.value], [-2, -0.5])
  hand.move(() => 0)
  hand.release()
  assert.deepEqual([x.value, inverse.value], [-2, -0.5])
  p.undo()
  assert.equal(x.value, 1) // the whole drag is one undo
})

test('A motion that cannot go on stops where it last worked', () => {
  const p = page()
  const x = p.state('x', [], () => 0)
  p.step('wall', [x], x => {
    if (x > 2) throw new RangeError('hit the wall')
    return x
  })
  const run = p.motion('Run', x, [], (x, dt) => x + dt)
  for (let i = 0; i < 5; i++) p.tick(1)
  assert.equal(x.value, 2)
  assert.equal(run.running, false)
  assert.equal(p.problem?.message, 'hit the wall')
  assert.equal(p.failure, undefined)
})

test('Time waits while a control asks for something impossible', () => {
  const p = page()
  const a = p.control('a', 1)
  const t = p.state('t', [], () => 0)
  p.step('root', [a], a => {
    if (a < 0) throw new RangeError('negative')
    return a
  })
  const run = p.motion('Run', t, [], (t, dt) => t + dt)
  p.tick(1)
  a.set(-1)
  p.tick(1)
  assert.equal(t.value, 1)
  assert.equal(run.running, true)
  a.set(2)
  p.tick(1)
  assert.equal(t.value, 2)
})

test('Undo of one thing leaves another running', () => {
  const p = page()
  const point = p.state('point', [], () => 0)
  const sweep = p.state('sweep', [], () => 0)
  const run = p.motion('Sweep', sweep, [], (s, dt) => s + dt)
  p.tick(1)
  point.set(5)
  p.tick(1)
  p.undo()
  assert.deepEqual([point.value, sweep.value, run.running], [0, 2, true])
})

test('Undo of a slider brings back what the slider restarted', () => {
  const p = page()
  const radius = p.control('radius', 1)
  const trip = p.state('trip', [radius], () => 'start')
  trip.set('a long way')
  radius.set(2)
  assert.equal(trip.value, 'start')
  p.undo()
  assert.deepEqual([radius.value, trip.value], [1, 'a long way'])
})

test('Undo brings a state back although the step it starts from makes a new object', () => {
  const p = page()
  const a = p.control('a', 1)
  const metric = p.step('metric', [a], a => ({ a }))
  const path = p.state('path', [metric], () => 'start')
  path.set('a long way')
  a.set(2)
  assert.equal(path.value, 'start')
  p.undo()
  assert.equal(path.value, 'a long way')
})

test('A drag during a run leaves the run before it as an undo of its own', () => {
  const p = page()
  const x = p.state('x', [], () => 0)
  const run = p.motion('Run', x, [], (x, dt) => x + dt)
  for (let i = 0; i < 3; i++) p.tick(1)
  const hand = p.take(x)
  hand.move(x => x + 100)
  hand.release()
  run.stop()
  assert.equal(x.value, 103)
  p.undo()
  assert.equal(x.value, 3)
  p.undo()
  assert.equal(x.value, 0)
})

test('Taking hold of a value stops what moved it', () => {
  const p = page()
  const cut = p.control('cut', 0)
  const run = p.motion('Slide', cut, [], (cut, dt) => cut + dt)
  p.tick(1)
  const hand = p.take(cut)
  assert.equal(run.running, false)
  hand.move(() => 5)
  hand.release()
  p.tick(1)
  assert.equal(cut.value, 5)
  p.undo()
  assert.equal(cut.value, 1)
  p.undo()
  assert.equal(cut.value, 0)
})

test('Undo of a choice does not stop what plays by itself', () => {
  const p = page()
  const orbit = p.state('orbit', [], () => 0)
  const time = p.state('time', [orbit], () => 0)
  const play = p.motion('Play', time, [], (time, dt) => time + dt)
  p.tick(1)
  orbit.set(34)
  for (let i = 0; i < 3; i++) p.tick(1)
  p.undo()
  assert.deepEqual([orbit.value, time.value, play.running], [0, 1, true])
})

test('Starting again is one edit that puts everything back', () => {
  const p = page()
  const a = p.control('a', 1)
  const x = p.state('x', [a], a => a)
  const run = p.motion('Run', x, [], (x, dt) => x + dt)
  p.tick(1)
  a.set(3)
  x.set(10)
  run.stop()
  p.reset()
  assert.deepEqual([a.value, x.value, run.running], [1, 1, true])
  p.undo()
  assert.deepEqual([a.value, x.value], [3, 10])

  p.step('root', [a], a => {
    if (a < 0) throw new RangeError('negative')
    return a
  })
  p.settle()
  a.set(-1)
  assert.ok(p.failure)
  p.reset()
  assert.equal(p.failure, undefined)
  assert.equal(a.value, 1)
})

test('A motion that changes nothing makes no undo of its own', () => {
  const p = page()
  const distance = p.control('distance', 1)
  const film = p.state('film', [distance], () => 'whole', {
    carry: (old, [distance]) => (distance > 1.3 ? 'broken' : old),
  })
  p.motion('Wait', film, [], film => film)
  p.settle()
  const change = (what: () => void) => {
    what()
    p.settle()
    p.tick(0.01)
    return [distance.value, film.value]
  }
  change(() => distance.set(2))
  change(() => distance.set(1))
  assert.deepEqual(
    change(() => film.set('whole')),
    [1, 'whole'],
  )
  assert.deepEqual(
    [1, 2, 3].map(() => change(p.undo)),
    [
      [1, 'broken'],
      [2, 'broken'],
      [1, 'whole'],
    ],
  )
})

test('A button that sets a value and starts its motion is one undo', () => {
  const p = page()
  const x = p.state('x', [], () => 5)
  const fall = p.motion('Fall', x, [], (x, dt) => x + dt, { running: false })
  p.edit('Drop', () => {
    x.set(0)
    fall.start()
  })
  p.tick(1)
  p.tick(1)
  assert.equal(x.value, 2)
  p.undo()
  assert.deepEqual([x.value, fall.running, p.canUndo], [5, false, false])
  p.redo()
  assert.deepEqual([x.value, p.canRedo], [2, false])
})

test('A button that moves a motion on by one step can be undone', () => {
  const p = page()
  const x = p.state('x', [], () => 5)
  const y = p.control('y', 0)
  const walk = p.motion('Walk', x, [], (x, dt) => x + dt, { running: false })
  p.edit('Step', () => walk.advance(1))
  p.edit('Step', () => {
    walk.advance(1)
    y.set(1)
  })
  assert.deepEqual([x.value, y.value], [7, 1])
  p.undo()
  assert.deepEqual([x.value, y.value], [6, 0])
  p.undo()
  assert.equal(x.value, 5)
})

test('While a value is held, nothing else makes an undo of it', () => {
  const p = page()
  const x = p.state('x', [], () => 0)
  const run = p.motion('Run', x, [], (x, dt) => x + dt, { running: false })
  const hand = p.take(x)
  hand.move(() => 10)
  run.start() // with another finger
  assert.equal(run.running, false)
  x.set(15)
  run.advance(1)
  assert.equal(x.value, 16)
  hand.move(() => 20)
  hand.release()
  p.undo()
  assert.deepEqual([x.value, p.canUndo], [0, false])
})

test('A button does all of its work or none, even if it reads a value on the way', () => {
  const p = page()
  const x = p.state('x', [], () => 0)
  const y = p.state('y', [], () => 0)
  p.step('check', [y], y => {
    if (y > 2) throw new RangeError('too big')
  })
  p.edit('Both', () => {
    x.set(1)
    y.set(x.value + 5)
  })
  assert.deepEqual([x.value, y.value, p.canUndo], [0, 0, false])
  assert.match(p.problem!.message, /too big/)
})

test('A run that ends itself is one undo, with its last step', () => {
  const p = page()
  const x = p.state('x', [], () => 0)
  const run = p.motion(
    'Run',
    x,
    [],
    (x, dt) => {
      if (x + dt >= 3) run.stop()
      return x + dt
    },
    { running: false },
  )
  run.start()
  for (let i = 0; i < 5; i++) p.tick(1)
  assert.deepEqual([x.value, run.running], [3, false])
  p.undo()
  assert.deepEqual([x.value, p.canUndo], [0, false])
  p.redo()
  assert.equal(x.value, 3)
})

test('A button pressed during a run leaves the run before it as an undo of its own', () => {
  const p = page()
  const x = p.state('x', [], () => 0)
  p.motion('Run', x, [], (x, dt) => x + dt)
  for (let i = 0; i < 3; i++) p.tick(1)
  x.change(x => x + 100)
  p.tick(1)
  assert.equal(x.value, 104)
  for (const expected of [103, 3, 0]) {
    p.undo()
    assert.equal(x.value, expected)
  }
})

test('A button that throws leaves motion as it was', () => {
  const p = page()
  const x = p.state('x', [], () => 5)
  const run = p.motion('Run', x, [], (x, dt) => x + dt, { running: false })
  assert.throws(
    () =>
      p.edit('Go', () => {
        x.set(0)
        run.start()
        throw new RangeError('no')
      }),
    /no/,
  )
  p.tick(1)
  assert.deepEqual([x.value, run.running, p.canUndo], [5, false, false])
})

test('A step that answers later is refused', () => {
  const p = page()
  const slow = p.step('slow', [], async () => 3)
  assert.throws(() => slow.value, /slow: its answer comes later/)
})

test('carry is told the old and the new inputs', () => {
  const p = page()
  const a = p.control('a', 1)
  const b = p.control('b', 10)
  const s = p.state('s', [a, b], () => '', { carry: (_old, now, before) => `${before} → ${now}` })
  p.settle()
  b.set(20)
  assert.equal(s.value, '1,10 → 1,20')
})

// A random page and random things done to it, compared with a plain account of what should happen.
// Two controls and a point feed a chain of steps, some of which refuse some values.
test('Random pages always show one set of values that works', () => {
  let failures = 0
  let undos = 0
  for (let trial = 0; trial < 400; trial++) {
    const random = randomNumbers(trial * 7919 + 1)
    const p = page()
    const a = p.control('a', 0)
    const b = p.control('b', 0)
    const point = p.state('point', [a], a => ({ start: a, moves: 0 }), {
      carry: (old, [a]) => ({ start: a, moves: old.moves }),
    })
    // The page as three numbers, and the same steps as one plain function of them.
    interface Shown {
      a: number
      b: number
      moves: number
    }
    const shape = Array.from({ length: 6 }, () => ({
      from: [random.below(3), random.below(3)],
      bad: random.below(7),
    }))
    const rule = (bad: number) => (x: number, y: number) => {
      const sum = (x + 2 * y) % 7
      if (sum === bad && bad > 0) throw new RangeError('refused')
      return sum
    }
    const known = [a, b, p.step('point number', [point], q => q.start + q.moves)]
    const drawn: number[] = []
    shape.forEach(({ from, bad }, i) => {
      // Each step reads two of the three values just before it.
      const [first, second] = from.map(k => known[known.length - 1 - k]!) as [
        (typeof known)[0],
        (typeof known)[0],
      ]
      const next = p.step(`step ${i}`, [first, second], rule(bad))
      p.drawing(
        `picture ${i}`,
        [next],
        x => x,
        -1,
        x => {
          drawn[i] = x
        },
      )
      known.push(next as (typeof known)[0])
    })
    const expected = ({ a, b, moves }: Shown) => {
      const values = [a, b, a + moves]
      for (const { from, bad } of shape) {
        const [x, y] = from.map(k => values[values.length - 1 - k]!) as [number, number]
        values.push(rule(bad)(x, y))
      }
      return values
    }
    const works = (state: Shown) => {
      try {
        expected(state)
        return true
      } catch {
        return false
      }
    }

    let asked: Shown = { a: 0, b: 0, moves: 0 }
    if (!works(asked)) continue
    let shown = asked
    p.settle()
    const before: Shown[] = [] // what undo should return to
    for (let i = 0; i < 40; i++) {
      const choice = random.next()
      if (choice < 0.3 || choice > 0.85) {
        const name = choice < 0.15 || choice > 0.92 ? 'a' : 'b'
        const value = random.below(9)
        if (value !== asked[name]) before.push(asked)
        asked = { ...asked, [name]: value }
        ;(name === 'a' ? a : b).set(value)
      } else if (choice < 0.65) {
        point.change(q => ({ ...q, moves: q.moves + 1 }))
        const next = { ...asked, moves: asked.moves + 1 }
        // A state goes back when the page cannot follow. A control does not.
        if (works(next)) {
          before.push(asked)
          asked = next
        }
      } else {
        // Undo does not stop at a setting that was refused.
        let back = before.pop()
        while (back && !works(back)) back = before.pop()
        assert.equal(p.undo(), back !== undefined)
        if (back) {
          asked = back
          undos++
        }
      }
      if (works(asked)) shown = asked
      else failures++
      const values = expected(shown)
      assert.deepEqual(
        known.map(k => k.value),
        values,
        `trial ${trial}, action ${i}`,
      )
      assert.deepEqual(drawn, values.slice(3))
      assert.deepEqual([p.asked(a), p.asked(b)], [asked.a, asked.b])
      assert.equal(p.failure !== undefined, !works(asked))
    }
  }
  assert.ok(failures > 500 && undos > 500, `only ${failures} failures and ${undos} undos`)
})

test('Undo and redo retrace any mixture of drags, sliders and runs', () => {
  for (let trial = 0; trial < 600; trial++) {
    const random = randomNumbers(trial * 104729 + 7)
    const p = page()
    const speed = p.control('speed', 1)
    const x = p.state('x', [], () => 0)
    const y = p.state('y', [x], x => [x, 0] as const, {
      carry: ([, own], [x]) => [x, own] as const,
    })
    const run = p.motion('Run', x, [speed], (x, dt, speed) => x + speed * dt, { running: false })
    const now = () => JSON.stringify([speed.value, x.value, y.value])
    const seen = [now()]
    const note = () => {
      if (seen.at(-1) !== now()) seen.push(now())
    }
    for (let i = 0; i < 30; i++) {
      const choice = random.next()
      if (choice < 0.25) speed.set(1 + random.below(5))
      else if (choice < 0.5) {
        const hand = p.take(x)
        for (let k = 0; k < 3; k++) hand.move(x => x + random.below(3))
        hand.release()
      } else if (choice < 0.7) y.change(([x, own]) => [x, own + 1])
      else {
        run.start()
        for (let k = 0; k < 3; k++) p.tick(1)
        run.stop()
      }
      note()
    }
    const end = now()
    for (const expected of seen.slice(0, -1).reverse()) {
      assert.ok(p.undo())
      assert.equal(now(), expected, `trial ${trial}`)
    }
    assert.equal(p.undo(), false)
    while (p.redo());
    assert.equal(now(), end)
  }
})
