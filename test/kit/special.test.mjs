import test from 'node:test'
import assert from 'node:assert/strict'
import {
  associatedLegendre,
  besselJ,
  besselZero,
  hydrogenOrbital,
  hydrogenRadial,
  laguerre,
  legendre,
  normalizedLegendre,
  realSphericalHarmonic,
  sphericalHarmonic,
} from '../../kit/math/special/index.ts'
import { EvaluationError } from '../../kit/math/index.ts'
import { modes, shape } from '../../demos/drum-modes/model.ts'

function close(actual, expected, relative, message = '') {
  const error = Math.abs(actual - expected)
  assert.ok(
    error <= relative * Math.abs(expected),
    `${message} ${actual} differs from ${expected} by ${error}`,
  )
}

function near(actual, expected, absolute, message = '') {
  assert.ok(
    Math.abs(actual - expected) <= absolute,
    `${message} ${actual} differs from ${expected}`,
  )
}

const factorial = n => (n < 2 ? 1 : n * factorial(n - 1))

// Nodes are the zeros of P_n, from Newton's method. Exact for polynomials of degree 2n − 1.
function gaussLegendre(n, a, b) {
  return Array.from({ length: n }, (_, i) => {
    let x = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5))
    let slope = 1
    for (let step = 0; step < 6; step++) {
      slope = (n * (x * legendre(n, x) - legendre(n - 1, x))) / (x * x - 1)
      x -= legendre(n, x) / slope
    }
    return { x: (a + b) / 2 + ((b - a) / 2) * x, weight: (b - a) / ((1 - x * x) * slope * slope) }
  })
}

const integrate = (rule, f) => rule.reduce((sum, { x, weight }) => sum + weight * f(x), 0)

// Expected values below marked GSL are quoted from the test suite of the GNU
// Scientific Library, specfunc/test_bessel.c, test_legendre.c and test_sf.c.

test('Bessel functions: GSL values', () => {
  const table = [
    [0, 0.1, 0.9975015620660400323],
    [0, 2, 0.22389077914123566805],
    [0, 100, 0.019985850304223122424],
    [0, 20000, 0.00556597490495494615709982972],
    [0, 1e10, 2.1755917502468917269e-6],
    [1, 0.1, 0.04993752603624199756],
    [1, 2, 0.5767248077568733872],
    [1, 100, -0.07714535201411215803],
    [1, 1e10, -7.676508175684157103e-6],
    [4, 0.1, 2.6028648545684032338e-7],
    [5, 2, 0.007039629755871685484],
    [10, 20, 0.18648255802394508321],
    [100, 100, 0.09636667329586155967],
    [2, 900, -0.0199743452696806464],
    [2, 15000, -0.0020455820181216382666],
    [45, 900, 0.02562434700634278108],
  ]
  for (const [n, x, value] of table) close(besselJ(n, x), value, 1e-14, `J_${n}(${x})`)
})

// J_n(x) = Σ (−1)^k (x/2)^{n+2k} / (k! (n+k)!), DLMF 10.2.2, in integer arithmetic
// with 400 binary digits after the point. x is a fraction p/q.
function besselSeries(n, p, q) {
  const one = 1n << 400n
  let term = one
  for (let k = 1n; k <= BigInt(n); k++) term = (term * p) / (2n * q * k)
  let sum = term
  for (let k = 1n; term !== 0n; k++) {
    term = (-term * p * p) / (4n * q * q * k * (k + BigInt(n)))
    sum += term
  }
  return Number(sum) / 2 ** 400
}

test('Bessel functions agree with exact series across every change of method', () => {
  let worst = 0
  for (const [p, q] of [
    [1n, 1000n],
    [1n, 1n],
    [10n, 1n],
    [249n, 10n],
    [25n, 1n],
    [251n, 10n],
    [60n, 1n],
    [150n, 1n],
  ]) {
    const x = Number(p) / Number(q)
    for (const n of [0, 1, 2, 3, 10, 24, 25, 26, 59, 60, 61]) {
      const exact = besselSeries(n, p, q)
      // Near a zero only the error relative to the amplitude √(2/πx) is meaningful.
      const scale = n <= x ? Math.sqrt(2 / (Math.PI * Math.max(x, 1))) : Math.abs(exact)
      if (scale > 1e-90) worst = Math.max(worst, Math.abs(besselJ(n, x) - exact) / scale)
    }
  }
  assert.ok(worst < 1e-14, `worst error ${worst}`)
})

