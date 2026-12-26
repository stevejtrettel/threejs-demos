import assert from 'node:assert/strict'
import test from 'node:test'
import { Dop853, EvaluationError, hopfCircle, matrix, solve, Vec3 } from 'kit/math'
import { complex, finite, I, infinity } from 'kit/math/complex'
import {
  classify,
  disk,
  halfPlane,
  halfSpace,
  hopf,
  hopfLift,
  interpolate,
  matrix4,
  riemannSphere,
  rigidBody,
  SE3,
  SL2C,
  SL2R,
  SO3,
  stereographic,
  SU2,
} from 'kit/math/lie'

// A repeatable random number in [-1, 1).
let seed = 1
function random() {
  seed = (seed * 48271) % 2147483647
  return (2 * seed) / 2147483647 - 1
}

function randomVector(size = 1) {
  return [size * random(), size * random(), size * random()]
}

function randomComplex() {
  return complex(random(), random())
}

function randomReal() {
  const a = random()
  return [
    [a, random()],
    [random(), -a],
  ]
}

function randomTraceless() {
  const a = randomComplex()
  return [
    [a, randomComplex()],
    [randomComplex(), a.neg()],
  ]
}

/** Coordinates of a number of the plane. */
function coordinates(z) {
  return [z.re, z.im]
}

function numbers(x) {
  return typeof x === 'number' ? [x] : Object.values(x).flatMap(numbers)
}

function distance(x, y) {
  const a = numbers(x)
  const b = numbers(y)
  assert.equal(a.length, b.length)
  return Math.hypot(...a.map((value, i) => value - b[i]))
}

function near(x, y, tolerance = 1e-13) {
  const error = distance(x, y)
  assert.ok(error <= tolerance, `off by ${error}`)
}

function norm(v) {
  return Math.hypot(...v)
}

function unit(v) {
  return v.map(x => x / norm(v))
}

function negate(g) {
  if (typeof g === 'number') return -g
  return Array.isArray(g) ? g.map(negate) : g.neg()
}

const groups = {
  // Rotation vectors shorter than π, where SO3.log inverts SO3.exp.
  SO3: [SO3, () => randomVector(1.7)],
  SU2: [SU2, () => randomVector(3)],
  SE3: [SE3, () => ({ omega: randomVector(1.7), v: randomVector(5) })],
  SL2R: [SL2R, randomReal],
  SL2C: [SL2C, randomTraceless],
}

/** The power series, on real matrices given by rows. */
function seriesExp(X) {
  const halvings = 6
  const A = matrix(X).scale(2 ** -halvings)
  let sum = matrix(X.map((_, i) => X.map((_, j) => Number(i === j))))
  let term = sum
  for (let k = 1; k < 20; k++) {
    term = term.mul(A).scale(1 / k)
    sum = sum.add(term)
  }
  for (let k = 0; k < halvings; k++) sum = sum.mul(sum)
  return [...sum.data]
}

function hat([x, y, z]) {
  return [
    [0, -z, y],
    [z, 0, -x],
    [-y, x, 0],
  ]
}

/** Each complex entry as a real 2×2 block. */
function blocks(X) {
  return X.flatMap(row => [row.flatMap(z => [z.re, -z.im]), row.flatMap(z => [z.im, z.re])])
}

for (const [name, [group, randomAlgebra]] of Object.entries(groups)) {
  test(`${name}: group laws, exp, log, Ad and interpolation`, () => {
    for (let trial = 0; trial < 200; trial++) {
      const X = randomAlgebra()
      const g = group.exp(X)
      const h = group.exp(randomAlgebra())
      const k = group.exp(randomAlgebra())
      near(group.mul(group.mul(g, h), k), group.mul(g, group.mul(h, k)), 1e-12)
      near(group.mul(g, group.inverse(g)), group.identity, 1e-13)
      near(group.mul(g, group.identity), g, 0)
      near(group.mul(group.exp(X, 0.3), group.exp(X, 0.7)), g, 1e-13)

      near(group.exp(group.log(g)), g, 1e-11)
      near(group.log(g), X, 1e-11)

      near(group.exp(group.Ad(h, X)), group.mul(group.mul(h, g), group.inverse(h)), 1e-11)

      const target = group.mul(g, group.exp(randomAlgebra(), 0.3))
      const path = interpolate(group, g, target)
      near(path(0), g, 1e-15)
      near(path(1), target, 1e-12)
      near(group.mul(path(0.5), group.mul(group.inverse(g), path(0.5))), target, 1e-12)
    }
  })
}

