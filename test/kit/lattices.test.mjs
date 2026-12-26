import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { EvaluationError } from 'kit/math'
import { complex, exp, I, sqrt } from 'kit/math/complex'
import { halfPlane } from 'kit/math/lie'
import { kleinJ, lattice, periodLattice, theta, weierstrass } from 'kit/math/lattices'

// Written by lattices-reference.py from the defining series, in long arithmetic
// and without reducing anything.
const reference = JSON.parse(readFileSync(new URL('./lattices-reference.json', import.meta.url)))
const number = ([re, im]) => complex(re, im)

function close(
  actual,
  expected,
  tolerance,
  message,
  scale = Math.max(complexOf(expected).abs(), 1e-300),
) {
  const error = complexOf(actual).sub(expected).abs() / scale
  assert.ok(
    error <= tolerance,
    `${message}: error ${error}, got ${text(actual)}, expected ${text(expected)}`,
  )
}
const complexOf = z => (typeof z === 'number' ? complex(z) : z)
const text = z => `${complexOf(z).re} + ${complexOf(z).im}i`

/** Repeatable numbers in [0, 1). */
function random(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

/** A product of the steps τ ↦ τ + n and τ ↦ −1/τ, as rows of integers. */
function randomModular(next, steps = 4) {
  let [a, b, c, d] = [1, 0, 0, 1]
  for (let i = 0; i < steps; i++) {
    const n = Math.floor(7 * next()) - 3
    ;[a, b, c, d] = [-c, -d, a + n * c, b + n * d]
  }
  return [
    [a, b],
    [c, d],
  ]
}

test('every function agrees with its series in long arithmetic', () => {
  for (const row of reference.functions) {
    const L = lattice(...row.periods.map(number))
    const E = weierstrass(L)
    const z = number(row.z)
    const name = `periods ${row.periods.join(' ')} at ${row.at}`
    // Reduction loses digits in proportion to 1/sin of the angle between the periods,
    // and rounding z loses more when z is many reduced periods from 0.
    const loss = (L.tau.abs() / L.tau.im) * (1 + Math.hypot(...row.at))
    const w1 = L.reduced.periods[0].abs()
    close(E.wp(z), number(row.wp), 1e-14 * loss, `℘, ${name}`, number(row.wp).abs() + w1 ** -2)
    close(
      E.wpPrime(z),
      number(row.wpPrime),
      1e-14 * loss,
      `℘′, ${name}`,
      number(row.wpPrime).abs() + w1 ** -3,
    )
    close(E.zeta(z), number(row.zeta), 1e-14 * loss, `ζ, ${name}`, number(row.zeta).abs() + 1 / w1)
    const sigma = number(row.sigma)
    if (sigma.abs() > 1e-300) close(E.sigma(z), sigma, 1e-13 * loss, `σ, ${name}`)
    close(E.quasiPeriods[0], number(row.eta1), 1e-14 * loss, `η₁, ${name}`, 1 / w1)
    close(E.quasiPeriods[1], number(row.eta2), 1e-14 * loss, `η₂, ${name}`, 1 / w1)
    close(E.g2, number(row.g2), 1e-14 * loss, `g₂, ${name}`, number(row.g2).abs() + 100 * w1 ** -4)
    close(E.g3, number(row.g3), 1e-14 * loss, `g₃, ${name}`, number(row.g3).abs() + 300 * w1 ** -6)
    close(E.discriminant, number(row.discriminant), 2e-14 * loss, `Δ, ${name}`)
    close(kleinJ(L.tau), number(row.j), 2e-14 * loss, `j, ${name}`, number(row.j).abs() + 1e-3)
  }
})

test('theta functions agree with their series in long arithmetic', () => {
  for (const { tau, characteristics, z, value } of reference.thetas) {
    const loss = number(tau).abs() / tau[1]
    close(
      theta(number(tau), characteristics)(number(z)),
      number(value),
      1e-14 * loss,
      `θ at ${tau}`,
    )
  }
})

test('j at the points where it is a known integer', () => {
  const known = [
    [0, 1, 1728],
    [0, 2, 287496],
    [0, Math.SQRT2, 8000],
    [0, Math.sqrt(3), 54000],
    [0.5, Math.sqrt(7) / 2, -3375],
    [0.5, Math.sqrt(163) / 2, -(640320 ** 3)],
  ]
  for (const [x, y, j] of known) close(kleinJ(complex(x, y)), j, 5e-14, `j(${x} + ${y}i)`)
  close(kleinJ(complex(-0.5, Math.sqrt(3) / 2)), 0, 1e-12, 'hexagonal', 1)
  const hexagonal = weierstrass(lattice(1, complex(0.5, Math.sqrt(3) / 2)))
  close(hexagonal.g2, 0, 1e-12, 'g₂ of the hexagonal lattice', 1)
  close(weierstrass(lattice(1, I)).g3, 0, 1e-12, 'g₃ of the square lattice', 1)
})

test('periods of the two most symmetric curves', () => {
  // The lemniscate constant, and Γ(1/3)³/(2^{4/3} π) = ∫ dx/√(x³ − 1) from 1 to ∞.
  const square = periodLattice(4, 0).reduced
  close(square.periods[0], 2.622057554292119, 1e-15, 'y² = 4x³ − 4x')
  close(square.tau, I, 1e-15, 'square')
  const hexagonal = periodLattice(0, 4)
  const third = 2.678938534707747
  assert.ok(
    Math.abs(hexagonal.reduced.periods[0].abs() - third ** 3 / (2 ** (4 / 3) * Math.PI)) < 2e-15,
  )
  close(hexagonal.tau.pow(3).abs(), 1, 1e-15, 'hexagonal')
})

test('the differential equation, Legendre’s relation and the addition theorem', () => {
  const next = random(11)
  for (let i = 0; i < 300; i++) {
    const L = lattice(complex(1 + next(), next()), complex(-1 + 2 * next(), 1.5 + 3 * next()))
    const E = weierstrass(L)
    const z = L.at(next(), next())
    const w = L.at(next(), next())
    const [x, y] = [E.wp(z), E.wpPrime(z)]
    const cubic = x.pow(3).mul(4).sub(E.g2.mul(x)).sub(E.g3)
    close(y.mul(y), cubic, 1e-13, 'differential equation', x.abs() ** 3 + 100)

    const [w1, w2] = L.periods
    const [eta1, eta2] = E.quasiPeriods
    close(eta1.mul(w2).sub(eta2.mul(w1)), I.mul(2 * Math.PI), 1e-14, 'Legendre')

    const chord = y.sub(E.wpPrime(w)).div(x.sub(E.wp(w)))
    const sum = chord.mul(chord).div(4).sub(x).sub(E.wp(w))
    const size =
      1 +
      x.abs() +
      E.wp(w).abs() +
      chord.abs() ** 2 * (1 + (x.abs() + E.wp(w).abs()) / x.sub(E.wp(w)).abs())
    close(E.wp(z.add(w)), sum, 1e-13, 'addition theorem', size + E.wp(z.add(w)).abs())

    // ℘(z) − ℘(w) = −σ(z + w)σ(z − w)/(σ(z)σ(w))², DLMF 23.10.3.
    const product = E.sigma(z.add(w))
      .mul(E.sigma(z.sub(w)))
      .div(E.sigma(z).mul(E.sigma(w)).pow(2))
      .neg()
    close(product, x.sub(E.wp(w)), 1e-12, 'σ', x.abs() + E.wp(w).abs() + 1)

    const total = E.zeta(z).add(E.zeta(w)).add(chord.div(2))
    close(E.zeta(z.add(w)), total, 1e-12, 'addition for ζ', size)
  }
})

test('quasi-periods and the sign of σ for each kind of period', () => {
  const L = lattice(complex(0.8, 0.3), complex(-2.1, 0.9))
  const E = weierstrass(L)
  const z = complex(0.13, 0.21)
  for (const [m, n] of [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, 0],
    [-1, 2],
    [3, -1],
    [-2, 2],
  ]) {
    const period = L.at(m, n)
    const eta = E.quasiPeriods[0].mul(m).add(E.quasiPeriods[1].mul(n))
    close(E.wp(z.add(period)), E.wp(z), 1e-13, '℘ is periodic')
    close(E.zeta(z.add(period)), E.zeta(z).add(eta), 1e-13, 'ζ')
    const sign = (m * n + m + n) % 2 === 0 ? 1 : -1
    const factor = exp(eta.mul(z.add(period.div(2)))).mul(sign)
    close(E.sigma(z.add(period)), E.sigma(z).mul(factor), 1e-12, 'σ')
  }
})

