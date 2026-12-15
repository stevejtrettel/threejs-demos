# One surface, two geometries

[Interactive study](/demos/differentials/) · [Input and period conventions](genus-two.md)

Keep the metric, the cohomology marking, the differential and the rendering separate. Changing the differential reuses the period solve and the entire hyperbolic solve. Changing a probe needs only local barycentric data and continuation. Both numerical metrics approximate the same smooth conformal class. Neither area nor angle residual alone establishes agreement of moduli.

## A pencil of differentials and a double cover

With the marked genus-two basis $\omega=du+\Omega dv$, put

$$N=\omega_1+i\omega_2,\quad D=\omega_1-i\omega_2,\quad X=N/D.$$

The zeros of $(N-tD)/\sqrt{1+|t|^2}$ are exactly the fiber over $t$ in the smooth model. A simple zero has a local primitive equivalent to $z^2$ and a $4\pi$ cone. At a branch value the two zeros merge, giving a $6\pi$ cone. The picker shows a bounded part of this affine chart. The omitted point at infinity corresponds to $D$.

The mesh has two related numerical representations.

* The closed increments give a genuine translation rule on the positive triangles. A dual spanning tree fixes a development, possibly overlapping. Integrate a ray by intersecting it with each exit edge and translating to the twin. The test checks accumulated displacement. The scale display uses the square root of the ratio of total unsigned developed area to source area around a vertex.
* In an oriented orthonormal face frame the complex-linear coefficient of a primitive is $(f_x-if_y)/2$. Use these coefficients for the canonical map. Their common frame phase cancels. Average the projective values as area-weighted unit vectors on the sphere, then normalize. A ray through the target intersects the affine triangles of these vectors. Count oriented intersections, rejecting the antipode. This interpolation can introduce folds or ambiguous hits at a vertex. Pink estimates need not coincide with discrete cone vertices.

The CR ratio is the square root of the integrated anti-complex-linear energy divided by the complex-linear energy for the pair. On the symmetric study it decreases from 0.0384 to 0.0276 to 0.0192 as spacing decreases from 0.070 to 0.050 to 0.035. Local inversions can persist near zeros. The code excludes vertices incident to folds from its cone count and stops paths entering a folded triangle.

At spacing 0.070 and $t=0$ on the symmetric surface there are no flips. The two cone vertices have a saddle connection of length about 0.277734 in this normalization. To find it, develop from the source star through a dual tree, then test each candidate displacement in each compatible outgoing sector. Accept only a trace that reaches the target with the predicted length. This finite search does not enumerate all saddle connections.

## Which part uses the implicit family?

The orientation-preserving half-turn $(x,y,z)\mapsto(x,-y,-z)$ preserves the shear and fixes exactly the six real rim intersections. Riemann–Hurwitz gives $-2=2\chi(Q)-6$, hence the quotient has genus zero. Invariant holomorphic forms would descend to that sphere, so both forms are odd and their ratio is invariant. The genus-two canonical system has degree two and no base points. Thus this quotient gives its fibers.

The table samples the canonical map at the nearest vertices to those known fixed points. It estimates an affine model $Y^2=\prod_{j=1}^6(X-a_j)$ up to scaling of $Y$. For zero shear, horizontal reflection makes the branch values lie on the unit circle in this coordinate. The outer pairs have separation around 0.01. Use refinement before interpreting small differences. General meshes need independent ramification detection. Selecting a row marks the predicted fixed point, without claiming that the discrete mesh resolves the collision.

## Negative curvature

For Euclidean edge lengths $L$, prescribe $\sinh(\ell_{ij}/2)=e^{(u_i+u_j)/2}L_{ij}/2$. Solve for zero angle defect on the fixed triangulation. For angle $A$ opposite side $a$, use

$$\tan^2(A/2)=\frac{\sinh(s-b)\sinh(s-c)}{\sinh(s)\sinh(s-a)},\qquad s=(a+b+c)/2.$$

Differentiate its logarithm and use $\partial_{u_i}\ell_{ij}=\tanh(\ell_{ij}/2)$. Accumulate the symmetric sparse Jacobian and solve each Newton step by preconditioned CG. Backtrack until the triangles are valid and the defect norm decreases. A stalled triangulation reports failure. General discrete uniformization may require intrinsic flips.

Develop from a chosen edge by moving each local origin to the disk center. Oriented seam matches give disk isometries. In Klein coordinates a Poincaré orbit point $p$ contributes the half-plane $x\cdot p\le |p|^2$. Clip with successive finite word layers, checking the polygon angle defect against the expected area $4\pi$. Identify each supporting bisector and use the corresponding motions to draw neighboring tiles. The displayed tiling has finite depth. Probe interpolation inside a disk triangle is approximate. Tests check reversed edge matches and area on both metrics.
