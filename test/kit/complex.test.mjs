import test from 'node:test'
import assert from 'node:assert/strict'
import {
  acos,
  asin,
  atan,
  complex,
  complexExpr,
  complexFormula,
  cos,
  cosh,
  exp,
  finite,
  homogeneous,
  I,
  infinity,
  log,
  parts,
  phaseColor,
  polynomial,
  pow,
  ratio,
  rational,
  sin,
  sinh,
  sqrt,
  tan,
  tanh,
} from '../../kit/math/complex/index.ts'
import { evaluate, formula, linearize, space } from '../../kit/math/functions/index.ts'
import { EvaluationError, sample, grid, surface } from '../../kit/math/index.ts'

const eps = Number.EPSILON

function close(z, w, tolerance = 4 * eps) {
  const error = z.sub(w).abs()
  const size = Math.max(complex(0).add(w).abs(), Number.MIN_VALUE)
  assert.ok(
    error <= tolerance * size,
    `${z.re} + ${z.im}i differs from ${w.re ?? w} + ${w.im ?? 0}i by ${error / size}`,
  )
}

// A repeatable scatter over many sizes and all four quadrants.
const points = Array.from({ length: 400 }, (_, k) => {
  const size = 10 ** (((k * 0.618034) % 1) * 6 - 4)
  const angle = k * 2.399963
  return complex(size * Math.cos(angle), size * Math.sin(angle))
})

test('published values from the GNU Scientific Library test suite', () => {
  close(log(complex(1, 1)), complex(0.3465735902799726547, 0.7853981633974483096))
  close(log(complex(1, -1)), complex(0.3465735902799726547, -0.7853981633974483096))
  close(log(complex(1, 100)), complex(4.605220183488258022, 1.560796660108231381))
  close(log(complex(-1000, -1)), complex(6.907755778981887052, -3.1405926539231263718))
  close(sin(complex(1, 5)), complex(62.44551846769653403, 40.09216577799840254))
})

test('arithmetic', () => {
  const z = complex(3, 4)
  assert.deepEqual(z.mul(complex(1, 2)), complex(-5, 10))
  assert.deepEqual(z.div(complex(1, 2)), complex(2.2, -0.4))
  assert.deepEqual(z.sub(1).add(I), complex(2, 5))
  assert.deepEqual(z.conj().neg(), complex(-3, 4))
  assert.equal(z.abs(), 5)
  assert.equal(I.arg(), Math.PI / 2)
  // Squaring either part of this divisor would overflow or underflow.
  for (const size of [1e-200, 1e200]) close(complex(size, size).div(complex(size, -size)), I)
})

test('division near the largest number neither vanishes nor overflows', () => {
  const large = 1.5e308
  close(complex(1e300).div(complex(large, large)), complex(1e-8 / 3, -1e-8 / 3))
  close(complex(1e300).div(complex(-large, large)), complex(-1e-8 / 3, -1e-8 / 3))
  close(complex(large, large).div(complex(2, 2)), large / 2)
  assert.throws(() => complex(large).div(0.5), EvaluationError)
})

test('powers agree with products, and integer powers with the general branch', () => {
  for (const z of points.filter(z => z.abs() > 0.1 && z.abs() < 10)) {
    close(z.pow(5), z.mul(z).mul(z).mul(z).mul(z), 20 * eps)
    close(z.pow(-3).mul(z.pow(3)), 1, 20 * eps)
    close(pow(z, 3), exp(log(z).mul(3)), 40 * eps)
    close(pow(z, 0.5), sqrt(z), 20 * eps)
  }
  assert.deepEqual(complex(0).pow(0), complex(1))
  assert.deepEqual(pow(0, 0.5), complex(0))
  close(pow(I, I), Math.exp(-Math.PI / 2))
})

