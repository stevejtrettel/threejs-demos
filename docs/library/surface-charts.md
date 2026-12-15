# Local coordinates on implicit surfaces

[Viewer](../../demos/surface-charts/main.ts) · [Neighborhood](../../demos/surface-charts/patch.ts) · [Maps](../../demos/surface-charts/maps.ts) · [Tests](../../test/kit/surface-charts.test.mjs)

Start on Clebsch at radius 0.44. Switch from tangent projection to exponential coordinates and then the two variational solves. Select **Angle distortion**. Click the plane to locate a grid point on the curved patch. The left view chooses the source vertex. The patch and chart views share triangle indices and barycentric coordinates through the [same renderer as the disk study](../../demos/harmonic-map/view.ts).

## Domain and chart are separate

Dijkstra distances on triangle edges define the search region. They overestimate intrinsic polyhedral distances and depend on edge directions. Keep triangles whose three vertices are within range. Grow from the source, gluing along one connected boundary interval at a time, and check the resulting half-edge topology. A patch may reach the clipped rim. The skipped count includes disconnected candidates and triangles that would change topology or pinch the rim. The scalar highlight interpolates vertex membership. The middle panel shows the actual selected faces, with any failed inverse shots removed.

The comparison uses one patch across all four constructions. Translate and scale the plotted coordinates uniformly to fit the plane. Absolute coordinates in the viewer are display coordinates. Ratio and relative area measurements are invariant under this rescaling.

- **Tangent projection.** Project chords from the center onto an orthonormal tangent frame oriented to the mesh. It is locally accurate and can fold on a large patch.
- **Exponential coordinates.** Invert the smooth geodesic endpoint map at mesh vertices. Seed from reached neighbors, then try the projected chord direction. Use the Jacobi field and unit terminal velocity as orthogonal Jacobian columns. Reject clipped and post-focus shots, lengths beyond 1.1 times the radius, and endpoint gaps above 2e−7. Omit faces touching unresolved vertices. Newton can switch branches or find a longer path. See the [cut network warning](surface-paths.md#coverage-audit).
- **Harmonic disk.** Prescribe boundary angle by rim arc length and solve two cotangent Dirichlet problems as in [Harmonic maps](harmonic-map.md). A jagged rim can produce severe crowding.
- **Least-squares conformal map.** Pin two vertices half a boundary cycle apart by index to (−1,0) and (1,0). In each oriented orthonormal triangle frame minimize the area-weighted sum of (uₓ − vᵧ)² + (uᵧ + vₓ)². Eliminate pinned variables and apply the normal operator by accumulating two six-coefficient rows per face. Jacobi-preconditioned CG avoids forming the normal matrix. The normal equations square the condition number. Pin choice, slivers and large charts can affect accuracy.

## Default Clebsch check

| Coordinates | Reversed faces out of 887 | Area-weighted RMS log K |
| --- | ---: | ---: |
| Tangent | 63 | 0.8851 |
| Exponential | 0 | 0.1049 |
| Harmonic | 0 | 0.3893 |
| Least-squares conformal | 0 | 0.0211 |

K is the singular value ratio. The default inverse shots covered all faces, with maximum numerical endpoint gap below 2e−7. Larger patches can break even a free-boundary solve. Radius 0.62 produced a flipped conformal triangle in the same experiment. Strict intersections of nonadjacent rim edges are counted separately on complete maps. The test misses tangencies and coincident edges. No global injectivity guarantee is implied.

The regression suite checks the intrinsic distances on a sphere beyond the tangent horizon, clipping, exact similarity on a flat disk, disk growth around a torus handle and a crossed boundary. A next test for an atlas would keep two overlapping patches, locate their shared triangles and compose the piecewise affine chart maps in both directions.