test('Bessel functions where the order is close to the argument', () => {
  // From the backward recurrence with 40 digits in mpmath.
  const table = [
    [1000, 1000, 0.044730672947964040881],
    [1500, 1300, 1.9239824648378596109e-34],
    [1500, 1501, 0.042195959511937758972],
    [5000, 4990, 0.013401266176459079398],
  ]
  for (const [n, x, value] of table) close(besselJ(n, x), value, 3e-14, `J_${n}(${x})`)
})

test('Bessel symmetries, zero, tiny arguments and Neumann sum', () => {
  assert.equal(besselJ(0, 0), 1)
  assert.equal(besselJ(3, 0), 0)
  for (const x of [0.7, 12, 40]) {
    close(besselJ(-3, x), -besselJ(3, x), 0)
    close(besselJ(3, -x), -besselJ(3, x), 0)
    close(besselJ(-4, -x), besselJ(4, x), 0)
    let squares = besselJ(0, x) ** 2
    for (let k = 1; k < 100; k++) squares += 2 * besselJ(k, x) ** 2
    near(squares, 1, 1e-14)
  }
  for (const x of [0.99e-8, 1.01e-8]) close(besselJ(3, x), x ** 3 / 48, 1e-14)
  assert.equal(besselJ(200, 1e-3), 0)
  assert.throws(() => besselJ(0.5, 1), /integer Bessel order/)
  assert.throws(() => besselJ(0, NaN), /nonfinite/)
})

test('Bessel zeros: GSL values', () => {
  const table = [
    [0, 1, 2.404825557695771],
    [0, 2, 5.520078110286304],
    [0, 20, 62.048469190227081],
    [0, 100, 313.37426607752784],
    [5, 1, 8.771483815959954],
    [5, 20, 69.722891161716742],
    [8, 5, 26.266814641176644],
    [10, 8, 38.761807017881651],
    [15, 10, 52.017241278881633],
    [20, 5, 41.413065513892636],
    [30, 11, 74.797306585175426],
    [50, 15, 113.69747988073942],
    [100, 22, 199.82150220122519],
    [500, 22, 649.34132440891735],
  ]
  for (const [n, k, value] of table) close(besselZero(n, k), value, 2e-15, `j_{${n},${k}}`)
  assert.throws(() => besselZero(2, 0), /zero index/)
})

test('Bessel zeros of neighbouring orders interlace, so none is skipped', () => {
  for (const n of [0, 1, 7, 40]) {
    for (let k = 1; k <= 30; k++) {
      const zero = besselZero(n, k)
      assert.ok(zero < besselZero(n + 1, k) && besselZero(n + 1, k) < besselZero(n, k + 1))
      near(besselJ(n, zero), 0, 1e-15)
    }
  }
})

test('disk modes are orthogonal, with norm J_{n+1}(j)²/2', () => {
  const rule = gaussLegendre(60, 0, 1)
  for (const n of [0, 2, 9]) {
    for (let a = 1; a <= 6; a++) {
      for (let b = 1; b <= 6; b++) {
        const p = besselZero(n, a)
        const q = besselZero(n, b)
        const inner = integrate(rule, r => r * besselJ(n, p * r) * besselJ(n, q * r))
        near(inner, a === b ? besselJ(n + 1, p) ** 2 / 2 : 0, 1e-15)
      }
    }
  }
})

test('disk frequencies match the finite-difference drum', () => {
  // A drum of radius 1/2 has λ = (2 j_{n,k})². Modes with n > 0 come in pairs.
  const exact = []
  for (let n = 0; n < 8; n++) {
    for (let k = 1; k < 4; k++)
      exact.push(...Array(n === 0 ? 1 : 2).fill((2 * besselZero(n, k)) ** 2))
  }
  exact.sort((a, b) => a - b)
  // The drum's rim is a staircase on a 56 by 56 grid, which limits the agreement.
  modes(shape(0)).forEach(({ lambda }, i) => close(lambda, exact[i], 0.03, `mode ${i + 1}`))
})