test('inverse functions and classical identities', () => {
  for (const z of points) {
    close(exp(log(z)), z, 20 * eps)
    close(sqrt(z).pow(2), z)
    assert.ok(sqrt(z).re >= 0)
    close(sin(asin(z)), z, 40 * eps)
    close(tan(z), sin(z).div(cos(z)), 20 * eps)
    close(sinh(z), sin(z.mul(I)).div(I))
    close(cosh(z), cos(z.mul(I)))
    close(tanh(z), sinh(z).div(cosh(z)), 20 * eps)
    // acos is small near z = 1 and arbitrary near z = 0, so compare absolutely.
    assert.ok(
      asin(z)
        .add(acos(z))
        .sub(Math.PI / 2)
        .abs() < 1e-14,
    )
    const t = atan(z)
    // tan is ill-conditioned where atan is close to π/2.
    if (z.abs() < 10) close(tan(t), z, 200 * eps)
  }
})

test('small results keep their digits', () => {
  const z = complex(1e-12, 1e-13)
  for (const f of [sin, tan, asin, atan, sinh, tanh]) close(f(z), z)
  close(log(complex(1 + 2 ** -40, 0)), Math.log1p(2 ** -40))
  // Rounding |1 + 10⁻⁵i| first would spoil half the digits of its logarithm.
  const real = log(complex(1, 1e-5)).re
  assert.ok(Math.abs(real - Math.log1p(1e-10) / 2) < 1e-25)
  // Here |z|² − 1 = 2⁻⁹ + 2⁻²⁰ + 2⁻²² exactly.
  const near = log(complex(1 + 2 ** -10, 2 ** -11)).re
  assert.ok(Math.abs(near - Math.log1p(2 ** -9 + 2 ** -20 + 2 ** -22) / 2) < 1e-18)
  close(acos(complex(1 - 2 ** -40, 0)), 2 * Math.asin(Math.sqrt(2 ** -41)))
  close(tan(complex(1, 800)), I)
  close(tan(complex(1, -800)), I.neg())
})

test('atan is finite everywhere but at its two poles', () => {
  // Beside i, atan(i + ε) = π/4 + (i/2) log(2/ε) up to O(ε).
  close(atan(complex(1e-200, 1)), complex(Math.PI / 4, Math.log(2) / 2 + 100 * Math.log(10)))
  close(atan(complex(-1e-200, -1)), complex(-Math.PI / 4, -Math.log(2) / 2 - 100 * Math.log(10)))
  close(atan(complex(Number.MIN_VALUE, 1)), complex(Math.PI / 4, (1075 * Math.log(2)) / 2))
  close(atan(complex(0, 1e308)), Math.PI / 2)
  assert.throws(() => atan(I.neg()), EvaluationError)
})

test('each cut takes its stated value and jumps on the other side', () => {
  const beside = 1e-14
  // Function, point on the cut, step to the continuous side, exact value.
  const cuts = [
    [log, complex(-2), complex(0, beside), complex(Math.log(2), Math.PI)],
    [sqrt, complex(-4), complex(0, beside), complex(0, 2)],
    [z => pow(z, 1.5), complex(-1), complex(0, beside), complex(0, -1)],
    [asin, complex(2), complex(0, -beside), complex(Math.PI / 2, -Math.acosh(2))],
    [asin, complex(-2), complex(0, beside), complex(-Math.PI / 2, Math.acosh(2))],
    [acos, complex(2), complex(0, -beside), complex(0, Math.acosh(2))],
    [acos, complex(-2), complex(0, beside), complex(Math.PI, -Math.acosh(2))],
    [atan, complex(0, 2), complex(beside, 0), complex(Math.PI / 2, Math.log(3) / 2)],
    [atan, complex(0, -2), complex(-beside, 0), complex(-Math.PI / 2, -Math.log(3) / 2)],
  ]
  for (const [f, z, step, value] of cuts) {
    close(f(z), value, 1e-15)
    close(f(z.add(step)), value, 1e-13)
    assert.ok(f(z.sub(step)).sub(value).abs() > 1, `${f.name} should jump at ${z.re} + ${z.im}i`)
  }
})

