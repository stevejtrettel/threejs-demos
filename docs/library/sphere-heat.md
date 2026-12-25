# Heat on a sphere

[Model](../../demos/sphere-heat/model.ts) · [Edge flip](../../demos/sphere-heat/edit.ts) · [Tests](../../test/kit/sphere-heat.test.mjs) · [DDG comparisons](ddg.md)

Open **sphere-heat** with `npm run dev`. Hold the step count fixed at 16 and refine from 42 to 2,562 vertices. The right sphere shows the signed discrepancy from applying the same time method on the smooth sphere. Its color scale changes with the mesh. Read the numbers below it before comparing pictures. Return to 162 vertices and switch between **Interpolate** and **Conserve** to see what happens to the integral after a single edge flip.

## One surface, several initial fields

```ts
import { backwardEulerHeat, meshMetric, sample } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { prepare, requireComplete, solve } from 'kit/math/problems'
import { sphere } from './demos/ddg/mesh.ts'

const mesh = triangleMesh(sphere(2))
const S = meshMetric(mesh)
const heat = prepare(S, backwardEulerHeat({ dt: 0.025 }))
const initial = sample(mesh, x => x)
const run = solve({ initial, steps: 16 }, heat)
const u = requireComplete(run)
const total = S.integral(u)
const energy = S.dirichlet(u, u)
const reading = u.evaluate(mesh.point(0, [0.2, 0.3, 0.5]))
const constant = requireComplete(solve({ initial: sample(mesh, () => 1), steps: 16 }, heat))
```

The input stores consecutive Cartesian triples in a Float64Array named `x` and consecutive oriented index triples in a zero-based Uint32Array named `faces`. The [metric](../../kit/mesh/README.md) checks paired opposite edges, vertex links and nondegenerate faces. It accepts a boundary and several pieces. This study uses one closed surface. Self-intersections are outside these checks. The mesh copies both buffers. A new mesh has a new identity even for identical data. Reuse the same mesh when sharing fields, probes or a prepared solver. Each field owns its coefficients. The arrays returned by `coefficients()` and `geometry()` are copies.

The temperature is a scalar at each vertex. Between vertices the reconstruction is linear in the face's barycentric weights in stored corner order. For each edge the positive stiffness uses half the sum of its opposite cotangents as the weight on a difference. Individual weights can be negative. The lumped mass at each vertex is one third of the sum of incident face areas. The [tests](../../test/kit/mesh.test.mjs) compare this [assembly](../../kit/mesh/assembly.ts) with the one the [older DDG study](../../demos/ddg/assembly.ts) keeps.

For $M \dot u = -Ku$, backward Euler solves

$$
(M + \Delta t K)u_{j+1} = Mu_j.
$$

The left side is positive definite for positive time steps, including on constants. The kernel of $K$ gives the conservation law $1^T M u_{j+1} = 1^T M u_j$. The prepared method reuses a diagonal preconditioner and conjugate gradient workspace. By default every step must pass a fresh relative Euclidean residual check at $10^{-12}$ within 1,000 iterations. A failed run reports its reason and number of completed steps. Successful solves establish this residual criterion. Accuracy of the continuum field and positivity at each vertex need separate checks.

## Which error gets smaller?

Use $u(0)=x$ on the unit sphere. At the same nodes compare the computed $u$, the smooth solution $v=e^{-2t}x$, and backward Euler applied to the exact spherical mode $w=(1+2t/n)^{-n}x$. Report the norms of $u-w$, $w-v$ and $u-v$ with $\|d\|^2=d^T M d/(1^T M 1)$. The three norms need no additive relation. These are weighted nodal comparisons. They omit interpolation error inside triangles.

Run `node demos/sphere-heat/check.mjs`. At $t=0.4$ with 16 steps the time error is 0.00507061.