test('Legendre functions: GSL values', () => {
  const polynomials = [
    [10, 0.5, -0.188228607177734375],
    [99, 0.5, -0.08300778172138770477],
    [99, 0.999, -0.3317727359254778874],
    [1000, 0.5, -0.019168251091650277878],
    [1000, 1e-8, 0.025225018177098289747025262],
    [4000, 0.5, -0.009585404456573080972],
    [4000, 1, 1],
  ]
  for (const [l, x, value] of polynomials) close(legendre(l, x), value, 2e-13, `P_${l}(${x})`)
  const associated = [
    [10, 1, -0.5, -2.0066877394361256516],
    [10, 5, 0.5, 30086.169706116174977],
    [10, 5, 0.999, -0.5036411489013270406],
    [10, 5, 1e-8, -0.0025337812499999964949],
    [100, 5, 0.5, 6.617107444248382171e8],
    [100, 5, 0.999, -1.9831610803806212189e9],
  ]
  for (const [l, m, x, value] of associated) {
    close(associatedLegendre(l, m, x), value, 2e-13, `P_${l}^${m}(${x})`)
  }
  const normalized = [
    [10, 0, -0.5, -0.24332702369300133776],
    [10, 5, 0.5, 0.3725739049803293972],
    [10, 10, 0.5, 0.12876871185785724117],
    [200, 1, 0.5, -0.3302975570099492931],
  ]
  for (const [l, m, x, value] of normalized) {
    close(normalizedLegendre(l, m, Math.acos(x)), value, 2e-13, `normalized P_${l}^${m}(${x})`)
  }
})

test('associated Legendre functions match their closed forms and scaling', () => {
  for (const x of [-1, -0.7, 0, 0.3, 1]) {
    const s = Math.sqrt(1 - x * x)
    near(associatedLegendre(2, 1, x), -3 * x * s, 1e-15)
    near(associatedLegendre(3, 2, x), 15 * x * (1 - x * x), 1e-14)
    near(associatedLegendre(2, -1, x), (x * s) / 2, 1e-15)
  }
  for (const [l, m] of [
    [4, 2],
    [9, -5],
    [40, 13],
  ]) {
    const scale = Math.sqrt((((2 * l + 1) / (4 * Math.PI)) * factorial(l - m)) / factorial(l + m))
    close(normalizedLegendre(l, m, 1.1), scale * associatedLegendre(l, m, Math.cos(1.1)), 1e-13)
  }
  // The largest value the unnormalized function can take: 299!!.
  let largest = 1
  for (let k = 1; k < 300; k += 2) largest *= k
  close(associatedLegendre(150, 150, 0), largest, 1e-13)
  assert.throws(() => associatedLegendre(151, 0, 0), /degree/)
  assert.throws(() => associatedLegendre(3, 4, 0), /order/)
  assert.throws(() => associatedLegendre(3, 1, 1.01), /outside/)
})

test('associated Legendre functions of large negative order', () => {
  // P_m^{−m}(x) = (1 − x²)^{m/2}/(2^m m!), and one degree higher it gains a factor x, DLMF 14.7.15 and 14.10.3.
  for (const m of [60, 100, 140]) {
    let expected = 1
    for (let k = 1; k <= m; k++) expected *= 0.8 / (2 * k)
    close(associatedLegendre(m, -m, 0.6), expected, 1e-13)
    close(associatedLegendre(m + 1, -m, 0.6), 0.6 * expected, 1e-13)
  }
  // From the same recurrence with 180 digits in mpmath.
  close(associatedLegendre(90, -88, 0.3), 2.3319693166112239e-164, 1e-13)
  close(associatedLegendre(150, -100, 0.3), 5.695894468179903e-216, 1e-13)
})

test('Laguerre polynomials: GSL values and closed forms', () => {
  const table = [
    [1, 0.5, 1, 0.5],
    [2, 1, 1, 0.5],
    [3, 2, 1, 7 / 3],
    [4, 2, 0.5, 6.752604166666666667],
    [90, 2, 0.5, -48.79047157201507897],
    [90, 2, -100, 2.5295879275042410902e63],
    [90, 2, 100, -2.092904225954692867e20],
    [100, 0, 10.5, 9.1796907354050059874],
    [1000, 2, 0.5, -306.77440254315317525],
  ]
  for (const [n, alpha, x, value] of table)
    close(laguerre(n, alpha, x), value, 1e-12, `L_${n}^${alpha}(${x})`)
  close(laguerre(7, 3, 0), factorial(10) / factorial(7) / factorial(3), 1e-15)
  assert.throws(() => laguerre(2, -1, 0), /α/)
  assert.throws(() => laguerre(200, 0, 1e6), /nonfinite/)
})

test('an argument that is not a number throws, even in degree 0', () => {
  for (const bad of [NaN, Infinity]) {
    for (const f of [
      () => legendre(0, bad),
      () => laguerre(0, 0, bad),
      () => normalizedLegendre(0, 0, bad),
      () => sphericalHarmonic(1, 0, 1, bad),
      () => realSphericalHarmonic(1, 0, 1, bad),
      () => realSphericalHarmonic(1, 1, 1, bad),
    ])
      assert.throws(f, EvaluationError)
  }
})

