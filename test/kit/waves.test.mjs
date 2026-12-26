import test from 'node:test'
import assert from 'node:assert/strict'
import {
  width as w,
  height as h,
  pad,
  viewWidth,
  viewHeight,
  courant,
  defaults,
  plate,
  pulse,
  step,
  drive,
} from '../../demos/waves/model.ts'
const empty = () => new Float32Array(w * h * 4)
const memory = () => new Float32Array(w * h * 2)
function evolve(mask, nine) {
  const a = empty(),
    b = empty(),
    m = memory(),
    out = memory()
  return {
    a,
    pair(f = 0, g = 0) {
      step(a, b, mask, f, nine, m, out)
      step(b, a, mask, g, nine, out, m)
    },
  }
}
for (const nine of [false, true])
  test((nine ? 'Nine' : 'Five') + '-point standing wave follows discrete dispersion', () => {
    const { a, pair } = evolve(plate({ ...defaults, scene: 'Pulse', absorbing: false }), nine)
    const kx = (9 * Math.PI) / (viewWidth - 1),
      ky = (6 * Math.PI) / (viewHeight - 1)
    const X = Math.cos(kx),
      Y = Math.cos(ky)
    const omega = Math.acos(1 + 0.5 * courant ** 2 * (nine ? X + Y + X * Y - 3 : 2 * (X + Y) - 4))
    function mode(i) {
      const x = (i % w) - pad,
        y = Math.floor(i / w) - pad
      return x <= 0 || x >= viewWidth - 1 || y <= 0 || y >= viewHeight - 1
        ? 0
        : Math.sin(x * kx) * Math.sin(y * ky)
    }
    for (let i = 0; i < w * h; i++) {
      a[i * 4] = mode(i)
      a[i * 4 + 1] = a[i * 4] * Math.cos(omega)
    }
    for (let j = 0; j < 60; j++) pair()
    let error = 0
    for (let i = 0; i < w * h; i++)
      error = Math.max(error, Math.abs(a[4 * i] - mode(i) * Math.cos(120 * omega)))
    assert.ok(error < 0.00001, String(error))
  })
// Compare the trace back at the source to one translated to the center.
// The centered reference cannot have received a reflected front yet.
for (const nine of [false, true])
  test('outgoing pulse at each edge, ' + (nine ? 9 : 5) + '-point stencil', () => {
    const mask = plate({ ...defaults, scene: 'Pulse' })
    const { a, pair } = evolve(mask, nine)
    const positions = [
      [pad + 55, h / 2],
      [w - pad - 56, h / 2],
      [w / 2, pad + 55],
      [w / 2, h - pad - 56],
    ]
    // The two side pairs are well separated, but use independent releases
    // so a neighboring pulse cannot contaminate the return signal.
    const ref = []
    pulse(a, mask, w / 2, h / 2)
    for (let j = 0; j < 115; j++) {
      pair()
      ref.push(a[4 * (w / 2 + (h / 2) * w)])
    }
    for (const [x, y] of positions) {
      const trial = evolve(mask, nine)
      pulse(trial.a, mask, x, y)
      let peak = 0
      for (let j = 0; j < 115; j++) {
        trial.pair()
        peak = Math.max(peak, Math.abs(trial.a[4 * (x + w * y)] - ref[j]))
      }
      assert.ok(peak < 0.00008, 'reflected amplitude ' + peak)
    }
  })
test('two openings produce a symmetric transmitted wave with a fixed wall', () => {
  const mask = plate(defaults),
    { a, pair } = evolve(mask, true)
  for (let j = 0; j < 360; j += 2) pair(drive(j, 20), drive(j + 1, 20))
  let peak = 0
  for (let i = 0; i < w * h; i++) {
    if (!mask[i * 4]) assert.equal(Math.abs(a[i * 4]), 0)
    if (i % w > 145 + pad) peak = Math.max(peak, Math.abs(a[i * 4]))
    assert.ok(Math.abs(a[i * 4] - a[4 * ((h - 1 - Math.floor(i / w)) * w + (i % w))]) < 1e-5)
  }
  assert.ok(peak > 0.05)
})
