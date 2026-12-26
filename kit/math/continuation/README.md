# Local solutions and monodromy

Import from `kit/math/continuation`. This module is pure TypeScript. It shares coordinate spaces, formula execution, derivatives and jets with [functions](../functions/README.md). The [root braid study](../../../docs/library/complex-monodromy.md) gives two certified examples and explains the proof. The general solver is numerical.

## Start with one root

```ts
import { space, linearize } from 'kit/math/functions'
import { complexFamily, monodromy } from 'kit/math/continuation'

const Z = space('root', 2)
const W = space('parameter', 2)
const cubic = complexFamily(Z, W, (z, w) => z.pow(3).sub(z.mul(3)).sub(w))
const A = cubic.branch([0, 0], [0, 0]) // root first, then parameter

const left = [
  [0, 0],
  [-2, 1],
  [-3, 0],
  [-2, -1],
  [0, 0],
]
const right = [
  [0, 0],
  [2, -1],
  [3, 0],
  [2, 1],
  [0, 0],
]
const trip = A.transport(left)
if (trip.complete) {
  const B = trip.arrival
  B.value // approximately [√3, 0]
  linearize(B.lift, B.base).pull([1, 0]) // approximately [1/6, 0]
  B.jet(6).coefficient(2, 0) // approximately [−√3/72, 0]
  B.jet(6).partial(1, 1) // approximately [0, −√3/36]
  B.transport(right)
}
```

A point z is given by its coordinates [real, imaginary]. Inside the function, z and w have the notation of [`Complex`](../complex/README.md): addition, subtraction, multiplication, division and integer powers. Use a number or a `Complex` for a constant. `complexFormula(Z, W, z => z.pow(2))` from `kit/math/complex` produces an ordinary formula for composition. `complexFamily` defines a residual F(z,w), with zero as the requested value. The parameter may enter any coefficient. These operations are holomorphic, so the residual is too, away from its poles. For the same reason `parts(z)` throws here: z̄ or |z|² would make the jets wrong. For general smooth real systems use `implicitFamily`.

## Choose the operation

| Operation                             | Contract                                                                                                                                                                                                                          |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `family.branch(z, w, options?)`       | A local solution centered at the supplied root and parameter. Off-constraint seeds, unresolved corrections and numerically singular charts throw.                                                                                 |
| `branch.correct(w)`                   | One correction from the center with diagnostics and reusable `push` and `pull` at the recovered point.                                                                                                                            |
| `branch.lift`                         | A local numerical map W → Z with pushes and pulls. Each evaluation starts from the same center. No guaranteed convergence radius. A successful distant Newton solve can land on another sheet. Use transport to prescribe a path. |
| `branch.series(direction, k)`         | Ordinary coefficients of the solution for w + t direction. Reuses the bordered factorization across orders.                                                                                                                       |
| `branch.jet(k)`                       | On a scalar complex family, a real two-input Jet computed from a single holomorphic series. Supports `composeJets` and `atOffset`.                                                                                                |
| `branch.transport(vertices, options)` | A polygon starting exactly at the branch parameter. One unit per edge. Returns the sampled path, `at(t)`, the time-to-solution map `lifted`, `end`, and an arrival branch only if complete.                                       |
| `monodromy(seed, loops, options)`     | Numerical orbit of one seed under based loops. Requires completed lifts and bijective endpoint matching on the discovered orbit.                                                                                                  |

Branch centers are snapshots. Transport preserves the original branch. `trip.lifted` differentiates with respect to time on open polygon edges. A vertex has a value but the API declines its two-sided time derivative. `trip.arrival.lift` differentiates with respect to all parameters at the endpoint. These two derivatives live in different spaces. A stopped lift can still be inspected through `end.t`. A stop alone cannot diagnose a singularity. Invalid inputs, nonfinite arithmetic and invalid starting charts can throw.

## Which root did we differentiate?

```ts
import { real, scalar, space } from 'kit/math/functions'
import { implicitFamily } from 'kit/math/continuation'

const F = scalar(space('z,w', 2), (z, w) => z.square().sub(w))
const positive = implicitFamily(real, real, F).branch([1], [1], {
  domain: ([w]) => w! > 0,
  accepts: ([z]) => z! > 0,
})
const root = positive.correct([4])
root.value // approximately [2]
root.push([1]) // approximately [0.25]
root.pull([3]) // approximately [0.75]
root.residual // maximum equation and driver mismatch
root.correction // size of the remaining undamped Newton correction
```

