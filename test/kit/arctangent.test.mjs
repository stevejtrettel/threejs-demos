import test from 'node:test'
import assert from 'node:assert/strict'
import { EvaluationError } from 'kit/math'
import {
  real,
  space,
  formula,
  scalar,
  compose,
  evaluate,
  linearize,
  partial,
  differential,
  valueAndGradient,
  jacobian,
  hessianAction,
  jet,
  series,
  taylor,
  elementSum,
  emit,
  emitElementSum,
} from 'kit/math/functions'

const plane = space('plane', 2)
const angle = scalar(plane, (x, y) => y.atan2(x))
const load = async text =>
  (await import('data:text/javascript,' + encodeURIComponent(text))).default
const close = (a, b, tolerance = 1e-12) =>
  assert.ok(Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(b)), `${a} is not ${b}`)
const closeAll = (a, b, tolerance) => {
  assert.equal(a.length, b.length)
  for (let i = 0; i < a.length; i++) close(a[i], b[i], tolerance)
}

// A point in each quadrant, on each axis, and one on the branch cut.
const points = [
  [1, 2],
  [-2, 1],
  [-1, -3],
  [3, -1],
  [2, 0],
  [0, 2],
  [0, -2],
  [-2, 0],
]

test('the value is the angle in every quadrant, interpreted and generated', async () => {
  const generated = await load(emit(angle))
  const out = new Float64Array(1)
  for (const r of [1e-3, 1, 1e3])
    for (const t of [-3, -Math.PI / 2, -1, 0, 1, Math.PI / 2, 3]) {
      const point = Float64Array.of(r * Math.cos(t), r * Math.sin(t))
      close(evaluate(angle, point)[0], t)
      generated(point, out)
      close(out[0], t)
    }
  close(
    evaluate(
      scalar(real, t => t.atan()),
      [-1],
    )[0],
    -Math.PI / 4,
  )
})

test('forward, reverse, Taylor and generated derivatives are (x dy − y dx)/r²', async () => {
  const generated = await load(emit(valueAndGradient(angle)))
  for (const [x, y] of points) {
    const r2 = x * x + y * y
    const expected = [-y / r2, x / r2]
    const L = linearize(angle, [x, y])
    closeAll([L.push([1, 0])[0], L.push([0, 1])[0]], expected)
    closeAll(L.pull([1]), expected)
    closeAll(evaluate(differential(angle), [x, y]), expected)
    closeAll(evaluate(jacobian(angle, 'push'), [x, y]), expected)
    closeAll(evaluate(jacobian(angle, 'pull'), [x, y]), expected)
    const j = jet(angle, [x, y], 1)
    closeAll([j.partial(1, 0)[0], j.partial(0, 1)[0]], expected)
    const out = new Float64Array(3)
    generated(Float64Array.of(x, y), out)
    closeAll(out, [Math.atan2(y, x), ...expected])
  }
})

test('higher Taylor coefficients agree with repeated partials and with log', () => {
  // The angle and log r are the two parts of log(x + iy), so
  // ∂y angle = ∂x log r and ∂x angle = −∂y log r at every order.
  const logRadius = scalar(plane, (x, y) => x.square().add(y.square()).log().mul(0.5))
  for (const point of points) {
    const a = jet(angle, point, 5)
    const l = jet(logRadius, point, 5)
    for (let i = 0; i <= 4; i++)
      for (let k = 0; i + k <= 4; k++) {
        close(a.partial(i, k + 1)[0], l.partial(i + 1, k)[0], 1e-10)
        close(a.partial(i + 1, k)[0], -l.partial(i, k + 1)[0], 1e-10)
      }
    const third = partial(partial(partial(angle, 0), 1), 1)
    close(evaluate(third, point)[0], a.partial(1, 2)[0], 1e-10)
  }
})