test('exponentials agree with the matrix power series', () => {
  for (let trial = 0; trial < 50; trial++) {
    const omega = randomVector(3)
    const v = randomVector(3)
    near(SO3.exp(omega), seriesExp(hat(omega)), 1e-12)

    const g = SE3.exp({ omega, v })
    const rows = hat(omega).map((row, i) => [...row, v[i]])
    const columns = matrix4(g.rotation, g.translation)
    near(
      [0, 1, 2, 3].flatMap(i => [0, 1, 2, 3].map(j => columns[4 * j + i])),
      seriesExp([...rows, [0, 0, 0, 0]]),
      1e-12,
    )

    const X = randomReal()
    near(SL2R.exp(X), seriesExp(X), 1e-12)
    const Z = randomTraceless()
    near(blocks(SL2C.exp(Z)), seriesExp(blocks(Z)), 1e-12)
  }
})

test('conjugates of a traceless matrix still have an exponential', () => {
  // A quarter turn about i takes diag(1/2, -1/2) to a matrix with zero diagonal, up to rounding.
  for (let trial = 0; trial < 200; trial++) {
    const g = SL2R.exp(randomReal())
    const antidiagonal = [
      [0, random()],
      [random(), 0],
    ]
    const X = SL2R.Ad(g, SL2R.Ad(SL2R.inverse(g), antidiagonal))
    near(SL2R.exp(X), SL2R.exp(antidiagonal), 1e-12)
    near(SL2C.exp(SL2R.toSL2C(X)), SL2R.toSL2C(SL2R.exp(antidiagonal)), 1e-12)
  }
})

test('long translations stay in the group', () => {
  for (const length of [5, 9, 15, 20, 100]) {
    const X = [
      [length, 0],
      [0, -length],
    ]
    const Z = [
      [complex(length, 1), complex(0)],
      [complex(0), complex(-length, -1)],
    ]
    near(SL2R.exp(X)[1][1] * Math.exp(length), 1, 1e-14)
    near(SL2C.exp(Z)[1][1].mul(Math.exp(length)), complex(Math.cos(1), -Math.sin(1)), 1e-14)
    // The geodesic up the imaginary axis, at distance 2 length from i.
    const { re: x, im: y } = halfPlane.act(SL2R.exp(X), I)
    near([x, y * Math.exp(-2 * length)], [0, 1], 1e-13)
  }
})

test('logarithms keep relative accuracy near the identity', () => {
  for (const size of [1e-3, 1e-7, 1e-8, 1e-12, 1e-160]) {
    const omega = randomVector(size)
    const v = randomVector()
    near(SO3.log(SO3.exp(omega)), omega, 1e-14 * size)
    near(SU2.log(SU2.exp(omega)), omega, 1e-15 * size)
    const twist = SE3.log(SE3.exp({ omega, v }))
    near(twist.omega, omega, 1e-14 * size)
    near(twist.v, v, 1e-14)
  }
  for (const size of [1e-3, 1e-7]) {
    const X = randomReal().map(row => row.map(x => size * x))
    near(SL2R.log(SL2R.exp(X)), X, 1e-15)
    const Z = randomTraceless().map(row => row.map(z => z.mul(size)))
    const back = SL2C.log(SL2C.exp(Z))
    near(back, Z, 1e-15)
    // The diagonal of exp(Z) loses digits next to 1, but the other entries do not.
    near([back[0][1], back[1][0]], [Z[0][1], Z[1][0]], 1e-15 * size)
  }
})

test('logarithms near and at a half turn', () => {
  for (const gap of [1e-3, 1e-7, 1e-12, 1e-15]) {
    for (let trial = 0; trial < 50; trial++) {
      const omega = unit(randomVector()).map(x => x * (Math.PI - gap))
      const R = SO3.exp(omega)
      const found = SO3.log(R)
      assert.ok(norm(found) <= Math.PI + 1e-15)
      near(SO3.exp(found), R, 1e-14)
      if (gap > 1e-14) near(found, omega, 1e-13)

      const g = SE3.exp({ omega, v: randomVector() })
      near(SE3.exp(SE3.log(g)), g, 1e-14)
    }
  }
  const half = [
    [1, 0, 0],
    [0, -1, 0],
    [0, 0, -1],
  ]
  near(SO3.log(half), [Math.PI, 0, 0], 0)
  near(interpolate(SO3, SO3.identity, half)(0.5), SO3.exp([Math.PI / 2, 0, 0]), 1e-15)
})

