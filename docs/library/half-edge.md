# Half-edge lab

[Master list](studies.md#geometric-flows-and-mesh-experiments) · [Viewer](../../demos/half-edge/main.ts) · [Connectivity](../../demos/half-edge/topology.ts) · [Operators](../../demos/half-edge/operators.ts) · [Checks](../../test/kit/half-edge.test.mjs)

Open `/demos/half-edge/`. Select a triangle near one of its edges. **Next** follows a face. **Twin** crosses to the other side. **Rotate** stays at the tail. Try **Boundary**, then **Next** repeatedly, then **Split**. An exterior loop gains one halfedge while the interior gains one triangle. Try the same edit away from the boundary. Compare the changes in V, E and F. Deform the embedding and watch which measurements change.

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
- Collapse keeps the head. Check the [link condition](https://doc.cgal.org/4.12.2/BGL/group__PkgBGLEulerOperations.html), including the tetrahedral case where common neighbors also share a link edge. Forbid joining boundary arcs across the interior or moving a boundary vertex into the interior. Rebuild and verify a compact candidate and return vertex and face maps. The removed vertex maps to the survivor. Deleted faces map to −1. Old halfedge and edge indices do not transfer. This linear-time reference gives a comparison for future local contraction.
- The [example policy](../../demos/half-edge/examples.ts) rejects local face reversals and degeneracy in base coordinates. The deformation toggle changes the display and recomputed metric only. No distant collision test is performed. Undo rebuilds from the previous indexed triangles and resolves the selection by its endpoints.

The UI runs a full audit after every change. The tests also reconstruct independent meshes during deterministic edit sequences and compare fans. Keep the cost of these audits separate from local rewiring.

## Numerical layouts and timings

Use signed incidence for d₀ and d₁. Check d₁d₀ = 0 and sum face circulations with the opposite exterior circulation to test discrete Stokes. Compute lumped masses and cotangent stiffness directly from lengths. Verify against the existing embedded assembly. Doubling every length quadruples each mass and leaves stiffness unchanged.

For repeated products on a single CPU, first try scattering one contribution per edge using adjacent entries in tail. A compressed row pattern stores row offsets, neighbor vertices and edge references. It can gather one output per row without conflicting writes. Reuse the pattern across metrics. The pattern and its apply closures check the topology version after local edits. Raw arrays carry no automatic checks. A collapse creates a separate topology and leaves the previous one intact.

Run `node demos/half-edge/bench.mjs`. Example local arm64 measurements used Node 26.13.1, one warm-up batch and the median of five timed batches. Each product batch visits at least 500,000 vertices. Times below are milliseconds per operation, with both outputs checked against direct circulation. Builders take prepared input, object polygons versus packed integer triples, and perform different validation. Timings include allocation and can vary with runtime load.

| Vertices | Object build | Packed build | Fan product | Edge scatter | Row gather |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 2,562 | 3.51 | 0.88 | 0.048 | 0.011 | 0.015 |
| 10,242 | 7.69 | 2.38 | 0.191 | 0.042 | 0.065 |
| 40,962 | 42.53 | 10.16 | 0.793 | 0.183 | 0.251 |

At 40,962 vertices the input triangle indices used 983,040 bytes. Packed topology used 4,423,688 bytes. Optional row structure added 2,129,932 bytes and took 0.88 ms to build. Weights and mass are additional. These are typed-array sizes before edits, excluding construction maps, coordinates, application fields, undo and rendering. GPU gather versus scatter remains unmeasured.

## Before adaptive remeshing

Keep compact indexed triangles as an interchange format. Use packed connectivity for traversal and mutation. Try local reversible contraction against the rebuild reference. Decide how to handle edge data when an edge changes endpoints, invalidate only affected metric quantities, and benchmark batches of edits before choosing a deletion strategy. Exercise seams with discontinuous corner fields and measure conservation across repeated transfers on moving meshes.
