# Complex numbers

Everything in the kit that needs a complex number uses this one.

```ts
import { complex, exp, I, log, polynomial, sqrt } from 'kit/math/complex'

const z = complex(1, 2) // 1 + 2i
const w = z.pow(2).add(1).div(z) // z + 1/z
w.re // 1.2
w.abs() // 2
exp(I.mul(Math.PI)) // −1, up to rounding
sqrt(-4) // 2i
log(-1).im // π

const p = polynomial([-1, 0, 0, 1]) // z³ − 1, constant term first
p(complex(-0.5, Math.sqrt(3) / 2)) // 0, up to rounding
```

Arithmetic is a method and a function is a function: `z.mul(w)`, `sin(z)`. Real numbers can be used anywhere a complex number is expected. Values never change once made.

|                            |                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------ |
| Make a number              | `complex(re, im)`, `complex(re)`, `I`                                                                  |
| Read it                    | `z.re`, `z.im`, `z.abs()`, `z.arg()`                                                                   |
| Arithmetic                 | `z.add(w)`, `z.sub(w)`, `z.mul(w)`, `z.div(w)`, `z.pow(n)` for an integer n, `z.neg()`, `z.conj()`     |
| Functions                  | `exp`, `log`, `sqrt`, `pow(z, w)`, `sin`, `cos`, `tan`, `sinh`, `cosh`, `tanh`, `asin`, `acos`, `atan` |
| Make a function            | `polynomial([c0, c1, …])` and `rational([p0, …], [q0, …])`, each called as `f(z)`                      |
| Differentiate a polynomial | write its coefficients: `[c1, 2 * c2, 3 * c3, …]`                                                      |
| Color                      | `phaseColor(z)`, described below                                                                       |
| Points of the sphere       | `infinity`, `ratio(w, z)`, `homogeneous(p)`, `finite(p)`, described below                              |
| Inside a formula           | `complexFormula`, `complexExpr`, `parts`, described below                                              |

For types, a function's argument is a `Scalar`, meaning `Complex | number`, and its result is a `Complex`.

A number becomes a point to draw with `[z.re, z.im]`. Saved as JSON or sent to a worker, it arrives as a plain `{ re, im }` without methods. Make it a number again with `complex(saved.re, saved.im)`.

## Infinity

∞ is a point of the Riemann sphere and not a number, so it is a separate value. A `SpherePoint` is `Complex | typeof infinity`. TypeScript will not let you do arithmetic on one until you have dealt with ∞.

```ts
import { complex, infinity, ratio, type SpherePoint } from 'kit/math/complex'

const invert = (z: SpherePoint) => (z === infinity ? complex(0) : ratio(1, z))
invert(complex(0)) // infinity
```

`ratio(w, z)` is the point w/z. Unlike `w.div(z)`, it gives `infinity` when z = 0. It throws when both are 0. `homogeneous(p)` goes the other way, to `[w, z]` with p = w/z. Use it to apply a matrix to a point, as `riemannSphere.act` does in [Lie groups](../lie/README.md). When you know that a point is not ∞, `finite(p)` returns it as a number, and throws if you were wrong.

## Branch cuts

Each function takes its principal value. On a cut it is continuous from one side:

| Function                                                | Cut                  | On the cut                                                  |
| ------------------------------------------------------- | -------------------- | ----------------------------------------------------------- |
| `arg`, `log`, `sqrt`, `pow(z, w)` with w not an integer | (−∞, 0)              | from above: arg = π, √−4 = 2i                               |
| `asin`, `acos`                                          | (−∞, −1) and (1, ∞)  | from above on the left, from below on the right             |
| `atan`                                                  | i(1, ∞) and −i(1, ∞) | from the right on the upper cut, from the left on the lower |