test('elliptic logarithms near trace -2', () => {
  for (const gap of [1e-3, 1e-7, 1e-10]) {
    const X = [
      [0, Math.PI - gap],
      [gap - Math.PI, 0],
    ]
    near(SL2R.log(SL2R.exp(X)), X, 1e-14)
    near(SL2C.log(SL2C.exp(SL2R.toSL2C(X))), SL2R.toSL2C(X), 1e-14)
  }
})

test('complex logarithms of maps with a large negative trace', () => {
  for (const length of [2, 10, 15, 20, 100]) {
    for (const angle of [Math.PI - 1e-3, 2, -2]) {
      const [grow, x, y] = [Math.exp(length), Math.cos(angle), Math.sin(angle)]
      const g = [
        [complex(grow * x, grow * y), complex(0)],
        [complex(0), complex(x / grow, -y / grow)],
      ]
      near(
        SL2C.log(g),
        [
          [complex(length, angle), complex(0)],
          [complex(0), complex(-length, -angle)],
        ],
        1e-13,
      )
    }
  }
})

test('SU(2) covers SO(3) twice', () => {
  for (let trial = 0; trial < 100; trial++) {
    const p = SU2.exp(randomVector(4))
    const q = SU2.exp(randomVector(4))
    const v = randomVector()
    near(SU2.toSO3(SU2.mul(p, q)), SO3.mul(SU2.toSO3(p), SU2.toSO3(q)), 1e-14)
    near(SU2.act(p, v), SO3.act(SU2.toSO3(p), v), 1e-15)
    near(SU2.toSO3(negate(p)), SU2.toSO3(p), 0)
    const lifted = SO3.toSU2(SU2.toSO3(p))
    near(lifted, p[0] < 0 ? negate(p) : p, 1e-14)
    near(SU2.toSL2C(SU2.mul(p, q)), SL2C.mul(SU2.toSL2C(p), SU2.toSL2C(q)), 1e-14)
  }
  const axis = unit([1, 2, 3])
  near(SO3.exp(axis, 2 * Math.PI), SO3.identity, 1e-15)
  near(SU2.exp(axis, 2 * Math.PI), [-1, 0, 0, 0], 1e-15)
  near(SU2.exp(axis, 4 * Math.PI), [1, 0, 0, 0], 1e-15)
  // Past a half turn SO(3) goes back the short way and SU(2) keeps going.
  near(
    SO3.log(SO3.exp(axis, 4)),
    axis.map(x => x * (4 - 2 * Math.PI)),
    1e-14,
  )
  near(
    SU2.log(SU2.exp(axis, 4)),
    axis.map(x => x * 4),
    1e-14,
  )
})

test('there is no interpolation in SU(2) from q to -q', () => {
  for (let trial = 0; trial < 500; trial++) {
    const q = SU2.exp(randomVector(4))
    assert.throws(() => interpolate(SU2, q, negate(q)), /logarithm/)
    // The lift through SO(3) may be q or -q. It never becomes a full turn about a random axis.
    const lift = SO3.toSU2(SU2.toSO3(q))
    if (q[0] < 0) assert.throws(() => interpolate(SU2, q, lift), /logarithm/)
    else near(interpolate(SU2, q, lift)(0.5), q, 1e-14)
  }
})

test('Hopf fibers project to the circles found by hopfCircle', () => {
  for (let trial = 0; trial < 50; trial++) {
    const base = unit(randomVector())
    const lift = hopfLift(base)
    near(hopf(lift), base, 1e-14)
    const circle = hopfCircle(new Vec3(...base))
    const center = [circle.center.x, circle.center.y, circle.center.z]
    const axis = unit([circle.axis.x, circle.axis.y, circle.axis.z])
    for (let j = 0; j < 8; j++) {
      const q = SU2.mul(lift, SU2.exp([0, 0, 1], (j * Math.PI) / 2))
      near(hopf(q), base, 1e-14)
      // hopfCircle writes z₁ = w + iz, z₂ = y + ix and projects from z₁ = -i.
      const [w, x, y, z] = q
      const p = [y / (1 + z), -w / (1 + z), x / (1 + z)]
      const offset = p.map((value, i) => value - center[i])
      near(norm(offset), circle.radius, 1e-12 * circle.radius ** 2)
      near(
        offset.reduce((sum, value, i) => sum + value * axis[i], 0),
        0,
        1e-12 * circle.radius ** 2,
      )
    }
  }
  for (const height of [1e-3, 1e-8, 1e-12]) {
    const base = [height, 0, -Math.sqrt(1 - height ** 2)]
    near(hopf(hopfLift(base)), base, 1e-15)
  }
  near(hopf(hopfLift([0, 0, -1])), [0, 0, -1], 0)
  near(stereographic([0, 1, 0, 0]), [1, 0, 0], 0)
  // The distance to the origin is tan(θ/4) for exp of a vector of length θ.
  for (const angle of [1, 5, 2 * Math.PI - 1e-6]) {
    const found = stereographic(SU2.exp([0, angle, 0]))[1]
    near(found / Math.tan(angle / 4), 1, 1e-8)
  }
  assert.throws(() => stereographic([-1, 0, 0, 0]), /outside/)
})

