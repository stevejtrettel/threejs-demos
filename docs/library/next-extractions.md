# What to pull into the kit next

**Draft for Steve, 25 December 2026.** [Design](design.md) · [Studies](studies.md) · [Last checkpoint](review/after-seven.md)

## The loop

1. Write real demos.
2. Pull what they share into `kit/`, the mathematics and its drawing together.
3. Rebuild those demos on the kit and delete their own copies.
4. Repeat until `World` and `App` are not needed.

There are 56 study demos on the new Three.js or the kit. **32 import the kit. 24 do not.** The loop stopped at step 2 for most of the work since mid December. This page picks it up again.

## How the order was chosen

Demos already borrow files from each other. A file borrowed by many demos has shown it is worth sharing, so those come first. Counts are demo folders importing the file from outside its own folder.

| File | Borrowed by | What it is |
| --- | ---: | --- |
| `ddg/mesh.ts` | 12 | Triangle meshes and curvature |
| `ddg/scene.ts` | 11 | Drawing and picking a triangle mesh |
| `half-edge/topology.ts` | 9 | Mesh connectivity and edits |
| `_shared/studies/lab.ts` | 8 | A page with sliders and a clock |
| `ddg/fields.ts` | 6 | Heat, distance and harmonics on a mesh |
| `_shared/studies/field.ts` | 5 | GPU field setup and drawing |
| `atlas/solve.ts`, `atlas/mesh.ts` | 4 each | Growing and meshing implicit surfaces |

Two things are rebuilt from scratch instead of borrowed: 31 of the 56 set up their own WebGPU renderer, and 37 write their own resize handling.

## The list

One at a time, in order. Do not start the next until the last is done.

**Done means, every time:** the listed demos use the kit version, their old copy is deleted, their existing tests pass without loosening, and one `World` scene that needs the piece has been rebuilt.

### 1. Triangle meshes

- **Mathematics.** Mesh construction, connectivity and edits, curvature, and heat, distance and harmonics.
- **Drawing.** One mesh drawing that takes the author's material, a computed field, lines and picking. `sheet` accepts a material but not a computed mesh, and `fieldSheet` accepts a mesh but not a material, so today a computed mesh cannot be lit properly.
- **Also.** The renderer, camera and resize code those demos repeat. The last checkpoint deferred a shared host until its cost was measured. The counts above are that measurement.
- **Proof.** The 12 demos that borrow `ddg/mesh.ts`.
- **Decided.** Solving, saving and drawing share one `TriangleMesh`. `ClosedSurface` is gone. [`kit/mesh`](../../kit/mesh/README.md) and [`meshDrawing`](../../kit/three/mesh-drawing.md) are built. The demos that borrowed the old code now use them, with [eigenfunctions](../../kit/mesh/README.md#eigenfunctions) added, except where the old code is the subject. See the [first](library-work/reports/mesh-kit.md) and [second](library-work/reports/mesh-demos.md) reports. The shared page code remains. The table above is the count from before.

### 2. Motion in any dimension

- **Mathematics.** One metric layer for any dimension and signature, with geodesics. Fixed-step methods that respect energy (Verlet, implicit midpoint, fourth-order Gauss). Hamiltonian systems.
- **Drawing.** Trails and moving marks, starting from `kit/three/trails.ts`.
- **Sources.** `src/math/{manifolds,geodesics,ode,symplectic,relativity}` and `math-lib/src/math/{numerics,symplectic}`. Bring the ideas and the tests. Replace their finite differences with the kit's exact derivatives.
- **Proof.** `double-pendulum`, `light-cone`, a linkage and a `World` black hole.

### 3. Implicit surfaces

- **Mathematics.** `atlas/solve.ts`, `atlas/mesh.ts`, `rows.ts` and `branch.ts`, reconciled with `kit/math/continuation`, which already covers some of the same ground.
- **Drawing.** Nothing new if item 1 is right. This is its test.
- **Proof.** `atlas`, `clebsch`, `genus-two`, `torus-lattice`, `surface-paths`, `singular-surfaces`.

### 4. Plots

- 18 studies draw on a 2D canvas and 15 write SVG by hand. Nearly all of `World`'s calculus needs this too.
- Use the overnight 2D study if it is good.

### 5. Fields on the GPU

- `_shared/studies/field.ts` and its five demos, then `waves`, `schrodinger` and `heat`.

## The dimension question

**Recommendation: any dimension for metrics, geodesics and motion. Surfaces keep their own special features on top.** This is what `docs/planning/nd-generalization.md` concluded in April for the older library.

Most of the kit is already there. Its formulas, derivatives, solver and flows work in any dimension. Only `metric.ts`, `geodesics.ts` and `problems/` assume two coordinates, because every study so far was on a surface.

A scratch test used one general metric layer, about 15 lines on top of the kit:

| Case | Check | Difference |
| --- | --- | ---: |
| 3-sphere | exact great circle | 8 × 10⁻¹¹ |
| Hyperbolic 3-space | exact semicircle | 3 × 10⁻¹³ |
| Schwarzschild, 4 dimensions | circular light orbit at r = 3M | 2 × 10⁻¹³ |
| Schwarzschild, passing at 1000M | light bending against the series | agrees to 7 digits |
| Torus | the kit's surface metric | 1 × 10⁻¹¹ |

It cost 0.4 µs per evaluation in two dimensions and 1.1 µs in four. It covers one chart at a time and says nothing about switching charts or horizons.

## Not now

Lie groups, hyperbolic geometry, special functions, lattices, projective curves, finite fields and weaving. All are wanted, and all exist in `src/math` or sibling projects. Each waits until items 1 to 3 are done or a demo needs it.

The studio prototype and the five overnight chats are **inputs, not a new direction**. Mechanisms can feed item 2 and 2D figures item 4. Nothing from them enters the kit except through the loop above.