test('σ is a theta function, computed separately', () => {
  const tau = complex(-0.37, 0.21)
  const E = weierstrass(lattice(1, tau))
  const odd = theta(tau, [0.5, 0.5])
  // Jacobi: the derivative of θ[½, ½] at 0 is −π times the other three.
  const slope = [
    [0.5, 0],
    [0, 0],
    [0, 0.5],
  ].reduce((p, ab) => p.mul(theta(tau, ab)(0)), complex(-Math.PI))
  for (const z of [complex(0.1, 0.05), complex(-0.6, 0.3), complex(1.4, -0.2)]) {
    const gauss = exp(E.quasiPeriods[0].mul(z).mul(z).div(2))
    close(gauss.mul(odd(z)).div(slope), E.sigma(z), 1e-12, 'σ from θ')
  }
})

test('nothing depends on the basis', () => {
  const next = random(5)
  for (let i = 0; i < 200; i++) {
    const tau = complex(next() - 0.5, 0.9 + next())
    const L = lattice(1, tau)
    const [[a, b], [c, d]] = randomModular(next)
    const M = lattice(tau.mul(c).add(d), tau.mul(a).add(b))
    const loss = M.tau.abs() / M.tau.im
    const z = complex(next(), next())
    const [E, F] = [weierstrass(L), weierstrass(M)]
    close(F.g2, E.g2, 1e-13 * loss, 'g₂', E.g2.abs() + 1)
    close(F.wp(z), E.wp(z), 1e-13 * loss, '℘', E.wp(z).abs() + 1)
    close(F.sigma(z), E.sigma(z), 1e-12 * loss, 'σ')
    close(kleinJ(M.tau), kleinJ(tau), 1e-12 * loss, 'j', kleinJ(tau).abs() + 1)
    // θ[0,0]⁸ is a modular form for the group generated by τ + 2 and −1/τ.
    const even = [a, d].every(x => x % 2 === 0) || [b, c].every(x => x % 2 === 0)
    if (even)
      close(
        theta(M.tau)(0).pow(8),
        theta(tau)(0).pow(8).mul(tau.mul(c).add(d).pow(4)),
        1e-12 * loss,
        'θ',
      )
  }
})