test('Möbius maps preserve hyperbolic distance in every model', () => {
  for (let trial = 0; trial < 200; trial++) {
    const g = SL2R.exp(randomReal(), 2)
    const h = SL2R.exp(randomReal(), 2)
    const z = complex(3 * random(), Math.exp(3 * random()))
    const w = complex(3 * random(), Math.exp(3 * random()))
    const d = halfPlane.distance(z, w)
    near(halfPlane.distance(halfPlane.act(g, z), halfPlane.act(g, w)), d, 1e-11)
    near(halfPlane.act(g, halfPlane.act(h, z)), halfPlane.act(SL2R.mul(g, h), z), 1e-10)

    const [p, q] = [z, w].map(halfPlane.toDisk)
    near(disk.distance(p, q), d, 1e-11)
    near(disk.act(g, p), halfPlane.toDisk(halfPlane.act(g, z)), 1e-13)
    near(disk.toHalfPlane(p), z, 1e-12 * (1 + z.abs() ** 2))

    const k = SL2C.exp(randomTraceless(), 1.5)
    const a = [random(), random(), Math.exp(2 * random())]
    const b = [random(), random(), Math.exp(2 * random())]
    const e = halfSpace.distance(a, b)
    near(halfSpace.distance(halfSpace.act(k, a), halfSpace.act(k, b)), e, 1e-10)
    near(halfSpace.fromBall(halfSpace.toBall(a)), a, 1e-12)
    // In the ball, cosh d = 1 + 2|x - y|² / ((1 - |x|²)(1 - |y|²)).
    const [x, y] = [a, b].map(halfSpace.toBall)
    const cosh = 1 + (2 * distance(x, y) ** 2) / ((1 - norm(x) ** 2) * (1 - norm(y) ** 2))
    near(Math.acosh(cosh), e, 1e-9)
    // The plane over the real axis is a copy of the hyperbolic plane.
    const [u, , t] = halfSpace.act(SL2R.toSL2C(g), [z.re, 0, z.im])
    near(complex(u, t), halfPlane.act(g, z), 1e-10 * (1 + t))
  }
  near(halfPlane.distance(I, complex(0, Math.E)), 1, 1e-15)
  near(disk.distance(complex(0), complex(Math.tanh(0.5))), 1, 1e-15)
})

test('the disk action never leaves the closed disk', () => {
  const turn = [
    [0, 1],
    [-1, 0],
  ]
  for (let trial = 0; trial < 2000; trial++) {
    const stretch = 10 * Math.abs(random())
    const g = SL2R.mul(
      SL2R.exp([
        [stretch, random()],
        [random(), -stretch],
      ]),
      SL2R.exp(turn, 3 * random()),
    )
    // The boundary point that g pushes away from hardest.
    const w = complex(...unit(coordinates(disk.act(SL2R.inverse(g), complex(0)))))
    assert.ok(disk.act(g, w).abs() <= 1 + 1e-15)
  }
})

test('the half-plane action keeps the boundary and the interior apart', () => {
  for (let trial = 0; trial < 200; trial++) {
    const g = SL2R.exp(randomReal(), 25)
    assert.equal(halfPlane.act(g, complex(3 * random())).im, 0)
    assert.ok(halfPlane.act(g, complex(3 * random(), 1e-20)).im > 0)
  }
})

test('SU(2) acts by rotations on the Riemann sphere and the ball', () => {
  for (let trial = 0; trial < 100; trial++) {
    const q = SU2.exp(randomVector(3))
    const g = SU2.toSL2C(q)
    const z = complex(3 * random(), 3 * random())
    near(
      riemannSphere.toSphere(riemannSphere.act(g, z)),
      SU2.act(q, riemannSphere.toSphere(z)),
      1e-14,
    )
    const p = [random(), random(), 1.1 + random()]
    near(halfSpace.toBall(halfSpace.act(g, p)), SU2.act(q, halfSpace.toBall(p)), 1e-14)
    // Hopf: q takes the north pole, infinity, to z₁/z₂.
    near(hopf(q), riemannSphere.toSphere(riemannSphere.act(g, infinity)), 1e-14)
  }
})

