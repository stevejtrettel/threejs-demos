# Atlas of falling triangles

[Study](../../demos/falling-triangles/main.ts) · [Shape coordinates](../../demos/falling-triangles/free-fall.ts) · [Numerical preview](../../demos/falling-triangles/compute.ts) · [Checks](../../test/kit/atlas.test.mjs)

Hover to inspect nearby starts. Click to pin a shape before moving to the controls. Click the ring, choose Unpin or press Esc to resume hover previews. Clicking another shape moves the pin. Use **Anosova** to see a single fundamental region or **Shape disk** for all six labelings. Zoom with the wheel or the buttons. Drag a zoomed map to pan. Select **First fall** to fit just the first two dynamical times $2\sqrt{L_0^3/3}$, where $L_0$ is the initial longest side. Both orbit views use a fixed camera throughout playback.

## Interrupted previews

The [orbit client](../../demos/falling-triangles/orbit-client.ts) keeps one active batch per view and coalesces pending hovers to the latest selection. A failed worker is retired. A waiting selection starts from its own coordinates on a fresh worker. Without a waiting selection the view reports failure and allows a retry. An extension can resume only on the worker that holds its generator. A replacement restarts at the saved initial shape. The [client tests](../../test/kit/orbit-client.test.mjs) simulate interruptions, stale replies and independent teardown.

## Coordinates and labels

For three equal unit masses released from rest, translating, rotating and uniformly rescaling the starting triangle preserves which body escapes. Reflection also preserves that label. The disk represents the counterclockwise hemisphere of the [shape sphere](figure-eight.md). Its center is equilateral, its boundary collinear. For a unit shape $s$, normalized Lambert coordinates are

$$
(u,v)=\frac{(s_1,s_2)}{\sqrt{1+s_3}},\qquad
s=(u\sqrt{2-r^2},v\sqrt{2-r^2},1-r^2),\quad r^2=u^2+v^2.
$$

Put bodies 1 and 2 at $(-1/2,0)$ and $(1/2,0)$. The third vertex is $(x,y)=\tfrac{\sqrt3}{2}(-s_2,s_3)/(1+s_1)$. Center the triangle and rescale to energy $-1$. In these labels the Agekyan–Anosova domain is $x,y\ge0$ and $(x+1/2)^2+y^2\le1$. It corresponds to the sector $-\pi/3\le\arg(u+iv)\le0$. E, L and B denote an Euler configuration, the equilateral configuration and a binary collision.

A positive 120° rotation of the disk advances each body label cyclically. Reflection across the horizontal diameter swaps bodies 1 and 2. Folding to the Anosova view can change labels, handedness and the orientation of the drawing. The unit of time stays the same.

## The survey and the live calculation

[escape.bin](../../demos/falling-triangles/escape.bin) is an unmodified local copy of `choreographies@c93885a/data/escape-wedge/data.bin`, the 23 November 2026 equal-mass survey. Its SHA-256 is `5a08f23de916bd35739fc11081c22d73a7cc95d0803ba38d7b7d24ce3760c9d6`. No sibling checkout is needed to build or run the study.

- The archive contains 511 columns by 444 rows. Column $a$ and row $b$ map to $((a+1)/512,-(b+1)/512)$. First come the outcome bytes, then the little-endian unsigned 16-bit log times. Codes 0–2 name the escaper, 3 is unresolved and 255 is outside. Of 136,991 starts, 121,613 have an escaping body and 15,378 are unresolved. Selection snaps to an actual sample, including near excluded edges. It never searches for a preferred outcome.
- The archive's approximate departure time is $\exp(q\log(10^5)/65535)$, the last check within $2L_0$ of the other pair's center of mass. This can precede a positive escape test by many time units. The survey combined multiple numerical precisions. Its classifications are numerical evidence.
- The browser integrates each selected start twice with independent adaptive DOP853 controllers and switching Levi-Civita regularization at tolerances $10^{-12}$ and $10^{-13}$. We do not evolve variational equations. The motion shown uses the tighter solve with adaptive midpoint subdivision and interpolation between drawing samples.
- Hover pauses the two solvers at $t=80$ or 6,000 accepted steps per solver, whichever comes first. Pinning resumes those same controllers in the worker. The worker checks for a new selection between batches. A pinned orbit continues to an agreed escape, loss of agreement, solver failure or the storage budget of 120,000 drawing samples or 100,000 comparison samples. The browser identifies these outcomes separately.
- Every 0.1 units of physical time, compare the six Cartesian position components. At check $k$, use $d_k=\max_i |q^{(1)}_i-q^{(2)}_i|/\min(L_0,L_k)$, where $L_k$ is the current longest side in the tighter solution. The cap prevents a long excursion from hiding positional drift. If $d_k>10^{-3}$ the recording ends at the preceding agreement check. A step crossing this boundary is clipped with dense output.
- The bodies lose saturation as the running maximum of $d_k$ grows from $10^{-8}$ to $10^{-3}$ on a log scale. At loss of agreement they fade out in place. Scrubbing back restores their earlier color. The comparison measures numerical disagreement at sampled times. The runs share initial data, equations and algorithm, so they may share errors. Neither color nor agreement certifies accuracy.
- For a candidate escape both runs must agree at a check. The third body must be receding, at least $5L_0$ away from the pair center and at least ten times the pair separation away. Its outer two-body energy must be positive and the inner pair energy negative. This is the snapshot diagnostic in `choreographies/slop/escape-sphere.ts`. It cannot certify a final escape. The preview never revises an archived result.
- **Refine here** opens a separate square in normalized disk coordinates with pitch $1/4096$. A worker visits nested 9, 17 and 33 point grids per axis. Within a level it prioritizes interfaces between outcomes, then nearby cells. It computes every valid point, since agreeing coarse neighbors can conceal structure. The local map reports the short browser test only. A gray cell may signify divergence, a numerical limit or no decision. Returning to the atlas cancels unfinished work and discards the local grid.

## Lessons for the library

The [atlas](../../demos/falling-triangles/atlas.ts) has three independent jobs. Projecting archived samples, solving the selected orbit and refining a region have different lifetimes. Moving the pointer replaces the queued preview. Changing the palette keeps the dynamics and local grid. Zooming reprojects the archive at the new pixel centers. Only an explicit refinement launches many new integrations.

Keep a point's mathematical coordinates and body permutation separate from pixels. A selection should survive resizing, and a zoomed pixel must retain the same interpretation as the pointer above it. In a future parameter-space study, compare these choices before extracting a generic chart or worker API. The natural next tests are cancellation during a long solve, reuse of overlapping local surveys and exporting the exact sampled points with their precision and stopping rules.
