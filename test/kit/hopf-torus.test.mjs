import test from 'node:test'
import assert from 'node:assert/strict'
import { hopf, hopfTorus } from 'kit/math/lie'
import { model, project } from '../../demos/pinkall/model.ts'
import { FlatHopfTorus } from '../../src/math/hopf/FlatHopfTorus.ts'

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b)
const tau = 2 * Math.PI

test('signed spherical area, nonuniform speed and passage through both poles', () => {
  for (const latitude of [0, 0.38, -0.35])
    for (const sign of [-1, 1]) {
      const base = model(0, 1, latitude)
      const torus = hopfTorus(t => {
        const {
          point: [x, y, z],
          velocity: [u, v, w],
        } = base.loop(t + 0.1 * Math.sin(tau * t))
        const k = 1 + 0.1 * tau * Math.cos(tau * t)
        return { point: [z, sign * y, -x], velocity: [k * w, sign * k * v, -k * u] }
      }, sign * Math.PI)
      near(torus.length, tau * Math.cos(latitude))
      near(torus.phase, sign * Math.PI * (1 - Math.sin(latitude)))
      for (const s of [0, 0.12, 0.5, 0.84, 1]) {
        const q = hopf(torus.fiber(s).lift(0.37 * 2 * tau))
        const [x, y, z] = base.loop(s).point
        near(q[0], z)
        near(q[1], sign * y)
        near(q[2], -x)
      }
    }
})

test('wavy lift closes and converges with the independent discrete transport', () => {
  const t = model(0.48, 4, 0.17)
  for (const u of [0, 0.31, 0.79]) {
    const start = t.fiber(0).lift(2 * tau * u)
    t.fiber(1)
      .lift(2 * tau * u)
      .forEach((x, i) => near(x, start[i]))
    t.fiber(0.38)
      .lift(2 * tau * (u + 1))
      .forEach((x, i) => near(x, t.fiber(0.38).lift(2 * tau * u)[i]))
  }
  let previous = Infinity
  for (const samples of [256, 1024, 4096]) {
    const old = new FlatHopfTorus({ samples })
    old.update((v, out) => out.set(...t.loop(v).point))
    const error = Math.abs(t.length - old.length) + Math.abs(Math.sin((t.phase - old.holonomy) / 2))
    assert.ok(error < previous / 10)
    previous = error
  }
  assert.ok(previous < 1e-6)
})

test('the marked Gram matrix is preserved up to scale by a tilted window', () => {
  const t = model(0.53, 5, -0.11),
    h = 1e-6
  const dot = (x, y) => x.reduce((sum, a, i) => sum + a * y[i], 0)
  const diff = (a, b) => a.map((x, i) => (x - b[i]) / (2 * h))
  for (const v of [0.03, 0.45, 0.97])
    for (const window of [null, 0.16]) {
      function f(u, v) {
        const q = t.fiber(v).lift(2 * tau * u)
        return window === null ? q : project(q, window)
      }
      const u = 0.32
      const a = diff(f(u + h, v), f(u - h, v)),
        b = diff(f(u, v + h), f(u, v - h))
      const scale = dot(a, a) / tau ** 2
      if (window === null) near(scale, 1)
      near(dot(a, b) / scale, -tau * t.phase, 2e-5)
      near(dot(b, b) / scale, t.phase ** 2 + (t.length / 2) ** 2, 2e-5)
    }
})