test('infinity is an ordinary point of the sphere', () => {
  const { act, toSphere, fromSphere } = riemannSphere
  const S = SL2R.toSL2C([
    [0, -1],
    [1, 0],
  ])
  assert.equal(act(S, complex(0)), infinity)
  near(act(S, infinity), complex(0), 0)
  near(toSphere(infinity), [0, 0, 1], 0)
  assert.equal(fromSphere([0, 0, 1]), infinity)
  for (const size of [1e-200, 1e-9, 1, 1e9, 1e200]) {
    const z = complex(0.6 * size, -0.8 * size)
    near(toSphere(z), toSphere(act(S, act(S, z))), 1e-15)
    if (size < 1e10) near(fromSphere(toSphere(z)).div(size), complex(0.6, -0.8), 1e-14)
    near(act(S, act(S, z)).div(size), complex(0.6, -0.8), 1e-15)
  }
  assert.equal(
    halfPlane.act(
      [
        [0, -1],
        [1, 0],
      ],
      complex(0),
    ),
    infinity,
  )
  near(halfPlane.toDisk(infinity), complex(1), 0)
  assert.equal(disk.toHalfPlane(complex(1)), infinity)
  assert.equal(disk.toHalfPlane(complex(1, 1e-310)), infinity)
  near(disk.toHalfPlane(I), complex(-1), 1e-15)
})

test('Möbius maps reach the largest numbers', () => {
  const large = complex(1.2e308, -1.2e308)
  const g = SL2R.toSL2C([
    [2, 1],
    [1, 1],
  ])
  near(riemannSphere.act(g, large), complex(2), 1e-15)
  near(
    riemannSphere
      .act(
        SL2R.toSL2C([
          [1, 5],
          [0, 1],
        ]),
        large,
      )
      .div(1.2e308),
    complex(1, -1),
    1e-15,
  )
  assert.equal(
    riemannSphere.act(
      SL2R.toSL2C([
        [2, 0],
        [0, 0.5],
      ]),
      large,
    ),
    infinity,
  )
  near(
    halfPlane.act(
      [
        [2, 1],
        [1, 1],
      ],
      complex(1e300, 1),
    ),
    complex(2),
    1e-15,
  )
  near(
    halfPlane.act(
      [
        [1, 0],
        [1, 1],
      ],
      infinity,
    ),
    complex(1),
    0,
  )
  assert.throws(() => finite(infinity), EvaluationError)
})

test('hyperbolic space reaches very large and very small heights', () => {
  const invert = SL2R.toSL2C([
    [0, -1],
    [1, 0],
  ])
  const g = SL2R.toSL2C([
    [2, 1],
    [1, 1],
  ])
  for (const t of [1e-300, 1e-200, 1, 1e200, 1e300]) {
    const [x, y, height] = halfSpace.act(invert, [0, 0, t])
    near([x, y, height * t], [0, 0, 1], 1e-15)
    near(
      halfSpace.act(
        SL2R.toSL2C([
          [2, 0],
          [0, 0.5],
        ]),
        [0, 0, t],
      )[2] / t,
      4,
      1e-15,
    )
    // Up the vertical line over 0, gp goes from 1 to 2 along a half circle.
    const [u, , h] = halfSpace.act(g, [0, 0, t])
    near(u, (1 + 2 * t * t) / (1 + t * t) || 2, 1e-15)
    near(Math.max(h * t, h / t), 1 / Math.min(1 + t * t, 1 + t ** -2), 1e-15)
  }
})

