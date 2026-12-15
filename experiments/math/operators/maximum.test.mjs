import test from 'node:test'
import assert from 'node:assert/strict'
import { compose } from './operator.ts'
import { fifthMaximum, observeArc } from './maximum.ts'
const close = (a, b, t = 2e-8) => assert.ok(Math.abs(a - b) < t, a + ' vs ' + b)

test('one solve supplies the fifth maximum, its motion and a path on a common domain', () => {
  const F = fifthMaximum()
  const s = 1.1,
    a = 1 / (2 - s * s),
    R = 2 * a - 1
  const L = F.orbit.linearize(s),
    u = L.value,
    du = L.push(1)
  close(u.time, 9 * Math.PI * a ** 1.5)
  close(du.time, 27 * Math.PI * s * a ** 2.5)
  close(u.height, R ** 2 / 2)
  close(du.height, R * 4 * s * a * a)
  close(u(1)[0], -R)
  close(du(1)[0], -4 * s * a * a)
  close(du(1)[1], 0)
  close(du(1)[2], 0)
  for (let i = 0; i < 5; i++) close(u((2 * i + 1) / 9)[0], -R)
  close(
    L.pull((q) => q.time + 2 * q(0.3)[0]),
    du.time + 2 * du(0.3)[0],
  )
  assert.equal(F.integrations(), 1)
  assert.throws(() => u(1.01), RangeError)
})

test('moving observation time agrees with fresh solves and step refinement', () => {
  const J = compose(
    observeArc((u) => u(0.372)[1] + u.height),
    fifthMaximum().orbit,
  )
  const fine = compose(
    observeArc((u) => u(0.372)[1] + u.height),
    fifthMaximum({ hmax: 0.06 }).orbit,
  )
  const x = 1.12,
    h = 1e-6
  const L = J.linearize(x)
  close(L.pull(1), L.push(1))
  close(L.pull(1), fine.linearize(x).pull(1))
  close(L.pull(1), (fine(x + h) - fine(x - h)) / (2 * h), 1e-6)
})

test('budget exhaustion and degeneracy are distinct', () => {
  assert.throws(() => fifthMaximum({ horizon: 12 }).orbit(1.1), /Unresolved/)
  assert.throws(() => fifthMaximum().orbit(1), /noncircular/)
  assert.throws(() => fifthMaximum().orbit.linearize(1 + 1e-8), /Ill-conditioned/)
})
