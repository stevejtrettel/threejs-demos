# Which linkages can move?

[Interactive study](../../demos/linkage-flex/main.ts) · [Assemblies](../../experiments/math/linkages/examples.ts) · [Implicit maps](../../kit/math/continuation/implicit.ts) · [Tests](../../experiments/math/linkages/linkages.test.mjs)

Run `npm run dev` from the repository root and open `/demos/linkage-flex/`. Drag to rotate, scroll to zoom, choose a drive and move the slider. The coral outline extrapolates the initial velocity. The solid assembly solves the constraints at the requested setting. Gold marks fixed points and the platform's adjustable legs. The display compares actual bar lengths in the Float64 model before rendering.

**Main result.** The kernel of the constraint Jacobian answers which motions pass the first derivative test. Deciding which ones extend to curves can require higher derivatives. A mechanism with a known assembly can supply a local map from measurements to poses, a push, a pullback and path Taylor coefficients. That map needs a choice of branch and coordinates.

## What the examples test

The [existing linkage model](../../src/math/linkages/README.md) already allows arbitrary graphs. The [four-rod configuration space](../../demos/linkage-config-space/main.ts) and the sibling math-lib tree of planar rigid bodies use additional structure. Here every joint has Cartesian coordinates and every fixed bar gives one scalar equation. A crossing only counts as a joint if declared in the graph. Pins remove variables. The solver does not know the topology of any particular example.

| Assembly | Free coordinates | Moving bar equations | Rank at seed | Nullity |
| --- | ---: | ---: | ---: | ---: |
| Braced ring of 12 triangles | 44 | 42 | 42 | 2 |
| Spatial platform with six variable legs | 18 | 12 | 12 | 6 |
| Bricard octahedron | 9 | 9 | 8 | 1 |
| Locked octahedron | 9 | 9 | 8 | 1 |
| Slightly perturbed Bricard seed, lengths recalibrated | 9 | 9 | 9 | 0 |
| Eight coupled cells | 72 | 78 | 70 | 2 |

The **coupled assembly** starts with a fixed triangular face. A half turn about a different axis at each stage constructs the opposite face of each flexible octahedron. The moving triangle becomes the next cell's starting triangle. Six extra long bars tie nonadjacent faces together. This gives 27 joints and 81 bars. Three bars between pins need no solve. The other 78 equations have eight local dependencies. The solver receives no recipe for how any cell moves. The tests reproduce poses in overlapping charts and compare pushed velocities and pulled loads across the change of coordinates.

The **planar network** consists of a closed ring of rigid triangles sharing hinges, two fixed hinges and chords connecting distant tips. Changing the number of triangles changes the graph. The tests go up to 128 joints, 250 bars and 252 free coordinates.