test('classification and fixed points', () => {
  const samples = [
    [
      'elliptic',
      [
        [0, 1],
        [-1, 0],
      ],
      1,
    ],
    [
      'parabolic',
      [
        [0, 1],
        [0, 0],
      ],
      1,
    ],
    [
      'parabolic',
      [
        [0.3, -0.9],
        [0.1, -0.3],
      ],
      1,
    ],
    [
      'hyperbolic',
      [
        [1, 0],
        [0, -1],
      ],
      2,
    ],
  ]
  for (const [type, X, count] of samples) {
    for (const size of [1e-7, 1e-3, 0.4, 1]) {
      for (let trial = 0; trial < 40; trial++) {
        const h = SL2R.exp(randomReal())
        const g = SL2R.exp(SL2R.Ad(h, X), size)
        for (const sign of [g, negate(g)]) {
          assert.equal(classify(sign), type)
          const points = halfPlane.fixedPoints(sign)
          assert.equal(points.length, count)
          for (const z of points) {
            const image = riemannSphere.act(SL2R.toSL2C(sign), z)
            near(riemannSphere.toSphere(image), riemannSphere.toSphere(z), 1e-6)
          }
        }
      }
    }
  }
  assert.equal(classify(SL2R.identity), 'identity')
  assert.equal(classify(negate(SL2R.identity)), 'identity')
  assert.deepEqual(halfPlane.fixedPoints(SL2R.identity), [])
  near(
    halfPlane.fixedPoints(
      SL2R.exp(
        [
          [0, 1],
          [-1, 0],
        ],
        0.4,
      ),
    )[0],
    I,
    1e-15,
  )
  assert.deepEqual(
    halfPlane.fixedPoints([
      [1, 1],
      [0, 1],
    ]),
    [infinity],
  )

  // One fixed point is close to infinity, on either side of the subtraction.
  const c = 1e-12
  for (const g of [
    [
      [0.5, 1],
      [c, 2 + 2 * c],
    ],
    [
      [2 + 2 * c, 1],
      [c, 0.5],
    ],
  ]) {
    const [far, close] = halfPlane.fixedPoints(g).map(z => z.re)
    const difference = g[0][0] - g[1][1]
    near(far * c, difference, 1e-11)
    near(close, -1 / difference, 1e-11)
  }

  // The trace i has square -1, which is less than 0 but not less than -4.
  assert.equal(
    classify([
      [I, complex(-1)],
      [complex(1), complex(0)],
    ]),
    'loxodromic',
  )

  const twisting = [
    [complex(1, 1), complex(0)],
    [complex(0), complex(-1, -1)],
  ]
  const turning = [
    [I, complex(0)],
    [complex(0), I.neg()],
  ]
  for (let trial = 0; trial < 100; trial++) {
    const h = SL2C.exp(randomTraceless())
    const g = SL2C.exp(SL2C.Ad(h, twisting), 0.5)
    assert.equal(classify(g), 'loxodromic')
    assert.equal(classify(SL2C.exp(SL2C.Ad(h, turning), 0.5)), 'elliptic')
    assert.equal(classify(SL2C.exp(SL2C.Ad(h, turning), Math.PI / 2)), 'elliptic')
    // The fixed points are the images of 0 and infinity.
    const expected = [complex(0), infinity].map(z =>
      riemannSphere.toSphere(riemannSphere.act(h, z)),
    )
    for (const z of riemannSphere.fixedPoints(g)) {
      const p = riemannSphere.toSphere(z)
      assert.ok(Math.min(...expected.map(q => distance(p, q))) < 1e-13)
    }
  }
})

test('the type, fixed points and logarithm of maps with large entries', () => {
  // Conjugates by z ↦ z + n, which are exact.
  const samples = [
    [
      'elliptic',
      [
        [0, -1],
        [1, 0],
      ],
      [I],
    ],
    [
      'hyperbolic',
      [
        [2, 1],
        [1, 1],
      ],
      [complex((1 + Math.sqrt(5)) / 2), complex((1 - Math.sqrt(5)) / 2)],
    ],
    [
      'parabolic',
      [
        [2, -1],
        [1, 0],
      ],
      [complex(1)],
    ],
  ]
  for (const n of [1e2, 1e4, 1e5, 1e6, 1e7]) {
    const shift = [
      [1, n],
      [0, 1],
    ]
    for (const [type, core, fixed] of samples) {
      const g = SL2R.mul(SL2R.mul(shift, core), SL2R.inverse(shift))
      for (const sign of [g, negate(g)]) {
        assert.equal(classify(sign), type)
        const points = halfPlane
          .fixedPoints(sign)
          .map(z => z.sub(n))
          .sort((p, q) => q.re - p.re)
        near(points, fixed, 1e-15 * n)
      }
      // The lower left entry does not change under the shift.
      const expected = SL2R.log(core)[1][0]
      near(SL2R.log(g)[1][0], expected, 1e-14)
      near(SL2C.log(SL2R.toSL2C(g))[1][0], complex(expected), 1e-14)
    }
  }
})

