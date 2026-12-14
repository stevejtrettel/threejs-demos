# Geodesic Boards and Pinkall’s Hopf tori

[Library studies](README.md) · [Numerical comparison](../../scripts/validate-board-hopf.ts) · 14 December 2026

Build two studies before deciding how a library should represent a general manifold. The first asks what happens to a family of initially parallel geodesics. The second asks how a closed spherical curve determines a flat torus and its conformal image. Keep the implementations in this repository. Use the older programs as independent comparisons.

## Working board

Run `npm run dev` and open `/demos/geodesic-boards/`. [The board model](../../demos/geodesic-boards/model.ts) computes 23 paths on an analytic graph. A gold handle moves the guide center or fan source. Drag the background to orbit. **Jump to focus** locates the first positive zero of the central ray’s transverse Jacobi field. In **Display**, enable **Mark first foci** to see the first such zero on each ray. A dot on the graph follows the central path until it reaches the edge.

[Surface geometry](../../kit/math/surface-geometry.ts) uses the oriented frame $e_1=X_u/|X_u|$, $e_2=n\times e_1$. Write $X_u=Ae_1$, $X_v=Be_1+Ce_2$, and $\omega_i=\langle\partial_i e_1,e_2\rangle$. For a direction at angle $\theta$, solve $C\dot v=\sin\theta$, $A\dot u+B\dot v=\cos\theta$. [Geodesic flow and transport](../../kit/math/geodesics.ts) both evolve the single angle by $\dot\theta=-\omega(\dot q)$. This keeps reconstructed directions unit length. One guide recording stores distance and unwrapped rotation. Invert distance by bisection to place the stripes. For the graph fast path the derivatives are supplied analytically.

**Checks.** The default first focus is at $s\approx3.848$. A centered variation of two neighboring launches independently reproduces the zero and its sign change. [The tests](../../test/kit/geodesics.test.mjs) also check a skew plane, sphere transport, great circles, both spherical focus distances, analytic graph identities and edge hits.

**Limits.** One regular oriented chart per solve. Launch inward at a boundary. A field must be evaluable beyond the clipping rectangle. Dense event searches can miss multiple crossings within a single step. The board caps steps at 0.32 and stops at an edge or distance 14. Each drawn tube has 256 segments. The distance markers and focus times come from the dense solutions. The board currently shows the transverse component of a variation. Periodic seams, adaptive drawing refinement, general chart changes and the Hopf torus study below are follow-up work.

## What survived

| Source | Useful for the rebuild |
| --- | --- |
| World, `code/packages/woodcuts/StripeBoard.js` and `code/items/geodesic-program/` | The physical board, controls for a family, and export of individual paths with their surface. |
| [Stripes](../../legacy/geodesic-boards/geodesics/GeodesicStripes.js), [spray](../../legacy/geodesic-boards/geodesics/GeodesicSpray.js), [transport](../../legacy/geodesic-boards/integrators/TransportIntegrator.js) | Two different ways of specifying initial conditions. The stripe code explicitly calls out coordinate spacing. The old integrator starts with the coordinate basis and advances its clock before evaluating a step. Reconstruct the geometry independently. |
| [Geodesic flow](../../src/math/geodesics/geodesicFlow.ts), [bounded geodesics](../../src/math/geodesics/GeodesicIntegrator.ts), [transport operator](../../src/math/manifolds/parallelTransportOperator.ts) | Existing intrinsic calculations in this checkout. The operator converts a coordinate map to orthonormal frames. Compare against these on small, well-conditioned examples. |
| [Graph holonomy](../../demos/graph-holonomy/main.ts), [holonomy loop](../../demos/holonomy-loop/main.ts), [torus comparison](../../demos/torus-geodesics-compare/main.ts) | Analytic graph derivatives, an independent curvature integral and checks against Clairaut’s relation. These are distinct experiments. I found no complete modern stripe board. |
| `math-lib/src/math/riemannian/README.md` at `f865b37` | Metric fields and gradients are implemented. Christoffel symbols, geodesics and parallel transport are listed as future work. |
| [Elliptic curve project](../../legacy/ellitpic-modp/items/HopfTorus.js), [HopfTorus](../../src/math/hopf/HopfTorus.ts), [FlatHopfTorus](../../src/math/hopf/FlatHopfTorus.ts) | Progression from spherical-angle quadrature to a horizontal lift in complex coordinates. Use the last one as the numerical reference. |
| [Hopf Wander](../../demos/hopf-wander/main.ts), [lattices](../../src/math/lattices/Lattice2D.ts), [Hopf chart](../../src/math/hopf/HopfChart.ts) | Link the base, flat plane and projected image. Keep the continuously marked lattice separate from its modular reduction and from the projection window. |