test('each function satisfies its differential equation', () => {
  // Eighth-order central differences, independent of the recurrences.
  function derivatives(f, x, h) {
    const first = [4 / 5, -1 / 5, 4 / 105, -1 / 280]
    const second = [8 / 5, -1 / 5, 8 / 315, -1 / 560]
    let d1 = 0
    let d2 = (-205 / 72) * f(x)
    for (let k = 1; k <= 4; k++) {
      d1 += first[k - 1] * (f(x + k * h) - f(x - k * h))
      d2 += second[k - 1] * (f(x + k * h) + f(x - k * h))
    }
    return [f(x), d1 / h, d2 / (h * h)]
  }
  for (const [n, x] of [
    [0, 3],
    [4, 9],
    [11, 26],
    [30, 24],
  ]) {
    const [y, d, dd] = derivatives(t => besselJ(n, t), x, 0.02)
    near(x * x * dd + x * d + (x * x - n * n) * y, 0, 1e-8, `Bessel ${n}`)
  }
  for (const [l, m, x] of [
    [3, 0, 0.2],
    [6, 4, -0.5],
    [9, 1, 0.6],
  ]) {
    const [y, d, dd] = derivatives(t => associatedLegendre(l, m, t), x, 0.005)
    const size = Math.abs(y) + Math.abs(d) + Math.abs(dd)
    near(
      (1 - x * x) * dd - 2 * x * d + (l * (l + 1) - (m * m) / (1 - x * x)) * y,
      0,
      1e-8 * size,
      `Legendre ${l},${m}`,
    )
  }
  for (const [n, alpha, x] of [
    [3, 0, 1],
    [8, 2.5, 4],
    [12, 7, 11],
  ]) {
    const [y, d, dd] = derivatives(t => laguerre(n, alpha, t), x, 0.02)
    const size = Math.abs(y) + Math.abs(d) + Math.abs(dd)
    near(x * dd + (alpha + 1 - x) * d + n * y, 0, 1e-8 * size, `Laguerre ${n},${alpha}`)
  }
  // −½(u″ − l(l+1)u/r²) − u/r = −u/2n² for u = rR.
  for (const [n, l, r] of [
    [1, 0, 1],
    [4, 2, 9],
    [10, 3, 60],
  ]) {
    const [u, , dd] = derivatives(t => t * hydrogenRadial(n, l, t), r, 0.02)
    near(
      -(dd - (l * (l + 1) * u) / (r * r)) / 2 - u / r + u / (2 * n * n),
      0,
      1e-9,
      `hydrogen ${n},${l}`,
    )
  }
})

test('spherical harmonics: the convention, written out', () => {
  const theta = 0.8
  const phi = 2.1
  const [x, y, z] = [
    Math.sin(theta) * Math.cos(phi),
    Math.sin(theta) * Math.sin(phi),
    Math.cos(theta),
  ]
  const first = sphericalHarmonic(1, 1, theta, phi)
  near(first.re, -Math.sqrt(3 / (8 * Math.PI)) * x, 1e-16)
  near(first.im, -Math.sqrt(3 / (8 * Math.PI)) * y, 1e-16)

  const c = Math.sqrt(3 / (4 * Math.PI))
  near(realSphericalHarmonic(1, 1, theta, phi), c * x, 1e-15)
  near(realSphericalHarmonic(1, -1, theta, phi), c * y, 1e-15)
  near(realSphericalHarmonic(1, 0, theta, phi), c * z, 1e-15)
  const d = Math.sqrt(15 / Math.PI) / 4
  near(realSphericalHarmonic(2, 2, theta, phi), d * (x * x - y * y), 1e-15)
  near(realSphericalHarmonic(2, -2, theta, phi), 2 * d * x * y, 1e-15)
  near(realSphericalHarmonic(2, 1, theta, phi), 2 * d * x * z, 1e-15)

  for (const m of [1, 2, 5]) {
    const sign = m % 2 === 0 ? 1 : -1
    const mirrored = sphericalHarmonic(6, m, theta, phi).conj().mul(sign)
    near(sphericalHarmonic(6, -m, theta, phi).sub(mirrored).abs(), 0, 1e-16)
  }
  // Only m = 0 survives at a pole.
  assert.equal(sphericalHarmonic(5, 2, 0, 1).abs(), 0)
  close(sphericalHarmonic(5, 0, 0, 1).re, Math.sqrt(11 / (4 * Math.PI)), 1e-15)
})