test('rounding does not invent a logarithm at trace -2', () => {
  for (let trial = 0; trial < 500; trial++) {
    const h = SL2R.exp(randomReal())
    const g = SL2R.mul(
      SL2R.mul(h, [
        [-1, 1],
        [0, -1],
      ]),
      SL2R.inverse(h),
    )
    assert.throws(() => SL2R.log(g), /logarithm/)
    assert.throws(() => SL2C.log(SL2R.toSL2C(g)), /logarithm/)
  }
  const turn = SL2R.exp(
    [
      [0, 1],
      [-1, 0],
    ],
    Math.PI,
  )
  assert.throws(() => SL2R.log(turn), /logarithm/)
})

test('bad input and missing logarithms are errors', () => {
  assert.throws(() => SO3.exp([0, NaN, 0]), /finite/)
  assert.throws(
    () =>
      SO3.log([
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, -1],
      ]),
    /rotation/,
  )
  assert.throws(
    () =>
      SO3.log([
        [2, 0, 0],
        [0, 2, 0],
        [0, 0, 2],
      ]),
    /rotation/,
  )
  assert.throws(
    () =>
      SO3.log([
        [NaN, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ]),
    /rotation/,
  )
  assert.throws(() => SU2.act([1, 1, 0, 0], [1, 0, 0]), /unit quaternion/)
  assert.throws(() => SU2.log([-1, 0, 0, 0]), /logarithm/)
  assert.throws(
    () =>
      SL2R.exp([
        [1, 0],
        [0, 1],
      ]),
    /trace/,
  )
  assert.throws(
    () =>
      SL2R.exp([
        [1000, 0],
        [0, -1000],
      ]),
    /Overflow/,
  )
  assert.throws(
    () =>
      SL2R.log([
        [2, 0],
        [0, 1],
      ]),
    /determinant/,
  )
  assert.throws(
    () =>
      SL2R.log([
        [-2, 0],
        [0, -0.5],
      ]),
    /logarithm/,
  )
  assert.throws(
    () =>
      SL2R.log([
        [-1, 1],
        [0, -1],
      ]),
    /logarithm/,
  )
  assert.throws(
    () =>
      SL2C.log(
        SL2R.toSL2C([
          [-1, 1],
          [0, -1],
        ]),
      ),
    /logarithm/,
  )
  assert.throws(() => halfPlane.act(SL2R.identity, complex(0, -1)), /y ≥ 0/)
  assert.throws(() => halfPlane.distance(complex(0), I), /y > 0/)
  assert.throws(() => halfPlane.distance(I, infinity), /y > 0/)
  assert.throws(() => disk.act(SL2R.identity, complex(1, 1)), /≤ 1/)
  assert.throws(() => halfSpace.act(SL2C.identity, [0, 0, 0]), /t > 0/)
  assert.throws(() => rigidBody([1, 0, 1]), /positive/)
  // The diagonal matrix of trace -5/2 has logarithms in SL(2,C).
  const g = SL2R.toSL2C([
    [-2, 0],
    [0, -0.5],
  ])
  near(SL2C.exp(SL2C.log(g)), g, 1e-15)
})

const inertia = [1, 2, 2.5]
const tumbling = { R: SO3.identity, L: [Math.sin(0.02), Math.cos(0.02), 0] }

function run(body, state, h, steps) {
  for (let i = 0; i < steps; i++) state = body.step(state, h)
  return state
}

test('a free body keeps its momentum and does not drift in energy', () => {
  const body = rigidBody(inertia)
  const energy = body.kineticEnergy(tumbling.L)
  const errors = [0, 0]
  let state = tumbling
  for (let i = 0; i < 200_000; i++) {
    state = body.step(state, 0.02)
    const half = i < 100_000 ? 0 : 1
    errors[half] = Math.max(errors[half], Math.abs(body.kineticEnergy(state.L) - energy))
  }
  // Measured 3.3e-7 of the energy in both halves of the run.
  assert.ok(errors[0] < 1e-6 * energy && errors[1] < 1.01 * errors[0], `energy errors ${errors}`)
  near(SO3.act(state.R, state.L), tumbling.L, 1e-10)
  near(SO3.mul(state.R, SO3.inverse(state.R)), SO3.identity, 1e-11)
  // Reversing time retraces the path.
  near(run(body, run(body, tumbling, 0.05, 1000), -0.05, 1000), tumbling, 1e-10)
})

