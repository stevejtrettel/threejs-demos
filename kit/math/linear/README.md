# Small dense systems and Newton shooting

Use `kit/math` in Node, in a worker or in a demo. The examples use real double precision.

| Problem                               | Start with                                                     | Inspect                                                       |
| ------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------- |
| Square linear system                  | [`A.lu()`](#solve-several-systems-with-the-same-matrix)        | Zero pivots, reciprocal condition estimate and backward error |
| Linear fit or minimum-norm solution   | [`A.qr()`](#fit-all-equations-with-pivoted-qr)                 | Residual, rank threshold and separation diagnostic            |
| Weak directions or rank-sensitive fit | [`A.svd()`](#inspect-weak-directions-with-svd)                 | Singular values and how the solution changes with the cutoff  |
| Square nonlinear system               | [`newton(F, guess)`](#find-a-nearby-zero)                      | Status and residual at the accepted point                     |
| Noisy nonlinear measurements          | [`nonlinearLeastSquares(F, guess)`](#choose-a-nonlinear-solve) | Residual and gradient norm separately                         |
| Return to a regular level set         | [`correctLevelSet(F, guess)`](#choose-a-nonlinear-solve)       | Feasibility and rank of the constraint Jacobian               |

For a system defined by integrating an ODE, see [Newton shooting on a return section](../../../docs/library/shooting.md).

## Solve several systems with the same matrix

```ts
import { matrix, vector } from 'kit/math'

const A = matrix([
  [0, 4, 2],
  [1, 1, 1],
  [3, 1, 4],
])
const b = vector(2, 5, 4)
const F = A.lu()
const x = F.solve(b) // approximately (7, 3, -5)
const y = F.solveTranspose([1, -3, 2]) // Aᵀ y = (1, -3, 2)
const error = A.backwardError(x, b)
const reciprocal = F.rcond1() // approximately 1/28
const residual = A.mul(x).sub(b).norm()
```

For one solve use `A.solve(b)`. For a loop, factor once and call `F.solveInto(out, rhs)` with an n-element Float64Array, or `A.mulInto(out, x)` for products. Both support overlapping input and output buffers. Arithmetic methods return owned values. A factorization owns a snapshot, so changing A does not alter F.

- `matrix(rows)` and `Vector.from(x)` copy. Inputs include ordinary arrays, Float64Array and Vector.
- `Matrix.view(buffer, rows, cols, offset)` and `Vector.view(buffer, offset, dimension)` borrow contiguous storage. Matrix entries run along rows. Offsets count doubles. `A.row(i)` is a writable vector view. Use `.data` for the exact typed array window.
- `A.mul(B)` is a matrix product, `A.mul(x)` acts on a column vector, and `A.transpose()` creates a copy.

### Interpret the diagnostic before accepting a solve

LU uses partial row pivoting. `F.zeroPivot` is the first zero computed pivot index or undefined. Solving at a zero pivot throws. The determinant may underflow or overflow. Inspect `F.sign` and `F.logAbs` for the sign and natural logarithm of its magnitude.

`F.rcond1()` computes the reciprocal of ‖A‖₁ ‖A⁻¹‖₁ by solving for scaled coordinate vectors one column at a time. The first request costs n additional triangular solve pairs, then the result is cached. Values near zero indicate sensitivity. `A.backwardError(x,b)` reports the maximum componentwise ratio |b−Ax| / (|A||x|+|b|), with 0/0 taken as zero. Compute it with the original matrix. A small backward error can coexist with a large solution error. These are working-precision diagnostics. Extreme scaling can still cause overflow in intermediate operations.

## Fit all equations with pivoted QR

```ts
import { matrix } from 'kit/math'

// Fit b(t) ≈ x₀ + t x₁ from five measurements
const A = matrix([
  [1, -2],
  [1, -1],
  [1, 0],
  [1, 1],
  [1, 2],
])
const b = [0, 0, 3, 4, 8]
const { x, rank, residual, residualNorm } = A.leastSquares(b)
// x ≈ [3,2], rank = 2, residualNorm ≈ 2
const stationarity = A.transpose().mul(residual).norm() // near zero
```

The residual is Ax − b on the original data. For an untruncated problem it should be perpendicular to the columns of A. A large residual can be consistent with a good fit when measurements disagree. Each equation has equal weight. Scaling a row and the corresponding measurement changes that weight.

For multiple observations, reuse a snapshot with `const F = A.qr({rtol: 1e-10})`. Use `F.solve(b)` for the vector alone or `F.leastSquares(b)` with diagnostics. `A.solve(b)` remains a square LU solve. `A.rank(options)` and `A.kernel(options)` each factor once. Use `F.rank` and `F.kernel()` to share a factorization. The latter returns orthonormal vectors in the original coordinate order.

The factorization satisfies A[:, F.permutation] = QR. `F.Q()` and `F.R()` build full m×m and m×n matrices on request. `F.applyQ(x)` and `F.applyQT(x)` use the stored Householder reflectors. Column norms are recomputed after each step. This favors straightforward arithmetic over blocked performance for large matrices.

For rank r below n, factor the transpose of the first r rows of R a second time, without pivoting. This [complete orthogonal factorization](https://netlib.org/lapack/lug/node43.html) gives the minimum Euclidean norm solution and an orthonormal kernel basis. Simply zeroing the trailing variables after [column pivoting](https://netlib.org/lapack/lug/node42.html) would generally give a different answer. The second factorization is lazy and reused. When the cutoff deliberately removes nonzero directions, the solution and kernel refer to the truncated model. Q, R and the reported residual still refer to the original matrix.

### Inspect a rank decision

```ts
const F = A.qr({ rtol: 1e-10, atol: 0 })
const { rank, diagonal, threshold } = F
const { separated, retainedLower, discardedUpper } = F.rankDiagnostics()
```

Rank counts consecutive leading pivots with |Rᵢᵢ| above max(atol, rtol |R₁₁|). Defaults are zero absolute tolerance and max(m,n) times Number.EPSILON relative tolerance. Choose tolerances in light of data uncertainty, coordinate units and scaling. This rule differs from the condition-based decision in [LAPACK DGELSY](https://netlib.org/lapack/double/dgelsy.f).

For the optional diagnostic, partition R at r into upper triangular R₁₁, upper right R₁₂ and trailing R₂₂. In exact arithmetic the smallest retained singular value of A is at least 1/‖R₁₁⁻¹‖F by submatrix interlacing. The next singular value is at most ‖R₂₂‖F because dropping R₂₂ leaves a rank-r approximation. The diagnostic uses r additional triangular solves and reports whether these bounds straddle the cutoff. The lower bound is +∞ at rank zero. These are floating-point checks, without certification. If `separated` is false, inspect alternative tolerances or compare with an SVD. The diagnostic never changes the solution.

The [QR tests](../../../test/kit/qr.test.mjs) include a [Kahan-type matrix](https://math.nist.gov/MatrixMarket/data/MMDELI/kahan/kahan.html). All 32 pivots exceed 10⁻¹⁰, yet a unit vector has image norm about 3 × 10⁻¹⁵. The diagnostic flags this decision as inconclusive.

### Explore the geometry

Run `node experiments/math/least-squares/run.mjs` from the repository root or read the [examples](../../../experiments/math/least-squares/examples.ts).

- **Linkages.** A Bricard octahedron and a locked assembly both have rank 8 and one infinitesimal flex. For a unit kernel vector w, fit J a = −D²F[w,w]. The two residual norms are about 4 × 10⁻¹⁶ and 1.69 respectively. A nonzero incompatibility obstructs second-order motion. A small residual alone cannot establish a finite flex.
- **Ranging.** Recover one spatial joint from six simulated noisy distances to the platform's ground anchors. The example uses a local Gauss–Newton loop. Reflection in the ground plane preserves every observation. At height 10⁻⁹ the numerical rank changes from 2 to 3 as rtol changes from 10⁻⁸ to 10⁻¹². At height zero there is no first-order sensitivity to height.

Run `node --test test/kit/qr.test.mjs experiments/math/least-squares/*.test.mjs` to repeat these checks.

## Inspect weak directions with SVD

Use `A.svd()` or `svd(A)` to see which unit displacements produce small changes in the observations. The default methods `A.rank()`, `A.kernel()` and `A.leastSquares(b)` still use pivoted QR.

```ts
const A = matrix([
  [0, 2, 0],
  [1e-8, 0, 0],
])
const F = A.svd()
const b = [4, 3]
const x = F.solve(b) // [3e8, 2, 0]
const G = F.atTolerance({ rtol: 1e-6 }) // reuse the same singular vectors
const fit = G.leastSquares(b) // x = [0, 2, 0], residualNorm = 3
const invisible = G.kernel() // two orthonormal vectors
const reconstructed = G.U().mul(G.S()).mul(G.V().transpose())
```

For m×n input and d = min(m,n), the thin factors U, S, V have shapes m×d, d×d, n×d. `F.values` contains all d singular values in decreasing order, including zeros. The factors reconstruct the original snapshot at every tolerance. `F.left(i)` and `F.right(i)` give individual columns of the full orthonormal bases, indexed from zero. For i < d, A vᵢ = σᵢ uᵢ. Signs are arbitrary, and repeated singular values can give different bases for the same subspace.

Rank counts singular values strictly above max(atol, rtol σ₁), with the same default tolerances as QR. `atTolerance` replaces the cutoff options and keeps the entire decomposition. For rank r, `kernel()` returns the last n−r right vectors and `leftKernel()` the last m−r left vectors. They span the null spaces of the truncated matrix and its transpose. `solve(b)` applies the truncated pseudoinverse directly to obtain the minimum-norm least-squares solution. `leastSquares(b)` also measures Ax − b against the original data. To materialize the n×m matrix, use `F.pseudoinverse()` or `A.pseudoinverse(options)`.

The [implementation](svd.ts) uses one-sided cyclic Jacobi rotations on A (on Aᵀ for wide input). As in [LAPACK DGESVJ](https://netlib.org/lapack/lapack_routine/dgesvj.f), convergence is based on normalized column inner products. Forming AᵀA can lose a weak direction to rounding. `F.sweeps` includes the final orthogonality check. Exceeding `maxSweeps` (default 128) throws. Extreme differences of scale can still cause underflow or overflow. Treat singular values near the uncertainty in A as estimates.

Run `node experiments/math/svd/run.mjs` for the [geometry examples](../../../experiments/math/svd/examples.ts).

- **Linkages.** Pair the infinitesimal flex w with a unit self-stress s. The magnitude of sᵀD²F[w,w] is about 3 × 10⁻¹⁶ for the Bricard example and 1.69 for the locked assembly, matching the QR residuals above.
- **Ranging.** At height 10⁻⁹ the weakest right singular vector is nearly vertical and σₘᵢₙ ≈ 1.63 × 10⁻⁹. Changing rtol from 10⁻⁸ to 10⁻¹² retains this direction.
- **Registration.** Fit a rotation to noisy platform points. A determinant constraint rules out reflections.

Run `node --test test/kit/svd.test.mjs experiments/math/svd/*.test.mjs` for these checks and the Kahan example. At the same absolute cutoff of 10⁻¹⁰ the SVD gives rank 31, with σₘᵢₙ ≈ 2.86 × 10⁻¹⁵.

For an independent comparison, run `python3 experiments/math/svd/compare_lapack.py` with Apple Accelerate or an LP64 LAPACK installation. This optional check compares ranks, spectra and minimum-norm solutions with DGELSS on 171 seeded systems at three scales. The singular value errors are normalized by the largest reference singular value.

## Find a nearby zero

```ts
import { newton } from 'kit/math'
import { formula, systemFromFormula, space } from 'kit/math/functions'

const plane = space('xy', 2)
const f = formula(plane, plane, (x, y) => [x.square().add(y.square()).sub(5), x.sub(y).sub(1)])
const result = newton(systemFromFormula(f), [1, 0])
if (result.kind === 'failed') throw new Error(result.reason)
const solution = result.x // near (2, 1)
const J = result.evaluation.jacobian // at the accepted point
```

For an expensive numerical solve, supply a callback returning `{ residual, jacobian, ... }`. Newton evaluates it once per iterate and returns the last evaluation, including any recorded trajectories. The [single shooting](../../../experiments/math/surface-curves/closed.ts) example solves with DP−I. [Multiple shooting](../../../experiments/math/surface-curves/multiple.ts) assembles a cyclic block Jacobian and uses the same solver.

Newton takes full steps by default. Scale the equations and start near a solution. The default stopping test is absolute Euclidean residual ≤ 1e−10 and the default limit is 16 steps. Other statuses are `limit`, `singular`, `stalled` (no representable change) and `ill-conditioned` (below an explicitly supplied `minRcond` before a step). A small residual alone does not establish uniqueness.

## Choose a nonlinear solve

Each solver takes a callback returning `{ residual, jacobian }` at a point. Supply a formula with `systemFromFormula` or return your own evaluation, optionally carrying a trajectory or other data. Treat inputs as read-only and give each result its own storage.

```ts
import { newton, nonlinearLeastSquares, correctLevelSet } from 'kit/math'

const ray = newton(landingError, seed, { backtracking: true })
const fit = nonlinearLeastSquares(rangeErrors, initialPosition)
const point = correctLevelSet(constraints, query)
```

- **Square.** With `backtracking: true`, Newton tries a full step, then halves it until ½‖r‖² decreases by at least 10⁻⁴ α ‖r‖² for step fraction α. This is a simple [sufficient decrease search](https://petsc.org/release/manualpages/SNES/SNESLINESEARCHBT/). After `maxBacktracks` halvings (default 32), failure returns `line-search-failed`. Damping can change which root you reach.
- **Tall or square.** `nonlinearLeastSquares` minimizes ½‖r‖² locally. The default [Levenberg–Marquardt](https://ceres-solver.readthedocs.io/latest/nnls_solving.html#levenberg-marquardt) step solves the stacked least-squares problem with rows J and μI and right-hand side (−r, 0) by QR. Initially μ² is `damping` (default 0.001) times the largest squared column norm. Accept when actual reduction exceeds 10⁻⁴ times predicted reduction. Halve μ for ratios above 0.75 and double it below 0.25 or on rejection. Rejection reuses the current linearization, with up to `maxRetries` (default 24) extra trials before `no-progress`. For full undamped QR steps use `method: 'gauss-newton'`.
- **Wide or square.** `correctLevelSet` solves Jp = −r for the minimum Euclidean norm step by pivoted QR. This uses backtracking by default. A step requires full row rank under the QR `rtol` and `atol` cutoffs. Rank loss returns `singular`. Reaching the level set gives no guarantee of minimizing total displacement.

All three return `x`, the accepted `evaluation`, `residual`, its Euclidean norm `error`, accepted `iterations`, callback `evaluations`, `rejected` trials and `invalidTrials`. A trial outside the chart can throw `EvaluationError` to request a shorter or more regularized step. Errors at the initial point, on unguarded full steps and unclassified callback exceptions propagate.

A result is `complete` if `error ≤ tolerance` (default 10⁻¹⁰), and otherwise `failed` with a `reason`. `requireComplete(result)` throws for a failure. Fitting also reports the undamped QR `rank` and `gradientNorm` = ‖Jᵀr‖. A fit is also complete, with `exact: false`, where the gradient norm reached `gradientTolerance` (default 10⁻¹⁰) while the residual exceeded tolerance. Even a maximum can pass this test. The default iteration limit for fitting is 64. Tolerances are absolute, damping is isotropic and all coordinates use Euclidean units. Scale residuals and variables to the problem.

Run `node experiments/math/nonlinear/run.mjs` for [all three comparisons](../../../experiments/math/nonlinear/examples.ts). In the [ellipse sketch](../../../demos/ellipse-projection/main.ts), each full correction is normal to the current level curve. The nearest point instead solves a scalar multiplier equation for an exterior query. At (4, 2) the endpoint distances are 2.22370 and 2.03063. Run `npm run dev` and open `/demos/ellipse-projection/` to move the query.

## Design evidence

The [earlier matrix](../../../src/math/linear-algebra/Matrix.ts) and the AD Jacobian already store rows contiguously. The vector layout follows math-lib revision f865b37. A fixed absolute pivot threshold in that checkout would reject a tiny scalar multiple of the identity. We separate zero pivots from sensitivity, following the distinction in [LAPACK DGETRF](https://netlib.org/lapack/double/dgetrf.f) and [DGESVX](https://netlib.org/lapack/double/dgesvx.f). Our solver has no equilibration or iterative refinement. The [continuation QR factorization](../continuation/rows.ts) retains its own rank and null-space semantics.

Run `node --test test/kit/linear.test.mjs experiments/math/surface-curves/*.test.mjs` from the repository root. The [typed example](../../../test/kit/types/dense.ts) also runs in the public tests.
