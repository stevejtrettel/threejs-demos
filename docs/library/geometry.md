# Drawing mathematical objects

[Design index](README.md) · [Mathematical language](language.md) · [CPU and GPU](computation.md) · [Source checks](checks.md)

**Proposal.** Keep `sheet(X)` and `tube(c)` short. Give the author access to each intermediate result when the mathematical question concerns the construction itself.

## A cut with a perfectly fitting border

Suppose the subject is a saddle cut by a ball, with a family of geodesics issuing from its center.

```ts
const X = surface([-2, 2], [-2, 2], (u, v) => [u, v, u*v])
const region = ball(1)
const grid = triangulate(X, { samples: [129, 129] })
const piece = cut(grid, region, { name: 'rim' })

view.add(sheet(piece.mesh, { finish: 'porcelain' }))
view.add(tubes(piece.boundary, { radius: 0.012, color: 'edge' }))
```

The geodesics belong to the smooth surface. Use the smooth boundary function as their stop condition. The border must fit the triangles exactly, so use the boundary produced by the cut. Expect the two endpoints to converge as the mesh is refined. Retain both if someone wants to measure the discrepancy.

This example is adapted from `PathTracerWGPU/docs/surface-tools.md`. Its `src/scene/geometry.ts` already brings together much of the vocabulary we need. Start with its geometry and differential tests before writing replacement algorithms.

## Four representations with different jobs

| Representation | Preserves | Examples of operations |
| --- | --- | --- |
| Smooth object | Equation, domain, derivatives, validity and orientation | Evaluate a normal, integrate a geodesic, find an asymptotic direction |
| Samples | Parameters, positions, optional fields and validity | Inspect a sample, resample, plot or compare resolutions |
| Discrete geometry | Vertices, incidence, boundary names, source coordinates and attributes | Cut, section, thicken, measure, identify a component |
| Drawing | GPU resources, materials, interaction and selected representation | Recolor, highlight an edge, render, dispose |

Use `surface` for the map, `triangulate` for producing a mesh and `sheet` for a drawing. Avoid giving `sheet` a second meaning as also happens across the archives. The shortcut `sheet(X)` makes and owns its sampling plan and buffers. The explicit `sheet(mesh)` borrows the input mesh. A specialized drawing may produce GPU attributes directly from a regular grid. No need to allocate full adjacency or per-corner records for every animated sheet.

## Counts, orientation and seams

Each axis has an interval, a **sample count** and an endpoint policy. Let $n$ refer to distinct parameter samples. Use $u$ fastest, with vertex index $i+n_u j$.

| Axis | Where to sample | Cells | Minimum |
| --- | --- | ---: | ---: |
| Open strip with both ends present | $a+i(b-a)/(n-1)$ | $n-1$ | 2 |
| Periodic with the final edge joined | $a+i(b-a)/n$ | $n$ | 3 |

Open refers to connectivity. The underlying mathematical interval can still be closed. Use an explicit seam identification for a shifted or reversed join. Until such a join is supported, emit an open cut and say so. Never infer periodicity from nearby endpoints. In [CurveTube](../../src/math/curves/CurveTube.ts) the heuristic compares values at 0 and 1, which need not even be the ends of the supplied interval.

- A cut catenoid and its helicoid share connectivity throughout the motion, including when the two edges coincide.
- A cylinder with eight angular cells and three height cells has 36 vertices when cut and 32 when joined. Both have 48 triangles. Join the angular direction and there are two boundary loops. Keep different angle values on the two sides of the texture seam.
- A sphere can have a regular surface normal at a chart pole where $X_u \times X_v=0$. Use an analytic normal or another chart. Collapse an identified pole explicitly with a fan if appropriate. An arbitrary degenerate row is a different case.

