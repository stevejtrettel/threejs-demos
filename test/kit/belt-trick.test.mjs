import assert from 'node:assert/strict'
import test from 'node:test'
import { distance, norm } from 'kit/math'
import { SO3, SU2 } from 'kit/math/lie'
import {
  FULL,
  LENGTH,
  onward,
  passThrough,
  path,
  ribbon,
  SIDE,
  twist,
  WIDTH,
} from '../../demos/belt-trick/model.ts'

const { PI, cos, sin } = Math
const close = (x, y, eps = 1e-9) => assert.ok(Math.abs(x - y) <= eps, `${x} and ${y}`)
const near = (p, q, eps = 1e-9) => close(distance(p, q), 0, eps)
const turns = [0, 0.7, PI, 2 * PI, 9, FULL - 0.01, FULL]

test('The path stays on the sphere between fixed ends while the ribbon is passed around', () => {
  for (const turn of turns)
    for (const pass of [0, 0.2, 0.5, 0.9, 1]) {
      const at = path({ turn, pass })
      for (const s of [0, 0.3, 0.8, 1]) close(norm(at(s)), 1)
      near(at(0), [1, 0, 0])
      near(at(1), [cos(turn / 2), sin(turn / 2), 0])
    }
})

test('Passing it around takes two full turns off the twist', () => {
  for (const turn of turns)
    for (const s of [0.1, 0.45, 0.9]) {
      const twisted = angle => {
        const [w, x] = SU2.exp([1, 0, 0], angle * s)
        return [w, x, 0]
      }
      near(path({ turn, pass: 0 })(s), twisted(turn))
      near(path({ turn, pass: 1 })(s), twisted(turn - FULL))
    }
  assert.equal(twist({ turn: FULL, pass: 1 }), 'none')
  assert.equal(twist({ turn: 2 * PI, pass: 1 }), '−360°')
})

test('Nothing jumps on the way, also when the loop shrinks to a point', () => {
  for (const turn of turns)
    for (let pass = 0; pass < 1; pass += 0.02)
      for (const s of [0.2, 0.5, 0.7])
        close(
          distance(path({ turn, pass })(s), path({ turn, pass: Math.min(1, pass + 1e-4) })(s)),
          0,
          0.05,
        )
})

test('The ribbon ends flat after two turns, and the block never moves', () => {
  const block = ribbon({ turn: FULL, pass: 0 }).end
  for (const pass of [0, 0.3, 0.5, 1]) {
    const { point, end } = ribbon({ turn: FULL, pass })
    for (const t of [-1, 0, 1]) {
      near(point(0, t), [0, 0, (t * WIDTH) / 2])
      near(point(1, t), [LENGTH - SIDE, 0, (t * WIDTH) / 2])
    }
    end.forEach((row, i) => near(row, block[i]))
  }
  const flat = ribbon({ turn: FULL, pass: 1 }).point
  for (const s of [0.2, 0.6]) near(flat(s, -1), [(LENGTH - SIDE) * s, 0, -WIDTH / 2])
  // After one turn the block looks the same too, but the ribbon does not come free.
  ribbon({ turn: 2 * PI, pass: 0 }).end.forEach((row, i) => near(row, SO3.identity[i]))
  const twisted = ribbon({ turn: 2 * PI, pass: 1 }).point
  assert.ok(Math.min(...[0.3, 0.5, 0.7].map(s => twisted(s, 1)[2])) < -0.1)
})

test('It never meets itself or the block, and it does go around the block', () => {
  for (const turn of [2 * PI, 10, FULL]) {
    let farthest = 0
    for (let pass = 0; pass <= 1; pass += 0.025) {
      const { point } = ribbon({ turn, pass })
      const line = Array.from({ length: 161 }, (_, i) => point(i / 160, 0))
      line.forEach((p, i) => {
        farthest = Math.max(farthest, p[0])
        // Different places keep different distances from the block.
        const radius = distance(p, [LENGTH, 0, 0])
        close(radius, LENGTH - ((LENGTH - SIDE) * i) / 160)
        assert.ok(p[0] > -1e-9) // on this side of the wall
      })
    }
    assert.ok(farthest > LENGTH + 2 * SIDE, `${farthest}`)
  }
})

test('Dragging a place of the path takes the path there', () => {
  for (const turn of [1.5, 2 * PI, 11]) {
    for (const pass of [0.2, 0.7]) {
      const place = path({ turn, pass })(0.4)
      close(passThrough({ turn, pass: 0 }, place).pass, pass)
    }
  }
  assert.equal(passThrough({ turn: 3, pass: 0.1 }, [0, 0.6, -0.8]).pass, 0)
})

test('Left alone it turns, passes, and comes back to the beginning', () => {
  for (const [turnsBefore, first] of [
    ['One turn', 2 * PI],
    ['Two turns', FULL],
  ]) {
    let pose = { turn: 0, pass: 0 }
    let passedAt
    let time = 0
    do {
      const next = onward(pose, 1 / 60, turnsBefore)
      if (pose.pass === 0 && next.pass > 0) passedAt = pose.turn
      pose = next
      time += 1 / 60
    } while ((pose.turn > 0 || pose.pass > 0) && time < 90)
    close(passedAt, first)
    assert.ok(time > 10 && time < 60, `${time} seconds`)
  }
})