test('both families are orthonormal on the sphere', () => {
  const heights = gaussLegendre(12, -1, 1)
  const turns = 24
  const pairs = []
  for (let l = 0; l <= 6; l++) for (let m = -l; m <= l; m++) pairs.push([l, m])
  const values = pairs.map(([l, m]) =>
    heights.flatMap(({ x, weight }) =>
      Array.from({ length: turns }, (_, k) => {
        const at = [l, m, Math.acos(x), (2 * Math.PI * k) / turns]
        const scale = Math.sqrt((weight * 2 * Math.PI) / turns)
        return {
          complex: sphericalHarmonic(...at).mul(scale),
          real: realSphericalHarmonic(...at) * scale,
        }
      }),
    ),
  )
  values.forEach((f, i) =>
    values.forEach((g, j) => {
      const expected = i === j ? 1 : 0
      const re = f.reduce((sum, a, k) => sum + a.complex.conj().mul(g[k].complex).re, 0)
      const im = f.reduce((sum, a, k) => sum + a.complex.conj().mul(g[k].complex).im, 0)
      near(re, expected, 1e-13)
      near(im, 0, 1e-13)
      near(
        f.reduce((sum, a, k) => sum + a.real * g[k].real, 0),
        expected,
        1e-13,
      )
    }),
  )
})

test('addition theorem, up to the largest degree', () => {
  const [a, b, p, q] = [0.7, 1.9, 0.4, 2.7]
  const cosine = Math.cos(a) * Math.cos(b) + Math.sin(a) * Math.sin(b) * Math.cos(p - q)
  for (const l of [1, 5, 30, 300, 1900]) {
    let sum = 0
    let real = 0
    for (let m = -l; m <= l; m++) {
      sum += sphericalHarmonic(l, m, a, p)
        .conj()
        .mul(sphericalHarmonic(l, m, b, q)).re
      real += realSphericalHarmonic(l, m, a, p) * realSphericalHarmonic(l, m, b, q)
    }
    near(((4 * Math.PI) / (2 * l + 1)) * sum, legendre(l, cosine), 1e-12, `degree ${l}`)
    near(((4 * Math.PI) / (2 * l + 1)) * real, legendre(l, cosine), 1e-12, `real degree ${l}`)
  }
  assert.throws(() => sphericalHarmonic(1901, 0, 1, 0), /degree/)
  assert.throws(() => sphericalHarmonic(2, 3, 1, 0), /order/)
})

test('hydrogen: closed forms, orthonormality, nodes and mean radius', () => {
  for (const r of [0, 0.5, 3]) {
    close(hydrogenRadial(1, 0, r), 2 * Math.exp(-r), 1e-15)
    close(hydrogenRadial(2, 0, r), ((1 - r / 2) * Math.exp(-r / 2)) / Math.SQRT2, 1e-15)
    close(hydrogenRadial(2, 1, r), (r * Math.exp(-r / 2)) / Math.sqrt(24), 1e-15)
  }
  close(hydrogenOrbital(1, 0, 0, 1, 0.3, 0.4).re, Math.exp(-1) / Math.sqrt(Math.PI), 1e-15)
  for (const l of [0, 1, 4]) {
    const rule = gaussLegendre(160, 0, 700)
    for (let n = l + 1; n <= 10; n++) {
      for (let k = l + 1; k <= 10; k++) {
        const overlap = integrate(
          rule,
          r => hydrogenRadial(n, l, r) * hydrogenRadial(k, l, r) * r * r,
        )
        near(overlap, n === k ? 1 : 0, 1e-12, `n = ${n}, ${k}, l = ${l}`)
      }
    }
  }
  // ⟨r⟩ = (3n² − l(l+1))/2, up to the largest n.
  for (const [n, l] of [
    [3, 1],
    [40, 0],
    [100, 0],
    [100, 50],
    [100, 99],
  ]) {
    const rule = gaussLegendre(400, 0, 3 * n * n + 100)
    const density = r => (hydrogenRadial(n, l, r) * r) ** 2
    near(integrate(rule, density), 1, 1e-11, `norm ${n},${l}`)
    close(
      integrate(rule, r => r * density(r)),
      (3 * n * n - l * (l + 1)) / 2,
      1e-11,
      `mean radius ${n},${l}`,
    )
  }
  assert.equal(hydrogenRadial(5, 2, 0), 0)
  assert.equal(hydrogenRadial(100, 0, 1e9), 0)
  assert.throws(() => hydrogenRadial(2, 2, 1), /l from 0 to 1/)
  assert.throws(() => hydrogenRadial(2, 1, -1), /outside/)
})
