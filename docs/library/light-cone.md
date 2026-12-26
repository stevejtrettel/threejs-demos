# Light cones

Choose **light-cone** in the gallery. Play **Flat** to see why stacking circles makes a cone. In **Binary**, scrub slowly past the first crossing in the small view. The two arcs have the same position and time but come from different launch directions. Rotate the surface to follow them. The drawing retains every branch of the null geodesic family, even after a crossing.

## The object being sampled

Work in the symmetry plane of a Majumdar–Papapetrou solution, with all centers in the plane. Write $q=(x,y)$, $U(q)=1+\sum_i m_i/|q-q_i|$ and

$$ds^2=-U^{-2}dt^2+U^2(dx^2+dy^2).$$

Normalize the affine parameter $\lambda$ by $E=-p_t=1$. Then $dt/d\lambda=U^2$ and the null condition gives $|dq/d\lambda|=1$. Thus $\lambda$ is Euclidean distance along a spatial ray in these coordinates. The optical path integral is $\int U^2\,d\lambda$. Its Euler–Lagrange equation for the unit tangent $e=(\cos\theta,\sin\theta)$ is $d(U^2 e)/d\lambda=\nabla(U^2)$. Projecting onto $e^\perp$ gives the system used in [the solver](../../kit/subjects/light-cone/index.ts).

$$
\frac{dq}{dt}=U^{-2} e,\qquad
\frac{d\theta}{dt}=2 U^{-3} \nabla U\cdot e^\perp,\qquad
\frac{d\lambda}{dt}=U^{-2}.
$$

We integrate in coordinate time with [DOP853](../../kit/math/integrate/dop853.ts) from `charged-blackholes@e933523`. Adaptive integration controls the error along each ray. Dense output evaluates it at the times used to draw the mesh. Each ray runs to the final time, including those hidden inside the black posts. In these coordinates the horizon of each hole sits at its center. The visible radius 0.155 is a drawing choice.

```ts
import { mpLightCone } from 'kit/math'

const cone = mpLightCone([
  { center: [-2, 0], mass: 1 },
  { center: [ 2, 0], mass: 1 },
], [0, 0], {
  time: 19, steps: 192, tolerance: 1e-10,
  initialRays: 320, maxRays: 5200, edgeTol: 0.15,
  markerRadius: () => 0.155,
})

// At t = cone.time * j / cone.steps and angle cone.angles[i],
// values starting at 3 * (j * cone.rays + i) are x, y and λ.
console.table(cone.unresolved)
```

## Where the next ray goes

[Lightfall's adaptive cone](https://github.com/stevejtrettel/lightfall/blob/59a6d4bf38278e5b97b8c62b8c23cf055463c3f3/src/lightcone/adaptive.ts) inspired the [general refinement tool](../../kit/guides.md#refine-a-generated-family). Its key economy is that two traced paths already give useful information about the strip between them. Bisecting a strip costs exactly one new trace.

1. Compare neighboring rays at every shared time. Also compare their piecewise linear paths in $(x,y,t)$ at equal $\lambda$ over their common extent. Check both sets of knots. Between consecutive knots the difference is linear, so its norm is bounded by the larger endpoint norm. Using both comparisons catches steep time delays.
2. Divide the largest separation by `edgeTol`. Use infinite priority if the first marker entered differs or the entry rows differ by more than three. Omit `markerRadius` for the pure geometric criterion.
3. Bisect the worst remaining gap, including across the angular seam. Stop when the scores pass, the next split would go below the angular floor, or the budget is exhausted. **Display** shows an angular histogram, spacing ratio and counts for both limits.

In the binary preset the geometric gaps pass 0.15. Four marker transitions persist at the angular floor. The reported `worstGap` measures separation in the sampled coordinate diagram before stretching its vertical axis. It is neither a spacetime invariant nor a bound on the error between the mesh and the exact surface. A narrow feature can hide between seed angles. Check a new composition by increasing the seed count, halving the spacing target and increasing the number of time slices independently.

## From samples to the picture

The [worker](../../demos/light-cone/cone.worker.ts) builds one [indexed surface](../../demos/light-cone/model.ts) in time order. Playback changes how many triangles are visible. The small wavefront reads the same row of vertices. The grid uses actual launch angle and time, independent of the density of triangles. The time axis is scaled separately for each preset. **The mathematics** gives the factor.

The incoming direction is perpendicular to a regular equal-time front by the optical Gauss lemma. For plotted height $z=ct$ a surface normal is proportional to $(e_x,e_y,-1/(cU^2))$. Estimate $e$ along each ray, which avoids dividing by the width of collapsing angular strips. Color encodes $\log(U/U_0)$, the log frequency ratio observed by static observers relative to the source. The warm rim marks the current time.

## Checks

[Analytic tests](../../test/kit/light-cone.test.mjs) cover a translated flat cone, the travel time of an inward radial ray and the unstable circular orbit at isotropic radius $m$. The latter makes one revolution in coordinate time $8\pi m$. Mesh tests cover the seam and the refinement limits.

The mesh regression test compares the displayed binary against a second run with 677 seed angles, 384 time steps and a gap target of 0.075. At every shared time, it interpolates the Float32 mesh to the new launch angles and checks agreement within 0.0005 coordinate units. This probes angular interpolation between the original rays. It leaves interpolation between time rows untested.

As a separate cross-check, the 3D optical equations in `charged-blackholes@e933523` agreed to within $9\times10^{-9}$ in spatial position across 54,275 comparisons. Both solvers use DOP853. The state variables and right-hand sides differ. The comparison used holes at $(\pm 2,0)$ with equal masses 1, 0.7 and 0.8, final times 19, 15 and 16, and sources $(0,0)$, $(0,0)$ and $(0.3,-1.2)$ respectively. Each launch was checked at the start, quarter points and end. This checks the ray equations separately from angular sampling.