test('the arctangent series is t − t³/3 + t⁵/5 − ...', () => {
  const arctangent = jet(
    scalar(real, t => t.atan()),
    [0],
    9,
  )
  for (let n = 0; n <= 9; n++)
    close(arctangent.coefficient(n)[0], n % 2 ? (-1) ** ((n - 1) / 2) / n : 0)
})

test('a composite agrees across modes and with differences', () => {
  const inner = formula(plane, plane, (u, v) => [u.mul(v).cos().add(u), v.exp().sub(u.square())])
  const f = compose(angle, inner)
  const point = [0.7, -0.4]
  const direction = [0.3, 1.1]
  const at = h =>
    evaluate(
      f,
      point.map((x, i) => x + h * direction[i]),
    )[0]
  const h = 1e-3
  const first = (8 * (at(h) - at(-h)) - (at(2 * h) - at(-2 * h))) / (12 * h)
  const second = (-at(2 * h) + 16 * at(h) - 30 * at(0) + 16 * at(-h) - at(-2 * h)) / (12 * h * h)

  const along = series(f, point, direction, 3)
  const L = linearize(f, point)
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1]
  close(along.partial(1)[0], first, 1e-9)
  close(along.partial(2)[0], second, 1e-7)
  close(L.push(direction)[0], along.partial(1)[0])
  close(dot(L.pull([1]), direction), along.partial(1)[0])
  close(dot(evaluate(hessianAction(f), [...point, ...direction]), direction), along.partial(2)[0])
  close(
    jet(f, point, 3).partial(2, 1)[0],
    evaluate(partial(partial(partial(f, 0), 0), 1), point)[0],
    1e-10,
  )
})

test('the value jumps by 2π across the cut and the derivative does not', () => {
  assert.equal(evaluate(angle, [-1, 0])[0], Math.PI)
  assert.equal(evaluate(angle, [-1, -0])[0], -Math.PI)
  close(evaluate(angle, [-1, 1e-9])[0] - evaluate(angle, [-1, -1e-9])[0], 2 * Math.PI, 1e-8)
  closeAll(linearize(angle, [-1, 1e-9]).pull([1]), linearize(angle, [-1, -1e-9]).pull([1]), 1e-8)
})

test('the origin has no angle in any mode, and evaluators recover afterwards', async () => {
  const isOrigin = error => {
    assert.ok(error instanceof EvaluationError)
    assert.equal(error.problem.operation, 'atan2')
    return true
  }
  const generated = await load(emit(angle))
  const plan = taylor(angle, 3)
  for (const origin of [
    [0, 0],
    [-0, 0],
    [0, -0],
  ]) {
    assert.throws(() => evaluate(angle, origin), isOrigin)
    assert.throws(() => generated(Float64Array.from(origin), new Float64Array(1)), isOrigin)
    assert.throws(() => linearize(angle, origin), EvaluationError)
    assert.throws(() => plan.at(origin), RangeError)
  }
  close(plan.at([1, 2]).partial(1, 2)[0], jet(angle, [1, 2], 3).partial(1, 2)[0])
})

test('a radius too large to square is refused, not differentiated to zero', () => {
  const far = [1e200, 1e200]
  close(evaluate(angle, far)[0], Math.PI / 4)
  assert.throws(() => linearize(angle, far), EvaluationError)
  assert.throws(() => jet(angle, far, 1), RangeError)
})

test('indexed sums of angles agree in portable and generated kernels', async () => {
  const pair = scalar(plane, (a, b) => b.atan2(a))
  const indices = Uint32Array.of(0, 1, 1, 2)
  const x = Float64Array.of(1, -2, 3)
  for (const bind of [elementSum(pair, 1), await load(emitElementSum(pair, 1))]) {
    const gradient = new Float64Array(3)
    close(bind(3, indices)(x, gradient), Math.atan2(-2, 1) + Math.atan2(3, -2))
    closeAll(gradient, [2 / 5, 1 / 5 - 3 / 13, -2 / 13])
  }
})