These are the cuts of [DLMF §4.2](https://dlmf.nist.gov/4.2) and [§4.23](https://dlmf.nist.gov/4.23), which allow both values on a cut. The choice between them is the one Mathematica makes.

At 0 itself, `arg` and `sqrt` give 0 and `log` throws. Powers give z⁰ = 1 and 0^w = 0 when Re w > 0, and any other power of 0 throws.

There is no negative zero, so −1 is the same number however you reach it, and `sqrt(-1)` is always i. The price is that `sqrt(z.conj())` equals `sqrt(z).conj()` everywhere except on the cut.

## Poles and overflow

A `Complex` is always finite. Dividing by zero, evaluating at a pole, taking log 0 or overflowing throws an `EvaluationError`. A kit surface turns that into a hole:

```ts
import { sample, grid, surface } from 'kit/math'
import { complex, rational } from 'kit/math/complex'

const f = rational([1], [-1, 0, 1]) // 1/(z² − 1)
const graph = surface([-2, 2], [-1, 1], (x, y) => [x, y, f(complex(x, y)).abs()])
sample(graph, grid(graph.domain, { samples: [5, 3] })).issues.size // 2, the poles at ±1
```

In your own loop, catch that error and let any other through:

```ts
import { EvaluationError } from 'kit/math'

function valueOrNothing(f, z) {
  try {
    return f(z)
  } catch (error) {
    if (error instanceof EvaluationError) return undefined
    throw error
  }
}
```

## Domain coloring

`phaseColor(z)` returns `[r, g, b]` in sRGB, each from 0 to 1. The hue is arg z: positive numbers are red, i is yellow-green, negative numbers are cyan and −i is violet. The lightness is black at 0, full color on |z| = 1 and tends to white as |z| → ∞. White is therefore a natural color for a pole, where there is no number to color. Around a zero the hues run red, yellow, green counterclockwise, and around a pole clockwise. To use the result in three.js, call `new Color().setRGB(r, g, b, SRGBColorSpace)`.

## Accuracy

Compared with Python's `cmath` at 7000 points per function, with |z| from 10⁻¹² to about 160 and clustered near ±1 and ±i, the error |computed − exact| / |exact| stayed below 10⁻¹⁵. For `log`, `sqrt` and the inverse functions the points also went up to 10³⁰⁷. `pow(z, w)` with w not an integer is less accurate: its error grows like |w log z| times 10⁻¹⁶, and reached 10⁻¹³ at |z| = 10¹⁰⁰. The bound is on the whole number: a real or imaginary part much smaller than the other may have fewer correct digits. `z.pow(n)` loses about one unit of rounding for each multiplication that repeated products would take.

Parts smaller than about 10⁻³⁰⁷ are stored with fewer digits, and results made from them can be wrong in the first digit. If the parts of z are so large that |z| passes 1.8 × 10³⁰⁸, `z.abs()` is `Infinity`, and `log`, `sqrt`, `asin` and `acos` throw.

## Inside a formula

A [formula](../functions/README.md) has exact derivatives. `ComplexExpr` is a complex number inside one, with the same `add`, `sub`, `mul`, `div`, `pow` and `neg`. So one function can serve both:

```ts
import { complex, complexFormula, type Arithmetic } from 'kit/math/complex'
import { linearize, space } from 'kit/math/functions'

function cubic<Z extends Arithmetic<Z>>(z: Z) {
  return z.pow(3).sub(z.mul(3))
}
cubic(complex(0, 1)) // −4i
const f = complexFormula(space('z', 2), space('w', 2), cubic) // the same map as a formula
linearize(f, [0, 1]).push([1, 0]) // f′(i) = −6, as [−6, 0]
```

These operations are holomorphic, so every map built from them has a complex derivative. For a map into space, or one that uses z̄ or |z|, take the real and imaginary parts and go on with real expressions:

```ts
import { complexExpr, parts } from 'kit/math/complex'
import { formula, space } from 'kit/math/functions'

// The graph of Re 1/(z² + 1).
const graph = formula(space('z', 2), space('xyz', 3), (x, y) => {
  const z = complexExpr(x, y)
  const [height] = parts(z.pow(2).add(1).pow(-1))
  return [x, y, height]
})
```

Division in a formula squares the size of the denominator, so it overflows for sizes above about 10¹⁵⁴ and loses digits below 10⁻¹⁵⁴. A `Complex` does not. To solve f(z) = w along a path, see [continuation](../continuation/README.md).

The inverse hyperbolic functions and gamma, elliptic and theta functions are not here. The method behind each function is cited in [elementary.ts](elementary.ts).