The **spatial platform** uses a rigid octahedral frame with six individually measured distances to ground anchors. Following the [Stewart–Gough forward kinematics problem](https://arxiv.org/abs/2505.00634), these distances are inputs. This model finds a nearby assembly from a seed. It does not enumerate all assemblies. A known translation and rotation supply independent pose and velocity checks.

## Authoring from a graph

The [graph adapter](../../experiments/math/linkages/graph.ts) accepts points, pin indices, endpoint pairs and optional lengths. Without lengths it calibrates them from the starting configuration. For explicit lengths supply a compatible seed. There must be free variables and at least one constraint involving them. In the absence of sufficient pins, rigid motions remain in the answer.

```ts
import { compose, evaluate, linearize } from 'kit/math/functions'
import { linkage } from './graph.ts'
import { coupled, platform } from './examples.ts'

const M = linkage(coupled(8))
const info = M.inspect(M.seed)
const obstruction = info.second(info.basis[0]!)
const C = M.chart(M.seed, { probeDependencies: true })
const joints = M.unpack(evaluate(C.lift, [0.1, 0.3]))
const end = compose(M.position(26), C.lift)
const L = linearize(end, [0.1, 0.3])
L.push([1, 0])       // motion of the last joint
L.pull([0, 0, 1])    // height differential in these two local coordinates

const { model, drivers } = platform()
const P = model.chart(model.seed, { drivers })
const tip = compose(model.position(2), P.lift)
const rates = linearize(tip, P.origin).pull([0, 0, 1]) // one per leg
const change = Float64Array.of(0, 0, 1, 0, 0, 0)
const path = P.series(change, 4)
const j = path.observe(model.position(2))
j.partial(2)         // second derivative as leg 3 length varies
```

The controls in the default chart measure the projection of displacement onto a fixed orthonormal basis of the initial kernel. At a new center the basis may rotate, permute or change signs. Keep a chart alive while using its coordinates. A named physical measurement can give a more useful coordinate. Even at a smooth point that measurement can fail. For a circle at (1,0), driving x fails and driving y works.

## Same graph, opposite conclusions

The [type I Bricard construction](https://pi.math.cornell.edu/~connelly/pdf/10.1007_BF03023258.pdf) gives three opposite pairs interchanged by a half turn. Join every pair of vertices except opposites. Pin a triangular face. In the locked realization, one apex lies in the plane of its four neighbours. Its vertical motion has zero first-order effect on all four incident lengths.

For a bar with difference vector d and length ℓ use the residual (d · d − ℓ²)/(2ℓ). Its derivative at a solution measures extension in length units. Along a twice differentiable path, F(q) = 0 gives

$$
Jv=0,\qquad Ja=-D^2F[v,v].
$$

A vector of constraint weights w with Jᵀw = 0 is a self-stress on the free joints. If it pairs nontrivially with the right side, no acceleration a can solve the second equation. This implements the [second-order stress test of Connelly and Whiteley](https://pi.math.cornell.edu/~connelly/pdf/10.1137_S0895480192229236.pdf).

For the sole unit kernel direction, solve the independent rows for acceleration and measure the largest residual over **all** rows. The gap was about 3.3 × 10⁻¹⁶ for the flexible realization and 4.33 for the locked one. The tests also check Jᵀw and the pairing directly. The gap depends on scaling and on the selected rows. It is a numerical diagnostic. It is unrelated to the length error of the finite linear prediction in the picture.

Passing second order gives limited evidence. For example y = 0 and y = x³ pass at the origin and disagree at third order. The series test detects that failure. For the flexible octahedron the study checks every residual coefficient through order six and compares against independently corrected nearby poses.

## How the local map works

1. Use native reverse AD for the rows of J. Apply [pivoted Householder QR](../../kit/math/continuation/rows.ts) to Jᵀ. The unused orthogonal columns span the kernel. The relative rank threshold is 10⁻¹⁰ against the largest initial column norm. This is a rank estimate.
2. Select independent constraint rows I and a measurement map G. Factor the square matrix B formed by stacking Jᵢ and DG. A singular B can mean bad drivers even when the constraint rank is unchanged.
3. At input u correct the seed by damped Newton iteration on Fᵢ(q) = 0 and G(q) = u. Require every original residual and driver error to be at most 10⁻¹¹. Intermediate iterates leave the variety and can have higher rank. Check for that increase at the converged pose.
4. Reuse B at that pose. A push solves B δq = (0,δu). For a load c solve Bᵀ λ = c and return the driver components of λ. Composing with a scalar measurement therefore costs one transpose solve after the linearization. This differentiates the local equations, with no tape of the Newton iterations.
5. For the series at the center, prescribe u(t) = u₀ + t δu. Set the next unknown coefficient to zero, read the residual at that degree and solve with the same B. Check omitted constraints at each degree. The result is a directional series, with no remainder estimate.

By default dependent equations stop chart creation. The explicit probe checks second-order compatibility on basis directions and their pair sums, then checks the original equations at each recovered pose. This does not prove constant rank, unique branch identity or the existence of a full smooth neighbourhood. Output is local, and the tolerances assume the length scales of these examples. The model ignores rod thickness, collisions, inertia and time. Play moves a coordinate sinusoidally.

## Reuse and scaling

Two local runs on Darwin arm64 with Node 26.13.1, each reporting the median of five timed batches after two warmups. The first run overlapped a separate sweep. The second included an additional check of the driver derivatives. The timings show the scale of the work. They exclude chart preparation, drawing and the browser.

| Free coordinates | Fresh solve and linearization | Saved push | Saved pull |
| ---: | ---: | ---: | ---: |
| 28 | 0.38–0.82 ms | 5–11 µs | 2–4 µs |
| 60 | 1.6–2.9 ms | 9–17 µs | 7–11 µs |
| 72, coupled cells | 2.4–4.5 ms | 13–25 µs | 8–15 µs |
| 124 | 7.7–13.8 ms | 36–57 µs | 24–33 µs |
| 252 | 50–93 ms | 134–233 µs | 93–190 µs |

The 12 individual slider sweeps use 2,001 settings each. The maximum fixed-bar length error stayed below 10⁻¹¹ in this run. A small change between neighbouring samples can help detect a jump but cannot rule one out.

**Design decision.** Keep implicit maps independent of the mechanism. Retain the chosen chart, factorization and diagnostics for reuse. For larger graphs test sparse assembly of the two endpoint blocks per bar and sparse factorization. The present dense implementation pays for full rows and a cubic factorization. The [follow-up study](linkage-branches.md) continues a platform through folds, recovers distinct assemblies at identical settings and verifies their height derivative signs.

```sh
node_modules/.bin/tsc -p experiments/math/linkages
node_modules/.bin/tsc -p demos/linkage-flex
node --test experiments/math/linkages/*.test.mjs
node experiments/math/linkages/measure.mjs --sweep
```
