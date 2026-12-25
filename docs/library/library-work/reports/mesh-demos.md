# The mesh demos on the kit

[Handoff's first report](mesh-kit.md) · [Mesh guide](../../../../kit/mesh/README.md)

Thirteen demos now draw with the kit's `meshDrawing`, and eleven of them compute with `kit/mesh`. `spectrum`, which works on grids, uses the kit's new eigensolver. They have the same mathematics, controls and pictures. The kit gained eigenfunctions:

```ts
const run = eigenfunctions(meshMetric(mesh), { count: 6, boundary: 'zero' })
for (const { eigenvalue, field } of requireComplete(run)) { … }
```

## The demos

Lines count TypeScript only, before and after. "Same" means every reading on the page agrees except solver residuals and times, and the pictures agree except for a few edge pixels.

| Demo | Lines | Uses from the kit now | Compared |
| --- | --- | --- | --- |
| `torus-lattice` | 584 → 532 | Harmonic forms, edge weights, connectivity, drawing | Same |
| `genus-two` | 356 → 338 | The same | Same |
| `differentials` | 917 → 913 | Connectivity, conjugate gradients, drawing | Same |
| `harmonic-map` | 494 → 423 | Harmonic extension with chosen weights, drawing | Same, triangle lines slightly softer |
| `surface-charts` | 521 → 520 | Connectivity, conjugate gradients, drawing | Same |
| `chart-atlas` | 652 → 651 | Connectivity, drawing | Same |
| `surface-paths` | 1756 → 1757 | Connectivity, drawing | Same |
| `geometric-flows` | 534 → 529 | Mean curvature step, heat steps, drawing | Same |
| `adaptive-mesh` | 420 → 392 | Many edits, with contraction and moves | Same, and meshes identical bit for bit |
| `clebsch` and the gyroid | 875 → 863 | Many edits, connectivity, drawing | Same, and meshes identical bit for bit |
| `spectrum` | 453 → 314 | The block eigensolver | Same |
| `ddg` | 1102 → 848 | Eigenfunctions, mean curvature step, drawing | Same, except the picture of a repeated mode |
| `half-edge` | 1112 → 1111 | Drawing only | Identical |
| `intrinsic-mesh` | 436 → 459 | Drawing, conjugate gradients | Identical |

`curve-shortening` was on the list, but it is about plane curves and imports no mesh code. I left it alone.

**The one visible change.** In `ddg`, modes 4 to 8 of the sphere share one eigenvalue, so no single function is the right one. The kit's solver returns a slightly different combination. The eigenvalue, 5.997863, and the reconstruction from the modes are unchanged.

**How I compared.** A headless Chrome with WebGPU opened every demo as it is on `library-next` and on this branch, used its controls and clicked its surfaces, 98 views each at 1280 × 800. I compared the text and the pixels of each pair, and found no page errors. I did not test phones or other browsers.

## What the kit gained

| Addition | For |
| --- | --- |
| `eigenfunctions`, on closed surfaces or with a free or fixed boundary | `ddg`, and asked for |
| `kernels.lowest`, the block iteration | `spectrum` on grids, `eigenfunctions` on meshes |
| `contract`, `contractible` and `move` in `meshEdits` | `adaptive-mesh`, `clebsch` |
| `harmonicForm`, `edgeWeights` | `torus-lattice`, `genus-two`, and `differentials` through it |
| `weights` in `harmonicExtension` | `harmonic-map`, `chart-atlas` |
| `meanCurvatureStep` | `ddg`, `geometric-flows` |
| Values per triangle in `meshDrawing` | `chart-atlas` uses it. Three others need both kinds at once, so they use corners |
| `kernels.jacobi`, moved out of `kit/mesh` | Three demos with their own equations |

**Why the eigensolver was built as it was.** It takes only two operators and a starting block, so that it knows nothing of grids. That is why it could move without change. It solves with a block, because neighbors in a cluster stall a one-at-a-time method.

| Check of the eigenfunctions | Result |
| --- | --- |
| Flat torus, folded like paper so that the metric is exact | 20 eigenvalues agree with the closed form to 10⁻¹⁰ |
| Sphere | l(l + 1), each 2l + 1 times, at second order, and the spaces hold the spherical harmonics to 10⁻⁴ |
| Disk held at its rim, against `besselZero` | Second order, within 0.6% at 24 rings |
| Free disk, against published zeros | Within 1% |
| Several pieces, and sizes from 10⁻⁶ to 10⁶ | Agree to 10⁻⁹ |
| A torus and an uneven disk, orthonormality and the weak equation | 10⁻¹⁰ and 10⁻⁵ |

A failed run says so. For a repeated eigenvalue the guide says what you get, and `report.next` shows when `count` stops inside one. Contraction agrees with the half-edge study number by number on four surfaces. Twelve deliberate breaks of the new kit code are all caught. Three got through at first, and I added tests for them.

A fresh reader solved three problems from the guide alone: the frequencies of an annulus (the lowest 0.13% from the exact value), the harmonic form around the tube of a torus (energy within 0.03%), and halving a mesh by contraction with a list of their own kept in step. They found that `contractible` sat somewhere other than `flippable`. It has moved, and the guide now covers the rest of their questions.

## Deleted

- `demos/ddg/scene.ts`, the shared viewer. [`mesh-view.ts`](../../../../demos/_shared/studies/mesh-view.ts) replaces it, built on `meshDrawing`.
- `demos/spectrum/block.ts`, now `kit/math/discrete/block.ts`.
- `harmonicProjection` in `torus-lattice`, and the edge matching it needed because two mesh builders numbered edges differently.

## What stayed, and why

- **`half-edge` keeps its `Topology`.** The data structure is its subject, and the page shows its storage. It is also the independent check of the kit's connectivity and edits, which would check themselves if it moved. `changes.ts` stays with it.
- **`intrinsic-mesh` keeps its model**, since lengths without positions are its subject.
- **`ddg` keeps its assembly, heat and distance.** It compares two masses, two kinds of vertex area and several heat times. The kit has settled each of those. The kit's tests use this assembly as their second opinion.
- **`ddg/mesh.ts` stays** for `sphere`, `torus` and two small helpers, which 12 other demos import.
- **`differentials`, `surface-charts`** keep their own equations: hyperbolic lengths, conformal maps, geodesic shooting.

## Tests

All 887 kit tests pass, and so does `npm run check:kit`. No number or tolerance changed. Calls changed, and three checks changed meaning:

- `adaptive-mesh` compared lengths updated edit by edit with lengths measured afresh. Now they are always measured afresh. In its place the test pairs up the triangles of every frame again.
- `mesh.test` no longer compares the kit's harmonic chart with the `harmonic-map` demo, which now calls the kit. The published errors remain.
- In `ddg.test`, modes and flow now test the kit through the demo.

## What is weak

- **Eigenfunctions of a fine mesh are slow.** Fifteen take 0.3 s with 642 vertices and about 9 s with 10,242.
- **A small residual cannot show that no eigenvalue was missed.** This is true of the method. The guide says so.
- **Connectivity through checked methods costs time in hot loops.** The hyperbolic solve in `differentials` went from about 6 to 8 s in its test, measured on a busy machine.
- **Contraction checks connectivity, not shape**, like a flip. Both demos that use it test triangle quality first.
- **`meanCurvatureStep` never improves triangles**, so long flows end in an error.
- **Two viewers remain**, in `mesh-view.ts` and `harmonic-map/view.ts`. The page chat's stage may replace both.

## Suggestion

Put `sphere` and `torus` in the kit as `TriangleMesh` makers. Every mesh test and 8 demos want one, and the first reader of the first guide missed it too.