`requested` snapshots the input. `value` and `parameter` are the actual coordinates used in the implicit differential. Both the residual and full Newton correction must fit the absolute `tolerance` in the chosen coordinates, measured in the maximum norm. `iterations` counts accepted corrections. The bordered Jacobian must have full numerical rank at `rankTolerance`. These checks are sensitive to scaling. Near a fold the displacement test can decline a derivative that a residual-only test would have accepted. They cannot certify existence, regularity or a unique sheet.

`domain` restricts the requested parameter. `accepts` tests the recovered root against that request. Failed predicates raise `EvaluationError` for corrections, values, differentials and jets. Supply stable predicates. They apply to queries from this center. Transport follows the supplied polygon and creates a fresh arrival chart without these local predicates.

For $F=(z-w^2)(z-w+1)$ start at $(0,0)$. At $w=1$ a fresh correction finds $z=0$ with derivative 1. Transport along the real segment finds $z=1$ with derivative 2. Both are regular roots. The [selection tests](../../../test/kit/selection.test.mjs) show how a separating inequality can reject the unintended candidate. A rejected candidate never triggers an automatic search for another sheet.

## Reuse generator lifts

```ts
const orbit = monodromy(A, [left, right], { maxSheets: 3 })
const first = orbit.route([0, 1])
const second = orbit.route([1, 0])
first.permutation // [1, 2, 0]
second.permutation // [2, 0, 1]
first.at(1.25) // parameter and roots, in starting order
first.arrival(0).jet(4) // local function on the destination sheet
orbit.group().length // 6
```

Read words left to right. Arrays map starting indices to destination indices. Each route unit is **one loop**, even when its polygon has several edges. At an integer time the route uses the matched catalog representatives. For the raw numerical endpoint see `orbit.generators[g].lifts[i].end`. Supply reversed vertices to traverse a loop backwards. Reversing the order of a list of loops keeps their individual orientations.

The orbit builder visits each discovered branch under every generator once. A word of length L on m sheets costs O(Lm) index operations to assemble. Replaying a frame uses stored lifts and may correct interpolated points numerically. Group enumeration is optional and bounded separately because there may be m! permutations. The default cap is 10,000 elements. The tracker uses 32 nominal steps per edge and up to 12 recursive refinements per step. The orbit defaults to 64 sheets and an absolute Euclidean matching tolerance of 10⁻⁸. Choose scales for the problem. Nearby distinct roots can be merged by a loose tolerance. An incomplete path, ambiguous match, nonbijective action or exhausted budget prevents a group result. Use individual transports when only some sheets can follow a loop.

## Coupled systems

`implicitFamily(unknownSpace, parameterSpace, equations)` takes a real formula with unknowns first, parameters last and one residual per unknown. The supplied spaces identify the source and target of the local lift. The packed residual uses a separate space, so check coordinate order when authoring it. For x² = y and y² = w use four real unknowns and two parameters.

```ts
import { formula } from 'kit/math/functions'
import { implicitFamily } from 'kit/math/continuation'

const XY = space('x and y', 4)
const residual = formula(space('x, y, w', 6), XY, (a, b, c, d, u, v) => [
  a.square().sub(b.square()).sub(c),
  a.mul(b).mul(2).sub(d),
  c.square().sub(d.square()).sub(u),
  c.mul(d).mul(2).sub(v),
])
const start = implicitFamily(XY, W, residual).branch([1, 0, 1, 0], [1, 0])
const loop = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 0],
]
monodromy(start, [loop]).route([0]).arrival(0).value // approximately [0,1,−1,0]
```

For a general system `jet(branch.lift, x, k)` gives a full real jet wherever the local inverse is regular. Use `series(branch.lift, x, v, k)` for just one direction. The scalar holomorphic specialization `branch.jet(k)` derives mixed entries from one series. See [authoring examples](../../../docs/library/authoring-functions.md). Lower-level `levelSet` supplies tangent charts and `liftPath` follows a polygon under a square formula. The [platform study](../../../docs/library/monodromy.md) uses those primitives directly.

See [type checks](../../../test/kit/types/monodromy.ts) and [runtime tests](../../../test/kit/monodromy.test.mjs). The solver currently uses dense pivoted QR. It has no general path certificate, projective compactification, automatic branch-locus discovery or automatic singular endpoint resolution.