The old projects use both steps and sample counts. Convert at import. The cylinder above uses `nu: 8, nv: 3` in `PathTracerWGPU`. Our proposal uses `samples: [9, 4]` for the cut and `samples: [8, 4]` with periodic $u$ for the joined mesh. [Measured counts](checks.md#connectivity-and-cuts) make a simple adapter test.

### Keep identity at the right level

Share one geometric vertex across adjacent triangles. Store per-corner normals, UVs and chart coordinates where they differ. Split render vertices only when the attributes require it. Keep the mapping from render triangle and corner back to the underlying mesh. A creased edge must be identifiable even when shading splits it in two.

The [live mesh](../../src/math/surfaces/LiveSurfaceMesh.ts) demonstrates fast buffer reuse and validity masks. `low-vertex-flat-tori/src/core/topology` demonstrates another case. An entire family can have fixed triangle incidence while vertex positions change. Preserve topology, a choice of marking, metric data and a spatial realization separately. Coloring edges by a constraint residual should touch neither the marking nor the positions.

For an orientable chart use triangle order consistent with $X_u\times X_v$. Keep a local orientation for a nonorientable example. A globally continuous choice of unit normal on a Möbius strip is impossible. A two-sided material can draw the strip without inventing one.

## Fields are useful before coloring

One scalar measurement can drive a legend, a plot, a contour, a cut and a material. Define where it lives and what its argument means.

```ts
const K = gaussianCurvature(inducedMetric(X))
const values = sampleField(grid, K)
const lines = sections(grid, values, [-0.75, -0.5, -0.25])

view.add(sheet(grid, {
  color: { field: values, range: [-1, 0], palette: 'Lagoon' }
}))
view.add(tubes(lines.flat(), { radius: 0.008 }))
```

For $X(u,v)=(u,v,uv)$, $K=-(1+u^2+v^2)^{-2}$. These levels are circles in the chart and generally nonplanar on the surface. Draw the same values in the rectangle and the lifted view. This carries forward the shared coloring in `World/worlds/vcalc/parametricSurfaceAnimation`. Keep the scale fixed through an animation unless a moving scale is the subject.

- Record whether a field is attached to chart samples, vertices, edges, faces or corners. Carry the source identity and revision. Reject a different mesh with the same vertex count.
- A contour of a sampled field uses a specified interpolant. Preserve level, orientation, component order and closure. Shared edge crossings must agree. Define a tie rule for a vertex on a level and handle an entire plateau explicitly.
- Point samples can miss a component wholly inside a triangle. A ball intersection and a piecewise linear approximation of its defining function can give different topology. Expose the approximation. Refine or use a specialized cutter when the missed feature matters.
- Keep the scalar even if the material clips its display range. Let a readout distinguish the interpolated value from an evaluation of the original function.

## Curves, missing points and picking

An ordered path carries a parameter or sample ID per point, run boundaries, closure and optional surface data. A closed run omits a repeated endpoint. A break ends a run. Keep invalid samples out of GPU positions, and keep their reasons for inspection.

A projection pole can lie **between two valid samples**. For a chart $v\mapsto Rv/(d\cdot v)$, test the denominator along an edge in a continuous choice of representative. Resolve a sign change by subdivision and clipping, or split the run. In projective space a sign flip of the representative alone has no geometric meaning. Retain a consistent local lift. Equal endpoint signs alone cannot establish safety for a nonlinear path. Use this test when moving the [Hopf window](../../src/math/hopf/HopfChart.ts) or projecting an orbit from `limit-sets`.

A mathematical Frenet frame may be undefined at an inflection. A tube still needs a stable sweep frame. Use parallel transport with a closure correction when appropriate, or a supplied surface frame. Preserve pinned samples at cut endpoints, events and joins. A varying radius changes the side normal. Check tapered tubes against `PathTracerWGPU/src/scene/kernels/geometry/tube.ts`.

A surface pick returns the source patch, triangle, barycentric weights and interpolated chart coordinates. Interpolate through a consistent set of corner coordinates before wrapping. Save the chart location and branch for a moving probe. Keep the ray hit on the triangles distinct from the point re-evaluated on the map. If a cut removes that point, mark it unavailable. An automatic jump to the nearest visible sheet can change the mathematical question.

## Mesh study · Draw on a level set

Revisit the sibling `PathTracerWGPU@8441901` before the implicit surface and mesh studies. Use its scenes and numerical checks as references for independent implementations. Start with `clebschGeodesics` in `slop/scenes/boundSurfaces.ts` and “Tracing directly on equations” in `docs/surface-tools.md`.

- **Extract a surface.** Read `src/scene/kernels/geometry/implicit.ts` and `tests/scene/implicit.test.ts`. Compare a consistent tetrahedral subdivision with edge root refinement against other meshers. Measure field residual, triangle quality, orientation and open edges separately. Include a level passing exactly through grid vertices.
- **Follow a section.** Compare the piecewise linear contours in `geometry/section.ts` with curves projected onto both smooth equations. Inspect `geometry/surfaceNet.ts` for fitting polygon edges across periodic seams. Track component identity and flag loss of rank at tangencies.
- **Draw on the smooth equation.** Study `src/scene/kernels/differential/` and `tests/scene/differential.test.ts`. Trace geodesics and principal lines independently of triangulation. Check a sphere and a torus before the cubic. Treat an undefined principal direction at an umbilic explicitly.

Try one pinned geodesic on the Clebsch cubic with a shared clipping sphere. Vary mesh resolution while keeping the smooth trace fixed, then vary integration tolerance while keeping the mesh fixed. A visible gap between the curve and a coarse mesh is a useful diagnostic. A later comparison can deliberately use the polyhedral metric for the geodesic.

## Order of construction

1. Open regular grid, analytic or sampled normals, explicit periodic axis, curve runs and a tube. Validate boundary loops and winding. Preserve attribute identity on ordinary edits.
2. A chart marker, a vector and a shared scalar field. Apply them to the saddle and its domain. Test a self-intersection and a cut.
3. An indexed mesh with corner attributes, named cuts and measurable sections. Port the cut and rim example above. Use the existing geometry checks as references.
4. Revisit implicit surfaces, woven nets, solidification and export with an illustration that needs each. The archive already contains substantial implementations.
