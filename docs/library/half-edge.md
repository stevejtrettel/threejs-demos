# Half-edge lab

[Master list](studies.md#geometric-flows-and-mesh-experiments) · [Viewer](../../demos/half-edge/main.ts) · [Connectivity](../../demos/half-edge/topology.ts) · [Operators](../../demos/half-edge/operators.ts) · [Checks](../../test/kit/half-edge.test.mjs)

Open `/demos/half-edge/`. Select a triangle near one of its edges. **Next** follows a face. **Twin** crosses to the other side. **Rotate** stays at the tail. Try **Boundary**, then **Next** repeatedly, then **Split**. An exterior loop gains one halfedge while the interior gains one triangle. Try the same edit away from the boundary. Compare the changes in V, E and F. Deform the embedding and watch which measurements change.

## Keeping fields synchronized

Bind initialized corner storage before the first edit with `const field = new CornerField(m, uv, 2)` from [changes.ts](../../demos/half-edge/changes.ts). Pass each accepted change immediately to `field.update(change)`. A skipped change, duplicate or edit from another mesh fails before any write. Rebuild from authoritative data if the edit history is lost. Ensure room for splits and protect seams before flipping. The [edit tests](../../test/kit/adaptive-mesh.test.mjs) cover two independent fields on the same mesh.

`field.values` and `metric.lengths` are borrowed views. Use `field.values.slice()` or `metric.snapshot()` before an edit to retain a comparison. A previously borrowed typed array cannot signal a later revision.

## Choices to carry into the rewrite

The [earlier mesh](../../src/math/mesh/HalfEdgeMesh.ts) links JavaScript objects, supports polygonal faces and uses a null twin for an exposed edge. The [DDG studies](ddg.md) keep indexed triangles, assemble geometry and then apply edge operators. The [intrinsic flip study](ddg.md#intrinsic-triangulation-and-field-transfer) maintains correspondences across changes of triangulation. Each solves a different problem.

[Geometry Central's representation](https://geometry-central.net/surface/surface_mesh/internals/) motivates a paired enumeration. For an oriented manifold, the successor permutation and a fixed pairing already encode the combinatorics. We store redundant lookup arrays for local editing and validate the resulting cycles. [CGAL Surface_mesh](https://doc.cgal.org/latest/Surface_mesh/index.html) separates indexed elements from properties and defers compaction after removals. Keep that option open for high edit rates. [Geometry Central's mutation documentation](https://geometry-central.net/surface/surface_mesh/mutation/) highlights a separate hazard. An edit can reuse an existing slot for a different mathematical element.

| Domain | Packed data | Meaning |
| --- | --- | --- |
| Halfedge | tail, next, prev, face | Directed edge and the corner at its tail when interior |
| Edge | implicit pair 2e and 2e+1 | Twin toggles the low bit. Even direction orients a scalar 1-cochain |
| Vertex | outgoing | Starts a complete fan, exterior first at a boundary |
| Triangle | first | Starts a three-cycle in oriented order |
| Exterior loop | boundary | Starts a cycle of arbitrary length. Face code −1−loop |
| Embedding | separate position array | Any number of embeddings can share connectivity |
| Intrinsic metric | separate length array | Triangle inequalities suffice for local cotangent assembly |

Only the live prefixes count after growth. Integer slots survive array reallocation, cached array references may expire. This study requires triangular faces, distinct vertex pairs for edges, coherent winding, one fan per vertex and no isolated vertices. Disconnected components are allowed. Validate both partitions of the directed edges, by face cycles and by the orbits of next(twin(h)). Checking edge pairing alone misses closed shells glued at one vertex.

## Mutation contract

- Flip checks the opposite fan for a duplicate diagonal, then rewires two faces locally. Its two diagonal slots change meaning. The viewer uses a straight replacement edge in the embedding. To preserve the intrinsic metric through a crease use unfolded lengths and the common subdivision from the earlier study.
- Split appends a vertex, two or three edge pairs and one or two faces. A boundary split splices the exterior cycle. Growth copies packed buffers occasionally. The example embedding inserts a midpoint. Applications must choose transfer rules for vertex, corner and edge data separately.
- Collapse keeps the head. Check the [link condition](https://doc.cgal.org/4.12.2/BGL/group__PkgBGLEulerOperations.html), including the tetrahedral case where common neighbors also share a link edge. Forbid joining boundary arcs across the interior or moving a boundary vertex into the interior. The reference method rebuilds and verifies a compact candidate and returns vertex and face maps. The removed vertex maps to the survivor. Deleted faces map to −1. Old halfedge and edge indices do not transfer. The lab uses the local method described below.
- The [example policy](../../demos/half-edge/examples.ts) rejects local face reversals and degeneracy in base coordinates. The deformation toggle changes the display and recomputed metric only. No distant collision test is performed. Undo rebuilds from the previous indexed triangles and resolves the selection by its endpoints.

The UI runs a full audit after every change. The tests also reconstruct independent meshes during deterministic edit sequences and compare fans. Keep the cost of these audits separate from local rewiring.

## Numerical layouts and timings

Use signed incidence for d₀ and d₁. Check d₁d₀ = 0 and sum face circulations with the opposite exterior circulation to test discrete Stokes. Compute lumped masses and cotangent stiffness directly from lengths. Verify against the existing embedded assembly. Doubling every length quadruples each mass and leaves stiffness unchanged.

For repeated products on a single CPU, first try scattering one contribution per edge using adjacent entries in tail. A compressed row pattern stores row offsets, neighbor vertices and edge references. It can gather one output per row without conflicting writes. Reuse the pattern across metrics. The pattern and its apply closures check the topology version after local edits. Raw arrays carry no automatic checks. The reference collapse creates a separate topology. Local contraction increments the version in place.

Run `node demos/half-edge/bench.mjs`. Example local arm64 measurements used Node 26.13.1, one warm-up batch and the median of five timed batches. Each product batch visits at least 500,000 vertices. Times below are milliseconds per operation, with both outputs checked against direct circulation. Builders take prepared input, object polygons versus packed integer triples, and perform different validation. Timings include allocation and can vary with runtime load.

| Vertices | Object build | Packed build | Fan product | Edge scatter | Row gather |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 2,562 | 3.51 | 0.88 | 0.048 | 0.011 | 0.015 |
| 10,242 | 7.69 | 2.38 | 0.191 | 0.042 | 0.065 |
| 40,962 | 42.53 | 10.16 | 0.793 | 0.183 | 0.251 |

At 40,962 vertices the input triangle indices used 983,040 bytes. Packed topology used 4,423,688 bytes. Optional row structure added 2,129,932 bytes and took 0.88 ms to build. Weights and mass are additional. These are typed-array sizes before edits, excluding construction maps, coordinates, application fields, undo and rendering. GPU gather versus scatter remains unmeasured.

## Local contraction

[Change records and field updates](../../demos/half-edge/changes.ts) · [Benchmark](../../demos/half-edge/contract-bench.mjs)

Use `contract(h)` in place. Keep `collapse(h)` for the compact rebuild comparison. They share the link and boundary preflight. A boundary triangle cannot shrink to a two-edge loop. For each deleted triangle, keep the edge incident on the surviving vertex and splice it into the neighboring face or exterior cycle. Reassign the removed vertex fan, then repair outgoing representatives with exterior priority. Fill vacant slots from the ends of the live face, edge and vertex buffers. Move both halves of an edge together. The cost depends on the affected valences, including that of the last vertex when it moves.

Each local edit records its owner, kind and resulting topology version. Apply transfers before the next mutation. Contraction records deleted elements and moves from old to new slots. Apply corner replacements across the removed triangles first, then transfer both halves of moved pairs. The survivor can itself move. Use the returned survivor index after compaction. When scanning for short edges, reconsider the current slot after a deletion. A different edge can now occupy it.

Storage moves and mathematical field updates are separate decisions. The example transfers surviving vertex data, refreshes redirected lengths and computes two independent midpoint UVs on a split seam. The seam predicate flags discontinuities before a flip. The application must choose which seams to protect and how to merge values. The length cache checks the topology and edit sequence. Moving a position with fixed connectivity explicitly refreshes incident edges. Bulk arrays borrowed before an edit can become stale.

The randomized comparison in the [half-edge tests](../../test/kit/half-edge.test.mjs) checks oriented faces and corner labels against a full reconstruction under different dense numberings. It also checks that rejected contractions preserve the original indices. This tests rewiring independently of the acceptance policy.

Run `node demos/half-edge/contract-bench.mjs`. On an arm64 machine with Node 26.13.1, the 10,242-vertex sphere took a median 5.9 μs per local contraction versus 2,726 μs per rebuild. Both methods operated on the same directed edge each trial. Discard ten warm-ups and take the median of 101 trials. The rebuild runs first and includes construction and validation. The local edit includes bookkeeping and excludes the subsequent full audit. These are topology timings only.

## Adaptive remeshing

[Interactive study](../../demos/adaptive-mesh/main.ts) · [Model](../../demos/adaptive-mesh/model.ts) · [Checks](../../test/kit/adaptive-mesh.test.mjs)

Open `/demos/adaptive-mesh/`. The gold focus travels a circuit on a fixed sphere or torus. A Gaussian in ambient distance sets the requested local edge length. The worker computes 37 successive meshes, including the return to the starting point. Scrubbing selects a stored frame. The final mesh reflects its entire history.

Each pass splits long edges, contracts short edges, improves diagonals and optionally moves vertices. Compare each chord with the mean requested length at its ends. Split above 4/3 and try contraction below 0.68. Check shape, normals, predicted replacement lengths and the link condition. Score triangles by 4√3 times area divided by the sum of squared lengths. Move halfway toward the neighbor centroid, project onto the smooth surface and keep the move only when the worst incident quality improves sufficiently. The initial frame runs six passes and each subsequent frame runs three. This is a fixed work budget with no guarantee of reaching every target.

The scalar initially samples a known function. The transfer uses midpoint averages, retention of the surviving value, and tangent-plane barycentric interpolation during redistribution. Reference samples are used only to measure error. The following measurements use focused refinement. Angle and in-range fraction are minima over all frames. RMS is the final unweighted vertex error. The samples differ between runs.

| Surface | Redistribution | Minimum angle | Edges in range | Final RMS |
| --- | --- | ---: | ---: | ---: |
| Torus | Off | 14.91° | 91.46% | 0.0370 |
| Torus | On | 28.84° | 95.96% | 0.0509 |
| Sphere | Off | 15.35° | 87.55% | 0.0316 |
| Sphere | On | 28.87° | 97.31% | 0.0621 |

Repeated interpolation can smooth away detail even as triangle quality improves. Compare with the [common-subdivision projection](ddg.md#intrinsic-triangulation-and-field-transfer) when conservation matters. The current study assumes smooth closed reference surfaces with known projection. It checks orientation locally, without global intersection detection. Coupling to physical surface motion, conservative transport and full boundary and seam constraints remain open.