test('the reduced basis, and the matrix that leads to it', () => {
  const next = random(17)
  for (let i = 0; i < 500; i++) {
    const tau = complex(6 * next() - 3, 10 ** (3 * next() - 2.5))
    const L = lattice(1, tau)
    const { tau: t, matrix, periods } = L.reduced
    const [[a, b], [c, d]] = matrix
    assert.ok(matrix.flat().every(Number.isSafeInteger))
    assert.equal(a * d - b * c, 1)
    assert.ok(t.abs() >= 1 - 1e-13 && t.re >= -0.5 - 1e-13 && t.re <= 0.5 + 1e-13)
    close(halfPlane.act(matrix, tau), t, 1e-11, 'the matrix acts on τ')
    close(periods[0], tau.mul(c).add(d), 1e-13, 'ω₁', 1)
    close(periods[1], tau.mul(a).add(b), 1e-13, 'ω₂', 1)
  }
  assert.deepEqual(lattice(1, I).reduced.matrix, [
    [1, 0],
    [0, 1],
  ])
  assert.deepEqual(lattice(1, complex(0.5, 2)).reduced.tau, complex(-0.5, 2))
})

test('points modulo a lattice', () => {
  const next = random(23)
  for (let i = 0; i < 200; i++) {
    const L = lattice(complex(0, -1), complex(0.3 + next(), 4 * next() - 2))
    const [s, t] = [8 * next() - 4, 8 * next() - 4]
    const z = L.at(s, t)
    const [u, v] = L.coordinates(z)
    assert.ok(Math.hypot(u - s, v - t) < 1e-12)
    close(L.mod(z), L.at(s - Math.floor(s), t - Math.floor(t)), 1e-12, 'mod', 1)

    // Compare with every point of a large patch.
    const nearest = []
    const within = []
    const radius = 2.5 * next()
    for (let m = -40; m <= 40; m++) {
      for (let n = -12; n <= 12; n++) {
        const period = L.at(m, n)
        nearest.push(z.sub(period).abs())
        if (period.abs() <= radius) within.push(period)
      }
    }
    assert.ok(Math.abs(L.shortest(z).abs() - Math.min(...nearest)) < 1e-12)
    assert.ok(L.coordinates(z.sub(L.shortest(z))).every(x => Math.abs(x - Math.round(x)) < 1e-11))
    const found = L.pointsWithin(radius)
    assert.equal(found.length, within.length)
    for (const p of within) assert.ok(found.some(q => q.sub(p).abs() < 1e-12))
  }
})