test('the sign of a computed zero cannot change a branch', () => {
  const minusOne = complex(1).neg()
  const conjugate = complex(-1).conj()
  assert.deepEqual(minusOne, complex(-1))
  assert.deepEqual(conjugate, complex(-1))
  assert.equal(log(minusOne).im, Math.PI)
  assert.deepEqual(sqrt(minusOne), I)
  assert.deepEqual(sqrt(conjugate), I)
})

test('poles, zero divisors and overflow throw, and a sheet leaves a hole', () => {
  for (const f of [
    () => complex(1).div(0),
    () => log(0),
    () => pow(0, -1),
    () => pow(0, I),
    () => atan(I),
    () => exp(1000),
    () => complex(1e200).mul(1e200),
    () => complex(NaN),
    () => rational([1], [-1, 0, 1])(1),
  ])
    assert.throws(f, EvaluationError)
  assert.throws(() => I.pow(0.5), /integer power/)
  assert.throws(() => polynomial([]), /coefficient/)

  const f = rational([1], [-1, 0, 1])
  const modulus = surface([-2, 2], [-1, 1], (x, y) => [x, y, f(complex(x, y)).abs()])
  assert.equal(sample(modulus, grid(modulus.domain, { samples: [5, 3] })).issues.size, 2)
})

test('polynomials and rational functions', () => {
  const p = polynomial([-6, 11, -6, 1])
  for (const root of [1, 2, 3]) assert.deepEqual(p(root), complex(0))
  close(p(complex(1, 1)), complex(0, 1).mul(complex(-1, 1)).mul(complex(-2, 1)))
  assert.deepEqual(polynomial([I])(7), I)

  // A Möbius map of the upper half plane to the disk.
  const cayley = rational([I.neg(), 1], [I, 1])
  assert.deepEqual(cayley(I), complex(0))
  close(complex(cayley(5).abs()), 1)
  for (const z of points) close(cayley(z), z.sub(I).div(z.add(I)), 20 * eps)
  // The numerator alone would overflow.
  close(rational([1, 0, 0, 2], [5, 0, 1])(1e150), 2e150)
})

test('a rational function finds its poles and zeros at any size', () => {
  // 49 · (1/49) is not 1 in floating point, so dividing through by z would miss these.
  for (let a = -9; a <= 9; a++) {
    for (let b = -9; b <= 9; b++) {
      const root = complex(7 * a, 7 * b)
      const linear = [root.neg(), 1]
      assert.throws(() => rational([1], linear)(root), EvaluationError)
      assert.deepEqual(rational(linear, [1000, 1])(root), complex(0))
      close(rational([1], linear)(root.add(2 ** -20)), 2 ** 20)
    }
  }
  close(rational([0, 0, 0, 0, 1], [1, 0, 0, 0, 2])(complex(1e100, 1e100)), 0.5)
  close(rational([1], [0, 1])(1e300), 1e-300)
})

test('an argument that is not a number is a mistake and not a hole', () => {
  for (const wrong of [[1, 2], { re: 1, im: 2 }, infinity, '1', undefined]) {
    assert.throws(() => I.mul(wrong), TypeError)
    assert.throws(() => exp(wrong), TypeError)
    assert.throws(() => ratio(wrong, 1), TypeError)
  }
  const graph = surface([0, 1], [0, 1], (x, y) => [x, y, I.mul([x, y]).re])
  assert.throws(() => sample(graph, grid(graph.domain, { samples: [2, 2] })), TypeError)
})

test('one function runs on numbers and in a formula', () => {
  const functions = [
    z => z.pow(3).sub(z.mul(3)).add(1),
    z => z.mul(I).add(complex(2, -1)).div(z.pow(2).sub(I)),
    z => z.pow(-3).neg().sub(z),
    z => z.pow(0),
  ]
  for (const f of functions) {
    const symbolic = complexFormula(space('z', 2), space('w', 2), f)
    for (const z of [complex(0.3, -1.2), complex(-2, 0.1), complex(5, 4)]) {
      const [re, im] = evaluate(symbolic, [z.re, z.im])
      close(complex(re, im), f(z))
    }
  }
})