| Vertices | Spatial RMS | Total RMS |
| ---: | ---: | ---: |
| 12 | 3.38e−16 | 0.00507061 |
| 42 | 1.82e−3 | 0.00544929 |
| 162 | 3.70e−4 | 0.00509283 |
| 642 | 8.17e−5 | 0.00507206 |
| 2,562 | 1.95e−5 | 0.00507071 |

The regular icosahedron is an exceptional control. Symmetry makes all three coordinate vectors eigenvectors with one common eigenvalue. The sum of their stiffness energies equals twice the area because the embedding has two orthonormal tangent directions per triangle. Their squared mass norms sum to the area because each vertex lies on the unit sphere. Hence this eigenvalue is exactly two. One could easily mistake this for evidence that a coarse mesh resolves the full heat equation.

At fixed 162 vertices, doubling the steps from 16 to 32, 64 and 128 changes the computed field by 0.002506, 0.001275 and 0.000643 respectively. This compares actual discrete solves at fixed space resolution. The separate smooth-mode time error also nearly halves each time.

The [spectral test](../../test/kit/sphere-heat.test.mjs) uses the first three positive modes from the [block eigensolver](spectrum.md). For mass-orthonormal columns $Q$, the projector is $QQ^TM$. Rotating two columns leaves the projected field unchanged to roundoff. Keeping only the first column changes it.

## One edit after the last step

```ts
import { flip, patch } from './demos/sphere-heat/edit.ts'

const edit = flip(S, patch(S))
const sameReadings = edit.transfer(u, 'interpolate')
const sameHeat = edit.transfer(u, 'conserve')
const next = prepare(edit.after, backwardEulerHeat({ dt: 0.025 }))
const later = requireComplete(solve({ initial: sameHeat, steps: 2 }, next))
```

The two triangles are generally noncoplanar. Changing their diagonal changes the polyhedral area and the measure while every node remains fixed. Interpolation retains all nodal values. For conservation, let $D$ be the deficit in heat after interpolation. Add $D/\sum_{i\in P}m_i^{new}$ to each of the four affected nodal values. Use their entire new masses, including contributions from adjacent unchanged faces. This minimizes the lumped squared correction among changes supported on these four nodes. It enforces one global scalar constraint. When total area changes, preservation of every constant and its integral are incompatible.

At the default 162 vertices and 16 steps, interpolation changes the integral by $1.13\times10^{-4}$. Conservation reduces that drift to rounding, below $10^{-16}$, with an RMS nodal change of $5.73\times10^{-5}$. Minimum patch quality $4\sqrt3 A/\sum_i\ell_i^2$ drops from 0.988 to 0.461. Both views compare the transferred field right after the edit. Continuing the evolution requires preparing the successor.

The demo uses the kit's [flip](../../kit/mesh/README.md#change-one-edge). The edit checks the predecessor of each field and face point. It invalidates picks in either replaced face and retains the other barycentric coordinates. A retained location can acquire a new field value. The tests flip a second time, reject a skipped edit and continue heat on the changed surface. This local experiment assumes the selected pair admits a diagonal exchange. General remeshing and transfer between unrelated meshes remain open.

## Cost and checks

In a local Node 26 run at 162 vertices, building the sphere and assembling took about 0.24 ms. Preparation on the assembled surface took 0.004 ms, a 16-step run with initial field $1+x$ took 0.26 ms, and a flip with full reassembly took 0.26 ms. Each transfer took about 0.001–0.002 ms. The script times these separately after warmup. The timings depend on the machine and runtime. Seven Float64 work arrays use 9,072 bytes beyond the assembled surface. A retained scalar field uses 1,296 coefficient bytes plus its reference to the surface and object overhead.

Run `node --test test/kit/sphere-heat.test.mjs` for conservation with nonzero mean, agreement with the earlier DDG solve, failure and ownership checks, independent refinements, the transfer comparison and the rotated projector. For the interactive view, a mesh change builds both surfaces again. A time step change recomputes the heat on the existing surface. Transfer choices use the retained field. Probing, toggling the wireframe and resizing require no further heat solves.
