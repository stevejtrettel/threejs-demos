# Where an equation runs

[Design index](README.md) · [Numerical methods](numerics.md) · [Geometry](geometry.md) · [Rendering studies](rendering.md)

**Recommendation for the first build.** Start with one ordinary TypeScript definition for a mathematical object. Share its results with TSL wherever that is sufficient. Add a second evaluator only for a measured benefit. Keep the decision local to the object.

## A surface that can move three ways

For the associate family the expensive part separates from the moving parameter.

$$
X_\theta = aC+bD,\qquad a=\cos\theta,\quad b=\sin\theta.
$$

Evaluate $C,D$ once at the grid coordinates. The analytic normal depends on $u,v$ alone. This gives three credible implementations.

| Implementation | Per angle change | Picking and output |
| --- | --- | --- |
| Evaluate the full map in TypeScript | Evaluate at every vertex and upload positions | Ordinary mesh raycast and a reference for comparison |
| Blend the endpoint arrays on CPU | Two scales and an addition per component, then upload positions | The CPU mesh is current. This is the [existing implementation](../../demos/associate-family/model.ts) |
| Blend endpoint attributes in a TSL vertex node | Change two scalar uniforms. Vertex invocations compute the blend | CPU geometry needs an explicit pick strategy and a way to materialize the chosen frame |

A 241 × 121 grid has 29,161 vertices. One XYZ float32 attribute occupies 349,932 bytes. Updating that attribute at 60 Hz moves about 21 MB/s of position payload. Endpoint attributes cost about 700 kB once, before normals, topology and any other passes. These are byte counts. Time the complete frame before deciding whether that saving matters.

```ts
// Proposed TSL part of the third implementation
const C = attribute('catenoid', 'vec3')
const D = attribute('helicoid', 'vec3')
const a = uniform(1)
const b = uniform(0)
material.positionNode = C.mul(a).add(D.mul(b))
```

This is a display optimization of a known identity. It introduces no second copy of the formulas for $C$ or $D$. Apply the same angle to the sheet, trim, tube and probe in one committed update. The [current visibility estimate](../../demos/associate-family/occlusion.ts) still needs positions on a smaller grid. Count that work too.

**Recommendation for this example.** Start the rewrite with the CPU blend. Move the ink and material to TSL immediately. Compare the vertex blend when there is a specific reason, such as many copies of the family. The current implementation gives a useful correctness reference for free.

## Four useful routes

| The author has… | First choice | When to change |
| --- | --- | --- |
| A formula, trajectory or irregular algorithm | Evaluate in TypeScript, optionally in a worker. Pass packed samples to a drawing | Independent samples dominate time and upload costs |
| A color law or a coordinate grid | TSL on the material, using chart attributes and physical material inputs | A numerical measurement or export needs the underlying scalar field |
| A cheap deformation of a static mesh | A small TSL position rule with CPU evaluation available | Connectivity, validity or CPU picking changes with the deformation |
| A large field of independent computations | A separate TSL compute experiment with test points and explicit storage | Readback dominates, precision is inadequate, or branching and adaptivity make CPU execution preferable |

A dynamic upload is a reasonable implementation. A vertex expression runs again in every relevant draw pass. A compute pass earns its cost if several consumers reuse its outputs. Keep web workers, GPU storage, queue submission and device recovery out of the numerical package.

## Why we should resist a universal equation compiler

`World/code/compute/parametric/` contains CPU callbacks and GLSL snippets for related objects. Its curvature study computes positions, tangents, fundamental forms and curvature in successive passes. Its derivative selector currently takes a forward difference and leaves the texture edge unresolved. A compiler that faithfully reproduces this code would preserve the edge problem.

Three approaches deserve different levels of investment.

1. **Share sampled values or a mathematical factorization.** Use it for the associate family, a solved orbit, fixed connectivity, or a scalar field feeding a contour, color and legend.
2. **Write paired evaluators for a named operation.** In `geometric-lens/src/coordinates` the coordinate parameters are data and the paired shader lives with the appropriate geometry. Follow `ariadne/docs/design/06-cpu-gpu-twin.md` for comparisons. Our shader implementation belongs in the corresponding drawing or compute module. The portable definition remains importable on its own.
3. **Build a restricted expression language only for a demonstrated need.** A classroom equation editor could justify named inputs, a parsed expression, differentiation and two evaluators. Try it on the original surface editor before imposing expression nodes on a mathematician writing arbitrary TypeScript. Avoid translating JavaScript function source as a general solution.

## Precision can change the mathematics

At $u=v=\theta=0$, the first coordinate of the catenoid along $v$ is $x(v)=\cosh v$ and $x''(0)=1$. Evaluate the centered second difference using the same three samples, changing only their storage.

| Step $h$ | Double samples | Samples rounded to float32 |
| ---: | ---: | ---: |
| 0.01 | 1.00000833 | 0.99897385 |
| 0.001 | 1.00000008 | 0.95367432 |
| 0.0001 | 0.99999999 | 0 |

At the smallest step all three rounded coordinates are exactly 1. The picture can still look perfect. A curvature calculation based on those coordinates has lost an entire second derivative. The [experiment](checks.md#precision) rounds samples on the CPU and keeps the subtraction in double precision. It isolates storage error and makes no claim about a device’s transcendental functions.

Keep derivatives in the numerical model when they drive a measurement. For a GPU field, test spatial step and storage precision together. Prefer analytic partials where they exist. In a translated scene with small offsets and a large center, consider subtracting a local origin before conversion and restoring it in world coordinates for measurement.

## A contract for alternate evaluators

Keep the following information next to each accelerated drawing.

| Requirement | Acceptance check |
| --- | --- |
| Reference | A TypeScript evaluation at a named parameter snapshot, including off-grid points |
| Coordinates | Input chart, units, local origin, data layout, orientation and sign conventions |
| Agreement | Exact integer IDs and masks where defined, scale-aware bounds for positions and fields, angular error for normals. Flag an explicit uncertainty region around discontinuities |
| Time | One input revision for all passes, including depth, shadow, reflection and visible shading. Drop late worker results after a newer edit |
| Interaction | A current pick surface or a dedicated ID and chart-coordinate pass. Keep a conservative bound over the deformation |
| Still | Materialize positions, normals, cuts and required color fields for a frozen snapshot. Record approximations and unsupported effects |

For example, a CPU raycast against a resting catenoid can select the wrong sheet of a moving helicoid. Options include a CPU pick mesh updated on demand, a GPU coordinate pass, or an analytic intersection. Re-evaluating a chart point after picking improves its position but cannot fix an incorrect sheet selection. Compare near the cut, self-intersections and silhouettes.

Use [Linked circles](../../demos/radiance-study/fibers.ts) as a second test. Its strand pigment and alloy mask already belong to TSL. Change the fiber angle without rebuilding the invariant index pattern, then try moving only the position work to the GPU. Verify tube normals, the floor shadow, the reflected view and a selected fiber ID.

## Evidence needed before promoting an optimization

At the same camera and resolution, compare warm and cold startup, CPU sampling, uploads, GPU frame time when available, peak memory, picking latency and error at reference samples. Include material-only edits, continuous deformation and a frozen still. Test the actual backend and record it. A display capped at 60 Hz cannot resolve the difference between two methods comfortably under the budget.

The [renderer policy](architecture.md#renderer-policy) is settled. These comparisons decide where a specific computation belongs within it.