test('the curve and Abel’s map', () => {
  const next = random(31)
  for (let i = 0; i < 300; i++) {
    const L = lattice(complex(1 + next(), next() - 0.5), complex(next() - 0.5, 1 + next()))
    const E = weierstrass(L)
    const z = L.at(next(), next())
    close(L.shortest(E.parameter(E.point(z)).sub(z)), 0, 1e-13, 'there and back', 1)
    const [X, Y, W] = E.point(z)
    // The same point in other homogeneous coordinates.
    const k = complex(next() - 0.5, 3)
    close(L.shortest(E.parameter([X.mul(k), Y.mul(k), W.mul(k)]).sub(z)), 0, 1e-13, 'scaled', 1)
    // Three points on a line add to 0.
    const w = L.at(next(), next())
    const [p, q, r] = [E.point(z), E.point(w), E.point(z.add(w).neg())].map(unit)
    close(determinant(p, q, r), 0, 1e-13, 'collinear', 1)
  }
})

test('Abel’s map at and beside the points where a formula fails', () => {
  const E = weierstrass(lattice(1, complex(0.21, 1.2)))
  const L = E.lattice
  assert.deepEqual(E.point(0), [complex(0), complex(1), complex(0)])
  E.point(L.at(2, -1)).forEach((v, k) => close(v, k === 1 ? 1 : 0, 1e-14, 'at a period', 1))
  assert.equal(E.parameter([0, 5, 0]).abs(), 0)
  const halves = [L.at(0.5, 0), L.at(0, 0.5), L.at(0.5, 0.5)]
  halves.forEach((half, k) => {
    close(
      L.shortest(E.parameter([E.roots[k], complex(0), complex(1)]).sub(half)),
      0,
      1e-15,
      'half period',
      1,
    )
    const beside = half.add(complex(1e-9, 2e-9))
    close(L.shortest(E.parameter(E.point(beside)).sub(beside)), 0, 1e-15, 'beside a half period', 1)
  })
  for (const size of [1e-3, 1e-5, 1e-7, 1e-30, 1e-100, 1e-200]) {
    const z = complex(0.6 * size, 0.8 * size)
    if (size > 1e-105) close(E.parameter(E.point(z)), z, 1e-14, `near 0, at ${size}`)
    else assert.ok(E.parameter(E.point(z)).abs() < 1e-190)
  }
  // Given only x, the two answers are z and −z.
  const x = complex(0.3, 0.4)
  const y = sqrt(x.pow(3).mul(4).sub(E.g2.mul(x)).sub(E.g3))
  const z = E.parameter([x, y, complex(1)])
  close(E.wp(z), x, 1e-14, '℘(z) = x')
  close(E.parameter([x, y.neg(), complex(1)]), z.neg(), 1e-14, 'the other answer')
})

test('the equation of the curve where all its terms are small', () => {
  // On y² = 4x³ − 4x every term is 0 at (0, 0), and rounding leaves g₃ beside 0.
  const square = weierstrass(lattice(1, I))
  const half = square.lattice.at(0.5, 0.5)
  close(square.lattice.shortest(square.parameter([0, 0, 1]).sub(half)), 0, 1e-15, 'the root 0', 1)

  // Homogeneous coordinates can be very small or very large.
  const E = weierstrass(lattice(1, complex(0.2, 1.1)))
  const z = complex(0.3, 0.2)
  for (const k of [1e-170, 1e-110, 1e110, 1e200]) {
    assert.throws(() => E.parameter([k, k, k]), /point of the curve/)
    close(E.parameter(E.point(z).map(v => v.mul(k))), z, 1e-14, `coordinates of size ${k}`)
  }
  assert.throws(() => E.parameter([E.wp(z).mul(1 + 1e-6), E.wpPrime(z), 1]), /point of the curve/)
})

test('Abel’s map at x = 0', () => {
  for (const [g2, g3] of [
    [0, 4],
    [0, 1000],
    [complex(20, 3), complex(-70, 200)],
  ]) {
    const E = weierstrass(periodLattice(g2, g3))
    for (const X of [0, 1e-9]) {
      const y = sqrt(
        E.g2
          .mul(-X)
          .sub(E.g3)
          .add(4 * X ** 3),
      )
      for (const Y of [y, y.neg()]) {
        const z = E.parameter([X, Y, 1])
        close(E.wp(z), X, 1e-14, '℘(z) = x', E.g3.abs() ** (1 / 3))
        close(E.wpPrime(z), Y, 1e-14, '℘′(z) = y')
      }
    }
  }
})