test('an asymmetric body flips with the period given by an elliptic integral', () => {
  // Landau and Lifshitz, Mechanics, section 37, with K(k) from the arithmetic-geometric mean.
  const body = rigidBody(inertia)
  const [A, B, C] = inertia
  const twice = 2 * body.kineticEnergy(tumbling.L)
  const [p, q] = [C * twice - 1, 1 - A * twice]
  const [large, small] = [Math.max((C - B) * q, (B - A) * p), Math.min((C - B) * q, (B - A) * p)]
  let [a, g] = [1, Math.sqrt(1 - small / large)]
  while (a - g > 1e-15) [a, g] = [(a + g) / 2, Math.sqrt(a * g)]
  const period = ((2 * Math.PI) / a) * Math.sqrt((A * B * C) / large)

  const errors = [400, 800, 1600].map(steps => {
    const flipped = run(body, tumbling, period / 2 / steps, steps).L
    assert.ok(flipped[1] < -0.99)
    return distance(run(body, tumbling, period / steps, steps).L, tumbling.L)
  })
  for (const i of [0, 1]) {
    const order = Math.log2(errors[i] / errors[i + 1])
    assert.ok(Math.abs(order - 2) < 0.1, `order ${order}, errors ${errors}`)
  }
})

test('rotation and torque agree with an adaptive solver', () => {
  const weight = 0.7
  const arm = [0.3, -0.2, 1]
  const torque = R =>
    cross(
      arm,
      R[2].map(x => -weight * x),
    )
  const body = rigidBody(inertia, torque)
  const system = {
    dimension: 12,
    rhs(_t, y, out) {
      const R = [0, 3, 6].map(i => [...y.subarray(i, i + 3)])
      const L = [...y.subarray(9, 12)]
      const omega = body.angularVelocity(L)
      const push = torque(R)
      const turning = cross(L, omega)
      R.forEach((row, i) => out.set(cross(row, omega), 3 * i))
      out.set(
        turning.map((x, i) => x + push[i]),
        9,
      )
    },
  }
  const start = { R: SO3.exp([0.4, 0, 0]), L: [0.2, 1, 0.5] }
  const exact = solve(new Dop853(system, { rtol: 1e-12, atol: 1e-13 }), numbers(start), {
    from: 0,
    to: 5,
  }).y
  const errors = [200, 400, 800].map(steps =>
    distance(run(body, start, 5 / steps, steps), [...exact]),
  )
  for (const i of [0, 1]) {
    const order = Math.log2(errors[i] / errors[i + 1])
    assert.ok(Math.abs(order - 2) < 0.1, `order ${order}, errors ${errors}`)
  }
})

function cross(u, v) {
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
}

test('a symmetric top follows its exact motion for any step size', () => {
  // R(t) = exp(t R₀L₀/I₁) R₀ exp(t (1/I₃ - 1/I₁) L₃ e₃)
  for (const [across, along] of [
    [1, 0.3],
    [1, 1.8],
    [1, 1],
  ]) {
    const body = rigidBody([across, across, along])
    const start = { R: SO3.exp([0.3, 0.5, 0.2]), L: [0.6, -0.3, 1.1] }
    const rate = (1 / along - 1 / across) * start.L[2]
    const wobble = rate === 0 ? 7 : (2 * Math.PI) / Math.abs(rate)
    for (const steps of [1, 7, 1000]) {
      const end = run(body, start, wobble / steps, steps)
      const about = SO3.exp(SO3.act(start.R, start.L), wobble / across)
      const spin = SO3.exp([0, 0, 1], rate * wobble)
      near(end.R, SO3.mul(SO3.mul(about, start.R), spin), 1e-12)
      near(end.L, start.L, 1e-12)
    }
  }
})

test('a heavy top precesses steadily at the rate Lagrange found', () => {
  // Constant tilt θ needs I₃ω₃Ω - I₁ cos(θ) Ω² = mgl.
  const [across, along, mgl, tilt, rate] = [1, 0.3, 1, 0.5, 0.35]
  const spin = (mgl + across * Math.cos(tilt) * rate ** 2) / (along * rate)
  const top = rigidBody([across, across, along], ([, , [x, y]]) => [mgl * y, -mgl * x, 0])
  const start = {
    R: SO3.exp([0, tilt, 0]),
    L: [-across * rate * Math.sin(tilt), 0, along * spin],
  }
  const turn = (2 * Math.PI) / rate
  const errors = [2000, 4000].map(steps => {
    const end = run(top, start, turn / steps, steps)
    return distance(
      end.R.map(row => row[2]),
      start.R.map(row => row[2]),
    )
  })
  assert.ok(errors[1] < 1e-4, `errors ${errors}`)
  assert.ok(Math.abs(errors[0] / errors[1] - 4) < 0.5, `errors ${errors}`)
})