test('a formula with a pole fails there', () => {
  const inverse = complexFormula(space('z', 2), space('w', 2), z => z.pow(-1))
  assert.throws(() => evaluate(inverse, [0, 0]), EvaluationError)
  assert.throws(
    () => complexFormula(space('z', 2), space('w', 2), z => z.pow(1.5)),
    /integer power/,
  )
  assert.throws(() => complexFormula(space('z', 2), space('w', 2), z => z.add([0, 1])), /Complex/)
})

test('the derivative of a quotient is complex linear', () => {
  // d/dz (z² + i)/(z - 2) = (2z(z - 2) - z² - i)/(z - 2)²
  const f = complexFormula(space('z', 2), space('w', 2), z => z.pow(2).add(I).div(z.sub(2)))
  const z = complex(0.7, -0.4)
  const slope = z.mul(2).mul(z.sub(2)).sub(z.pow(2)).sub(I).div(z.sub(2).pow(2))
  const { push } = linearize(f, [z.re, z.im])
  close(complex(...push([1, 0])), slope)
  close(complex(...push([0, 1])), slope.mul(I))
})

test('parts take a complex expression into space', () => {
  // The unit sphere, from 2z/(1 + |z|²).
  const sphere = formula(space('z', 2), space('xyz', 3), (x, y) => {
    const [a, b] = parts(complexExpr(x, y).mul(2))
    const size = x.square().add(y.square())
    return [a.div(size.add(1)), b.div(size.add(1)), size.sub(1).div(size.add(1))]
  })
  const p = evaluate(sphere, [0.3, -2])
  assert.ok(Math.abs(Math.hypot(...p) - 1) < 1e-15)
})

test('infinity is a point of the sphere and not a number', () => {
  assert.equal(ratio(1, 0), infinity)
  assert.equal(ratio(1e300, 1e-300), infinity)
  assert.throws(() => ratio(0, 0), EvaluationError)
  assert.throws(() => finite(infinity), EvaluationError)
  assert.equal(finite(I), I)
  for (const z of [
    infinity,
    complex(0),
    I,
    complex(3, -7),
    complex(1, 1e300),
    complex(1.2e308, -1.2e308),
  ]) {
    const [w, one] = homogeneous(z)
    assert.ok(w.abs() < 4 && one.abs() <= 1)
    assert.deepEqual(ratio(w, one), z)
  }
})

test('a ratio of the largest numbers is an ordinary number', () => {
  const large = complex(1.5e308, 1.5e308)
  close(ratio(large, large), complex(1))
  close(ratio(large, 2), complex(0.75e308, 0.75e308))
  close(ratio(1, large), complex(1).div(large))
  assert.equal(ratio(large, 0.5), infinity)
  assert.equal(ratio(large, 5e-324), infinity)
})

test('phase colors: hue from the argument, lightness from the modulus', () => {
  const expected = [
    [complex(1), [1, 0, 0]],
    [exp(I.mul(Math.PI / 3)), [1, 1, 0]],
    [exp(I.mul((2 * Math.PI) / 3)), [0, 1, 0]],
    [complex(-1), [0, 1, 1]],
    [exp(I.mul((-2 * Math.PI) / 3)), [0, 0, 1]],
    [exp(I.mul(-Math.PI / 3)), [1, 0, 1]],
    [complex(0), [0, 0, 0]],
    [complex(1e300), [1, 1, 1]],
  ]
  for (const [z, color] of expected) {
    phaseColor(z).forEach((c, i) => assert.ok(Math.abs(c - color[i]) < 1e-15, `${phaseColor(z)}`))
  }
  for (const z of points) assert.ok(phaseColor(z).every(c => c >= 0 && c <= 1))
})