test('Abel’s map where the differences x − e are beside the cut of the square root', () => {
  // On these lattices ℘ is real on many lines, and rounding puts x on either side of them.
  const ratios = [
    I,
    complex(0, 1.7),
    complex(0.5, 0.9),
    complex(0.5, 2),
    complex(-0.5, Math.sqrt(3) / 2),
  ]
  for (const tau of ratios) {
    for (const w of [complex(1), I, complex(-1), complex(0.6, -0.8)]) {
      const E = weierstrass(lattice(w, w.mul(tau)))
      const L = E.lattice
      for (let k = 0; k < 24 * 24; k++) {
        const node = L.at((k % 24) / 24, Math.floor(k / 24) / 24)
        for (const step of [0, 1e-17, complex(0, 1e-12), complex(0, -1e-3)]) {
          const z = node.add(step)
          close(
            L.shortest(E.parameter(E.point(z)).sub(z)),
            0,
            1e-13,
            `τ = ${text(tau)}, node ${k}`,
            1,
          )
        }
      }
    }
  }
})

test('periods of a curve give the curve back', () => {
  const next = random(41)
  const any = () => complex(200 * next() - 100, 200 * next() - 100)
  const real = () => complex(200 * next() - 100)
  for (let i = 0; i < 400; i++) {
    const make = i % 2 ? any : real
    const [g2, g3] = [make(), make()]
    const L = periodLattice(g2, g3)
    const E = weierstrass(L)
    close(E.g2, g2, 1e-12, 'g₂', g2.abs() + g3.abs() ** (2 / 3))
    close(E.g3, g3, 1e-12, 'g₃', g3.abs() + g2.abs() ** 1.5)
    assert.deepEqual(L.reduced.matrix, [
      [1, 0],
      [0, 1],
    ])
    assert.ok(L.periods[0].re >= 0)
  }
  // The lattice itself comes back, and not a sublattice with the same j.
  const L = lattice(complex(0.3, 0.1), complex(-0.2, 0.5))
  const E = weierstrass(L)
  const back = periodLattice(E.g2, E.g3)
  assert.ok(Math.abs(back.area / L.area - 1) < 1e-13)
  for (const period of back.periods) close(L.shortest(period), 0, 1e-14, 'a period', 1)
})

test('far up the cusp nothing overflows', () => {
  for (const height of [100, 1000]) {
    const E = weierstrass(lattice(1, complex(0.3, height)))
    // The limit of ℘ is (π/sin πz)² − π²/3.
    for (const z of [complex(0.2, 0.4), complex(0.3, 0.7 * height)]) {
      const s = exp(I.mul(z).mul(2 * Math.PI))
      const limit = s
        .mul(-4 * Math.PI ** 2)
        .div(s.sub(1).pow(2))
        .sub(Math.PI ** 2 / 3)
      close(E.wp(z), limit, 1e-14, `℘ at height ${height}`)
      assert.ok(E.point(z).every(v => Number.isFinite(v.abs())))
    }
  }
})

test('poles, singular curves and impossible periods are errors', () => {
  const E = weierstrass(lattice(1, I))
  assert.throws(() => E.wp(0), EvaluationError)
  assert.throws(() => E.wpPrime(complex(2, 3)), EvaluationError)
  assert.throws(() => E.zeta(0), EvaluationError)
  assert.equal(E.sigma(0).abs(), 0)
  assert.throws(() => E.parameter([complex(1), complex(1), complex(1)]), /point of the curve/)
  assert.throws(() => E.parameter([complex(0), complex(0), complex(0)]), /point of the curve/)
  assert.throws(() => periodLattice(3, 1), EvaluationError)
  assert.throws(() => periodLattice(0, 0), EvaluationError)
  assert.throws(() => periodLattice(1e-105, 0), EvaluationError)
  assert.throws(() => kleinJ(complex(0.3, 0)), EvaluationError)
  assert.throws(() => kleinJ(complex(0, 500)), EvaluationError)
  // A surface over the half-plane has a hole there, and is not stopped by it.
  assert.throws(() => kleinJ(complex(0.3, 1e-13)), EvaluationError)
  assert.throws(() => lattice(1, complex(0, -1)), /Exchange/)
  assert.throws(() => lattice(1, 2), /parallel/)
  assert.throws(() => lattice(1, complex(0.3, 1e-13)), /parallel/)
  assert.throws(() => lattice(0, I), /cannot be 0/)
  assert.throws(() => theta(complex(1, -1)), RangeError)
  assert.throws(() => lattice(1, I).pointsWithin(-1), RangeError)
  // Few rows, but one of them is very long.
  assert.throws(() => lattice(1, complex(0, 1e10)).pointsWithin(4e6), RangeError)
})

function unit(p) {
  const size = Math.max(...p.map(v => v.abs()))
  return p.map(v => v.div(size))
}

function determinant([a, b, c], [d, e, f], [g, h, i]) {
  return a
    .mul(e.mul(i).sub(f.mul(h)))
    .sub(b.mul(d.mul(i).sub(f.mul(g))))
    .add(c.mul(d.mul(h).sub(e.mul(g))))
}
