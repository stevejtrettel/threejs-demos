# Interactive atlas

[Viewer](../../demos/chart-atlas/main.ts) · [Transition functions](../../demos/chart-atlas/transition.ts) · [Tests](../../test/kit/chart-atlas.test.mjs)

Draw in either planar chart. The gold region consists of the same parent triangles in both charts. White lines show the other chart’s regular grid transferred into the current chart. Draw a line through gold and into an exclusive region. Its image stops at the edge of the overlap, while the curve continues on the surface. Change radius or move a center and the same curve acquires new coordinates. The full surface view includes strokes outside the current pair. Switching surfaces or resetting clears the drawing.

## Identity through a shared triangulation

Both [patches](surface-charts.md) inherit oriented corners from the same mesh. Store each point as a parent face ID and two barycentric weights. The third weight is one minus their sum. Evaluate those weights on the physical corners to lift a point, or on a chart’s corner coordinates to flatten it. The global mesh must remain fixed. Remeshing would require explicit transfer of these anchors.

For each straight pointer segment, intersect its parameter interval with the three affine barycentric inequalities on each triangle. Sort the surviving intervals and remove double coverage on shared edges. Preserve the face ID on every piece, including when the segment crosses many faces between events. Never join across a gap. Drawing a transition grid uses the same operation on a family of horizontal and vertical lines. This direct scan costs linear time in the patch size per pointer segment.

Inside one face let A and B be the matrices of the chart edge columns and X the 3 × 2 matrix of physical edges. The coordinate change has derivative J = B A⁻¹. The lift from A has derivative X A⁻¹, with Gram matrix g_A. Consequently g_A = Jᵀ g_B J. Expand **Tangent vector and metric** to see both lengths of the same vector, computed from the original mesh before camera scaling. On a shared edge the derivative uses one incident face. The piecewise affine map need not be differentiable there.

## Limits

This pair illustrates an atlas locally. It need not cover the surface. The default Clebsch pair shares 403 faces and the gyroid pair shares 128 in the tested meshes. The free-boundary mode first tries least-squares conformal coordinates. Flips, collapses and transverse rim crossings trigger a retry with a circular rim and cotangent weights, then uniform weights. The displayed headings identify each accepted map. No exact global injectivity test is performed. Boundary-only contact does not create a shared face. A stroke on a shared edge is assigned to one incident face.