## First picture · One board, two ways to launch

Start with an oblique view of a gently undulating board. Let the viewer drag a short guide along the near edge, tilt one arrow and watch a family of fine, evenly launched lines focus and spread. A distance control reveals the same **intrinsic distance traveled** on every surviving ray. Freeze the board and move only the arrow. Changing direction should reuse the guide and its transported frame. In the second mode, drag a point and fan rays out by equal tangent angles. Use the same renderer and path recorder for both.

### Build in this order

1. **One surface and one path.** Start with a smooth graph whose gradient and Hessian are known, plus a skew parametrization of the plane. Evaluate the two first and three second partials together. For an immersion $X$, form $g_{ij}=X_i\cdot X_j$, the oriented normal, and $b_{ij}=n\cdot X_{ij}$. Obtain $K=\det b/\det g$ and solve $g_{k\ell}\Gamma^\ell_{ij}=X_k\cdot X_{ij}$. Check a graph independently with $\Gamma^k_{ij}=f_k f_{ij}/(1+|\nabla f|^2)$. Report a singular chart explicitly. Retain an intrinsic route for a supplied metric and connection.
2. **One guide with a ruler.** For a regular chart curve $c(t)$ accumulate $s'=\sqrt{g(c',c')}$. Record the monotone function and invert it for the desired distances. A stationary interval needs an explicit decision. Transport an oriented orthonormal frame along the guide once, using $V'=-\Gamma(c',V)$. For surfaces compare transporting a single vector and reconstructing its positive quarter turn with integrating both columns. Measure norm and angle drift before any repair. A field parallel along the guide generally makes a changing angle with the guide tangent.
3. **Stripes and fans.** Given a frame $(e_1,e_2)$ launch $v=\cos\theta\,e_1+\sin\theta\,e_2$. Stripes vary guide distance at one transported angle. Fans vary angle at one point. Record $q'=v$, $v'=-\Gamma(v,v)$ with the existing [DOP853 driver](ode.md). Preserve chart positions, velocities, launch parameters and actual distance reached. Lift to the drawing only when needed. Use a padded analytic chart for the first board so intermediate solver stages can pass the visible edge safely. Locate the first outward edge crossing with dense output. Handle outward launches on an edge explicitly. Stop at a true edge, continue through a periodic seam.
4. **A reason to carry derivatives.** Along each unit-speed ray, measure transverse variation in a parallel normal direction. The scalar Jacobi equation is $j''+Kj=0$. For the angular fan use $(j(0),j'(0))=(0,1)$. For stripes with parallel initial velocity use $(\langle c_s,N\rangle,0)$ with $N$ the positive quarter turn of the launch velocity. For oblique stripes retain the tangential component too. Compare signed separation against centered variations of neighboring launches at the same distance. Use the first nontrivial zero to locate focusing. Distinguish conjugacy to a point from a fold of a stripe family.
5. **Refine the drawing independently.** Keep authored stripe spacing fixed. Subdivide along a ray to resolve its drawing, and between rays only for quantities such as a moving front. Compare midpoint positions, signs of $j$, and which edges were hit. Split a front at missing rays. A caustic can be real geometry. Preserve the launch coordinate through every subdivision. Test the geometry with a quiet material in both themes before adding wood grain or curvature tint.

**First acceptance test.** Reparametrize the plane while keeping the physical guide and arrow unchanged. All lifted rays must stay straight, equally spaced and identical in the two drawings. Check the first edge hit in world coordinates. On a sphere of radius $R$, compare against great circles and $j=R\sin(s/R)$ for the fan. Parallel normal launches from the equator have $j=\pm\cos(s/R)$, so their first focus is at $\pi R/2$, versus $\pi R$ for a point fan. Use an ambient sphere reference to check a focus at a chart pole. On the curved board compare a transported vector around a small loop with an independent integral of $K\,dA$.

## Second picture · A curve, a lattice and a torus

Drag a closed regular curve on the unit sphere. Display its marked fundamental parallelogram and its Hopf preimage. A picked point, line or tiny circle on the flat plane should have a corresponding image on the torus. One control should deform the curve and another should change the projection without recomputing the lift.

Use the convention $h(z_1,z_2)=(2\Re(z_1\bar z_2),2\Im(z_1\bar z_2),|z_1|^2-|z_2|^2)$. Measure base arc length $s$ on the **unit** sphere. A horizontal lift $q$ in the unit three-sphere has speed $1/2$ in $s$. Write $q(L)=e^{iH}q(0)$. In ordinary orthonormal plane coordinates the map and its periods are

$$
F(x,y)=e^{ix}q(2y),\qquad
\omega_1=2\pi,\quad \omega_2=-H+iL/2,\quad
\tau=\omega_2/\omega_1.
$$

The two derivatives of $F$ have unit length and zero inner product. In fractional lattice coordinates $(u,v)$ the metric is the Gram matrix of the periods. After stereographic projection the metric is a positive scalar multiple of that matrix wherever the projection is finite. Test conformality against the **flat parallelogram**. An arbitrary square texture in fractional coordinates can hide shear.

- Compare an adaptive lift against the existing discrete method, which aligns consecutive lifts by making their Hermitian product real and positive. Refine before neighboring base samples become antipodal. Include a curve through a pole, a nonuniform traversal and an orientation reversal. Compare gauge-invariant quantities and keep the initial phase continuous during a deformation.
- Test signed holonomy, convergence under refinement, seam position and tangent agreement, and the metric before and after projection. For a positively oriented latitude of colatitude $r$, expect $L=2\pi\sin r$ and $H=\pi(1-\cos r)$ modulo $2\pi$. The equator gives the Clifford torus, with a lattice equivalent to the square. Keep the integer change of basis when reducing the modulus.
- Compare a horizontal line, a slanted closed geodesic and a small Euclidean circle in both views. A projected straight geodesic of the flat torus need not be a geodesic of the Euclidean induced metric. This gives a direct follow-up to the board.

## One numerical comparison to keep

Run from the repository root.

```sh
node --import ./scripts/reg-alias.mjs scripts/validate-board-hopf.ts
node --import ./scripts/reg-alias.mjs scripts/validate-flat-hopf.ts
```

The [first script](../../scripts/validate-board-hopf.ts) mixes existing reference code with the new solver. It is an experiment, separate from the portable kit. In the skew-plane example, 16 equal coordinate intervals gave a largest-to-smallest spacing ratio of **2.3023**. Equal physical steps and transported launches reproduced 17 analytic rays with maximum sampled position error **1.84 × 10⁻⁹** in this run.

The same script checks three oriented circles on the sphere in both directions. For these conventions, tangent transport turns by the signed cap area and the Hopf phase is half that area, both modulo $2\pi$. The maximum angular difference between the tangent turn and **twice** the Hopf phase was **1.87 × 10⁻⁶ radians or less** at 2,048 samples. Checking the signed phase separately matters because doubling hides a phase error of $\pi$.

Share arc-length inversion, accurate trajectory queries, refinement and numerical comparisons as the pictures require them. Keep the tangent connection and the Hopf connection distinct. Defer a common manifold or bundle API until the two interactive studies reveal what an author actually needs.

## Working Pinkall study

Open [Pinkall’s Hopf tori](../../demos/pinkall/main.ts) at `/demos/pinkall/` in the gallery. Drag the sphere curve or lattice to select a fiber. **Trace a fiber** moves the selection at constant base arc speed. Wave, Lobes and Latitude change the base. Window rotates the stereographic chart while retaining the same lift. The default marking chooses the phase nearest π for this family of positively oriented loops.

[The portable solver](../../kit/math/hopf-torus.ts) takes a regular unit-sphere loop with velocity on the unit interval. It advances the horizontal spinor by differentiating its Hermitian line projector, and records base distance alongside it. Each call to `fiber(v)` inverts that distance once for the entire row. The initial phase uses the larger component as a real positive pivot. For arbitrary families crossing the pivot change, track the initial gauge separately if matching individual points through a deformation matters.

[The TSL material](../../demos/pinkall/scene.ts) uses periodic fractional coordinates for the marked grid. The Fibers preset keeps constant-v lines. Disks measures displacements in the plane via the real and imaginary parts of the marked modulus. Each is available by appending `?pattern=lattice`, `?pattern=fibers` or `?pattern=disks`. The picture uses a fixed 160 × 320 mesh and bounded window angles to stay clear of the projection pole. The lattice inset always displays the marked grid.

[The numerical tests](../../test/kit/hopf-torus.test.mjs) compare against the older discrete transport, signed latitude holonomy under a nonuniform traversal, and finite differences of the metric in both spaces.
