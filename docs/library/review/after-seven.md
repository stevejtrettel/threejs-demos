# Architecture checkpoint after increment 7

**[Current project checkpoint](current.md)** · Increment 8 results, rendering direction and open decisions.

[Design](../design.md#build) · [Working APIs](../../../kit/README.md) · [Presentation checks](../presentation.md#verification) · [Original objections](findings.md)

**Recommendation.** Keep the current architecture. Make the next increment a small study of contours on computed fields, starting with the saved heat solution. The original comparison below exposed a dependence on vertex numbering. [Increment 8](#increment-8-contour-fix) addresses that issue. The original seven increments all have working examples. The wider [release checks](../presentation.md#before-a-wider-release) remain open.

## The test that changed the priority

A mathematician who has just solved for temperature on a sphere might ask where the temperature changes sign. The [sphere study](../../../demos/sphere-heat/model.ts) starts from the x coordinate. On the smooth sphere the answer is the great circle x = 0 at every finite time. On the saved polyhedron the question concerns the piecewise linear interpolation of the computed coefficients. Its length need not be 2π.

```js
import { readFile } from 'node:fs/promises'
import { readMeshFields } from 'kit/mesh-fields'
import { sections } from 'kit/geometry'

const bytes = await readFile('demos/sphere-heat-replay/sphere.ktmf')
const u = readMeshFields(bytes).field('temperature')
const [zero] = sections(u, [0])
```

Run `node experiments/math/heat-sections/run.mjs` from the repository root. The [diagnostic](../../../experiments/math/heat-sections/run.mjs) uses only public imports. It also tries `cut(u.mesh, u, level)` and repeats both operations after sorting vertices by increasing absolute temperature. Positions, coefficients and incidence undergo the same permutation. Every face retains its orientation and corner order. The program reports outcomes, including expected numerical errors, so inspect its output.

Results before the increment 8 fix follow.

| Level | Numbering | Section | Cut triangles | Computed zero cross products, Float64 / Float32 positions |
| --- | --- | --- | ---: | ---: |
| 0.01 | Saved and permuted | One closed loop, 46 segments, length 6.2302497746456345 | 222 | 0 / 0 |
| 0 | Saved | RangeError at an edge | Same error | — |
| 0 | Permuted | One closed loop, 48 segments, length 6.2436374152464715 | 204 | 7 / 16 |

The last column uses ordinary JavaScript arithmetic after rounding the positions to the stated precision. It measures one form of numerical collapse. It does not certify exact degeneracy or predict rasterization on every GPU.

**Cause.** The [crossing calculation](../../../kit/geometry/crossing.ts) orders the endpoints by vertex ID so adjacent faces share exactly one result. On edge 45–54 the values are approximately −0.11923566626543226 and 6.111065171740204 × 10⁻¹⁸. The usual fraction rounds to 1 in that order. The complementary fraction computed directly from the other end is about 5.1252 × 10⁻¹⁷. The original strict interior test therefore depended on the numbering. Even with good weights, an interpolated spatial point can coincide numerically with a vertex. An accurate scalar crossing, a usable triangle and a drawable triangle are three different claims.

**Why this escaped.** The [geometry tests](../../../test/kit/geometry.test.mjs) cover exact vertex ties, plateaus, holes and periodic seams. The [field tests](../../../test/kit/mesh-fields.test.mjs) cover lossless replay and interpolation. Those checks pass independently. Saving a real computed field supplies near-zero coefficients that an analytic fixture with exact zeros misses. This also differs from the [coarse saddle](../presentation.md#draw-a-geodesic-on-a-colored-saddle), where refinement changes the actual discretization.

## Increment 8 contour fix

The [crossing code](../../../kit/geometry/crossing.ts) uses vertex IDs to identify a shared edge. It computes the fraction from the endpoint closer in scalar value to the level, breaking ties by scalar value. The smaller weight survives even when its complement rounds to one. Exact ties keep the original vertex. The method introduces no snapping tolerance. A strict crossing whose smaller weight underflows raises a range error.

The [regressions](../../../test/kit/heat-sections.test.mjs) compare saved, reversed and temperature-sorted vertex orders, preserving oriented face order. All three give one closed 48-segment zero contour of length 6.2436374152464715 with maximum absolute temperature residual below 10⁻¹⁵. Level 0.01 still produces a 46-segment loop and a 222-triangle cut.

The zero-level **cut** consistently raises a RangeError identifying a source face. New triangles must have a positive computed normal dot product with their parent after scaling the edges. This is a Float64 diagnostic. It cannot guarantee accuracy for poorly conditioned triangles or subsequent Float32 conversion. The **section** remains accessible because it only needs edge crossings. Where two positions round to the same coordinates, the source weights can still distinguish the points.

Run `node --test test/kit/heat-sections.test.mjs` and `node experiments/math/heat-sections/run.mjs` to compare the current results with the original table. The transfer study below uses level 0.01 and retains level zero as the precision control.

## Checking a second field after a cut

Run `npm run replay` and select **Temperature ≤ 0.01**. The [study](../../../demos/sphere-heat-replay/cut.ts) cuts once and restricts both temperature and spatial discrepancy to the resulting triangles. In particular the discrepancy at a new vertex comes from interpolating the existing discrepancy field. Recomputing a reference on the cut domain would answer a different question.

```ts
import { cut, type MeshPoint } from 'kit/geometry'

// u and d belong to the same mesh. Pick p on the new mesh.
const piece = cut(u.mesh, u, 0.01)
const restricted = piece.restrict(d)
const read = (p: MeshPoint) => [
  restricted.evaluate(p), d.evaluate(piece.source(p)),
]
```

Each new triangle lies in a single parent face. The two evaluations agree in exact arithmetic because the field is affine on that face. The replay shows the maximum absolute disagreement across both fields for the selected point. This measures consistency of interpolation at the picked weights. It says nothing about the underlying heat discretization error or how accurately a screen pixel locates a point.

The [transfer tests](../../../test/kit/heat-transfer.test.mjs) compare a fresh solve with the saved example at all three corners and weights (0.2, 0.3, 0.5) on each of 222 faces. The largest absolute difference between restricted and original readings on the saved data was 6.94 × 10⁻¹⁸ across 888 evaluations per field. The rim agrees with the oriented mesh boundary. A separate Float32 ray pick near the rim checks the source face and both readings. Two assemblies of the same sphere are deliberately rejected when their fields are mixed.

The live fields now cut directly, with no conversion. The browser loads the saved fields directly and ships without the solver. Reproduce the checks with `node --test test/kit/heat-transfer.test.mjs`.

## What the seven increments established

| Increment | Evidence | Architectural judgment |
| --- | --- | --- |
| 1. Trust computed results | [Selection](../../../test/kit/selection.test.mjs) and [linear solves](../../../test/kit/laplacian.test.mjs) distinguish wrong branches, aliases and underflow from legitimate completion. | Keep detailed runs and independent reference checks. A stopping test answers a specific numerical question. |
| 2. Geometry | [Bending](../../../demos/associate-geodesic/model.ts) preserves a geodesic under an isometric edit. A stretch can invalidate it. | Keep the model responsible for reuse. A renderer cannot infer metric equivalence from changed coordinates. |
| 3. Return maps | [Kepler](../shooting.md) distinguishes fixed-time and moving-endpoint variations. The [replay](../../../demos/kepler-replay/main.ts) distinguishes repeated positions by time. | Preserve the selected event and parameter. A polyline cannot reconstruct a crossing derivative or certify event ordering. |
| 4. Field and sensor | [The model](../../../demos/field-sensor/model.ts) shares a preparation across loads and reads a bilinear field cheaply. An explicit sensitivity comparison costs two solves. | Keep actions and pairings explicit. Reusing the forward solve for the transpose depends on symmetry in this pairing. |
| 5. Finite stable norm | [The marked fan](../../../demos/stable-area/model.ts) can complete with an unresolved cap and no outer estimate. | Keep domain-specific evidence on the result. A generic success flag would hide the missing quantity. |
| 6. Mesh heat | Closed surfaces, since replaced by [`kit/mesh`](../../../kit/mesh/README.md), distinguish vertex fields, loads and mesh identity. A [diagonal flip](../../../demos/sphere-heat/edit.ts) forces a transfer decision. | Keep revision checks and explicit transfer laws. Equal coefficient counts do not imply equal fields. |
| 7. Presentation | [Replay builds](../../../test/kit/build.test.mjs) exclude the original solvers. [Browser checks](../presentation.md#verification) exercise worker agreement, batched edits and GPU capture separately. | Retain small drawing adapters and independent hosts. The new failure above occurs before rendering, exactly where a Node program can isolate it. |

## Decisions worth keeping or changing

**Keep explicit computation and author-managed sharing.** The useful common operation is often a name in a short program. One answer can supply a plot, a probe and a table. The [problem helpers](../../../kit/math/problems/index.ts) dispatch to the chosen method. They leave numerical meaning with that method. Expanding this into a universal operator would make branch selection, partial results and solve costs harder to see. Revisit shared sensitivity machinery when two real studies duplicate the same composition and verification work.

**Keep distinct mathematical and drawing types. Improve the crossing between them.** *Changed on 25 December 2026. Steve chose one mesh for solving, saving and drawing, so `VertexField` is gone and the conversion below is no longer needed. What this section wanted to protect still holds: a saved field opens without the solver, and a field can live on an open cut. The [import check](../../../scripts/check-kit-imports.mjs) enforces the first. The rest of this section is the earlier record.* A live `VertexField` knows its closed surface and supports mass and stiffness calculations. A `MeshField` can live on an open cut and needs only triangles and values. Both are valuable. Today the author can bridge them without a file.

```ts
import { triangleMesh, sections } from 'kit/geometry'

// S is a ClosedSurface. Both fields came from this assembly.
if (temperature.surface !== S || difference.surface !== S) throw Error('Different surfaces')
const mesh = triangleMesh(S.mesh())
const u = mesh.field(temperature.coefficients())
const d = mesh.field(difference.coefficients())
const contours = sections(u, [0.01])
```

The author must share the converted mesh and check the original identities before stripping them away. The accessors and factories both copy arrays. Test a single conversion of several fields against the existing file round trip and measure peak storage before adding a public adapter. A conversion per field would lose the identity needed for linked picks. Encoding and immediately decoding every live result would add avoidable work.

**Keep the saved formats narrow.** A path parameter can mean time in a trajectory or a vertex ordinal along a contour. In [chart conversion](../../../kit/geometry/lines.ts), inserting a seam break changes the ordinals. Use source segments and face weights to link those views. Matching sample indices across the seam can select the wrong point. Require an actual round trip of a linked selection before adding persistent IDs or promising portable provenance.

**Enforce the dependency boundaries we rely on.** Increment 8 extended the [source checker](../../../scripts/check-kit-imports.mjs) to all five portable modules. The [rules](../../../kit/guides.md#portable-imports) keep the readers independent and restrict the math dependencies reachable through geometry. The [negative tests](../../../test/kit/imports.test.mjs) exercise direct and indirect solver imports, renderer dependencies, type-only imports, dynamic loads and redirected paths. The [replay builds](../../../test/kit/build.test.mjs) separately inspect what a browser receives after bundling. This distinction matters because the bundler can remove unused code that still couples two source modules.

**Defer a shared host.** The torus advances ordered GPU work, the sensor batches replaceable inputs, and the sphere replay owns asynchronous file loads. Their common needs so far fit [two small helpers](../../../kit/interactive/index.ts). The cost is repeated resize and teardown code. Measure that cost through the [release exercise](studies.md#shared-release-exercise) before introducing another lifecycle API. A general export format, automatic dependency tracking and a renderer rewrite have no demonstrated role in the failing example.

## Increment 8 progress

The original plan follows. The [contour fix](#increment-8-contour-fix), [field transfer](#checking-a-second-field-after-a-cut) and [portable import checks](../../../kit/guides.md#portable-imports) are implemented. The live conversion remains in the study. The [sphere lifetime test](../presentation.md#replay-lifetime-and-png-export) passed 20 WebGPU cycles including disposal during PNG export. The [wider release checks](../presentation.md#before-a-wider-release) still require separate investigation.

1. **Make renumbering a regression test.** Run both levels through the original, reversed and permuted sphere. Include a single nearly tied edge, an exact tie and scaled equivalents. Compare geometric endpoints, loop topology, winding, lengths and field residuals up to roundoff, allowing cyclic shifts and changes in component order.
2. **Separate classification from construction.** Keep exact ties distinct from strict crossings. Compute the smaller weight directly with overflow protection and reuse one pair across incident faces. Preserve scalar support even if the rendered position loses precision. Detect unrepresentable coordinates or collapsed faces explicitly. A global epsilon would change the mathematical question when the field is rescaled. Any snapping should be an explicit approximation with a reported effect.
3. **Exercise the whole calculation.** Compare live and saved heat fields, cut by temperature, restrict the second field and inspect the same source location from two views. Compare the rim with the boundary on this closed input. Test Float32 drawing separately. Include a negative control where fields come from different assemblies. Add a conversion helper only if the example makes the repeated checks or copies burdensome.
4. **Close the evidence gap.** Run the portable import checks, Node tests, both replay builds and browser pages. Keep device profiling, repeated teardown, interrupted sequence export and independent author trials visible as separate release work.

**Exit criterion.** Renumbering alone cannot change a valid answer into a failure. For this sphere the section should be one closed loop with independently checked residuals. A cut must yield usable oriented triangles or explicitly diagnose lost geometry consistently across permutations. A successful drawing alone cannot settle either question.
