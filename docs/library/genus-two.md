# Periods of an implicit double torus

Open [/demos/genus-two/](/demos/genus-two/). Try the left grid, then switch to the right grid while watching the same point. The two square plots show all projected triangles, including regions where a handle compresses into a small part of the other projection.

## Geometry

Write $A=1-(x/1.35)^2-(y/0.84)^2$, $B=(x+0.62)^2+y^2-0.31^2$ and $C=(x-0.62)^2+y^2-0.31^2$. Solve

$$
(z-bxy)^2(B+0.34)(C+0.34)=0.32ABC.
$$

Both shifted factors are strictly positive. The two closed disks lie inside the ellipse and are disjoint. Consequently $ABC\ge 0$ exactly on the elliptical disk with both open disks removed. Over its interior there are two sheets with nonzero vertical derivative. At a rim just one factor vanishes and its planar gradient is nonzero, so the sheets join smoothly. Doubling gives $\chi=2(1-2)=-2$ because the three seams are circles. The ambient shear takes $b=0$ to $b=0.55$ while changing the induced metric.

The continuation mesher starts at the outer rim. Half-edge topology checks closure and Euler characteristic. The solver works with the induced triangle metric.

## From integral classes to periods

1. Use turns around each hole and meridional turns around each tube. With $w=z-bxy$, the latter are the arguments of $B-0.13+iw$ and $C-0.13+iw$ divided by $2\pi$. Their zero sets miss the surface. Take the integer corrections to principal phase differences on edges. The dropped vertex differences are exact. Check antisymmetry and triangle closure.
2. Integrate the wedge of each pair of piecewise linear differentials. On each oriented triangle this is half the determinant of their increments on two successive edges. Orient the meridians so the pairing is $J=\left(\begin{smallmatrix}0&I\\-I&0\end{smallmatrix}\right)$. Check all entries. This unimodular pairing gives an integral basis in genus two. The marking is specific to this family and makes mesh comparisons meaningful.
3. For each class $s$ minimize cotangent energy of $s+dx$ over vertex potentials with one pin. The torus and double torus share this projection. Form the energy Gram matrix $G$ in order $du_1,du_2,dv_1,dv_2$.
4. The smooth Hodge star squares to $-I$. Discrete energies generally violate the corresponding identity $GJG=J$. Starting at $H=G$, iterate $H\gets (H-JH^{-1}J)/2$. This is the Newton iteration for a complex structure on $JH$. The displayed defect is the largest absolute entry of $G+JG^{-1}J$ before correction.
5. In a compatible metric the energy on coefficients $a,b$ is $a^T Ya+(b-Xa)^T Y^{-1}(b-Xa)$. Thus $Y=H_{vv}^{-1}$ and $X=-H_{uv}Y$. The marked period matrix is $\Omega=X+iY$. Symmetry and positivity are structural after correction. They alone do not certify accuracy.

The four potentials modulo one give the real coordinates of the approximate Abel–Jacobi map $u+\Omega v$ in $\mathbb C^2/(\mathbb Z^2+\Omega\mathbb Z^2)$. Each triangle carries continuous lifts with common integer translations along shared edges. The two real projections can fold. They do not exhibit a decomposition into elliptic curves. There is no global flat conformal parallelogram in genus two.

## Refinement observations

| Shear | Spacing | Faces | Real Ω₁₂ | Imaginary Ω₁₂ | Defect |
| --- | --- | --- | --- | --- | --- |
| 0 | .095 | 1798 | −.00004 | .05056 | .02618 |
| 0 | .050 | 6532 | .00001 | .05144 | .00731 |
| 0 | .035 | 13350 | ≈0 | .05159 | .00352 |
| .55 | .095 | 1846 | .01302 | .04581 | .02997 |
| .55 | .050 | 6804 | .01324 | .04714 | .00819 |
| .55 | .035 | 13932 | .01328 | .04731 | .00393 |

At zero shear, reflection in the horizontal plane preserves the angular classes and negates the meridional ones. This forces the mixed energy block to vanish in the smooth limit. Handle exchange also predicts equal imaginary diagonal entries. The linear residual measures only the pinned solves. The mesh and Hodge approximation still affect the periods. Refinement gives evidence of stability without a rigorous error bound.

For a general mesh, supply an integral cohomology basis and reduce its intersection form over the integers before projection. Comparing different markings also requires a symplectic change of basis.
