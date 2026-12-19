# First illustration · A circle becomes a straight line

[Proposal](README.md) / Art direction, mathematics and acceptance criteria

## Working comparison

The companion study [Bending a geodesic](associate-geodesic.md) lets the launch vary away from the waist and checks which calculations survive a bend.

Run `npm run dev` and open **unwind** for the matte WebGPU version. The original **associate-family** remains in the gallery for the lighting comparison. Start at 45° in Iris, then select Catenoid and press Play for the full six-second motion. Drag to orbit, pinch or scroll to zoom, and press H for a clean view or R to reset. Display offers the chord and a movable normal. Drag on the sheet to choose coordinates, or focus the canvas and use the arrow keys with the normal enabled.

The [model](../../demos/unwind/model.ts) lifts a fixed chart curve. The [drawing](../../demos/unwind/drawing.ts) samples the two endpoint surfaces once and blends their positions in place. This shortcut relies on the linear combination below and the invariant normal field. For a different family, verify both identities before reusing it. The grid follows chart coordinates. Both studies use the same [approximate visibility calculation](../../demos/associate-family/visibility.ts). The new version uses matte pigments, a lighter reverse side and a dashed trace behind folds. The normal is drawn over both sides so its positive direction stays visible.

Run `node scripts/validate-associate.ts` for the differential checks and `npm run test:kit` for the [moving mesh and probe](../../test/kit/unwind.test.mjs). Updates are local to the demo. Shared parameter propagation, saved views and film export remain open.

## The question

**Can a circle straighten out without stretching the surface it sits on?**

Start with the waist of a catenoid. Cut the surface along a meridian. As the two edges part, the waist uncoils into a straight segment on a helicoid. Its endpoints move apart while its length stays fixed. The cut is the key to the picture.

The same scene should produce a still or an animation with the controls hidden.

## Three frames to design before implementing the UI

| $0°$ · Catenoid | $45°$ · Associate surface | $90°$ · Helicoid |
| --- | --- | --- |
| A single warm ring around a cool waist. A fine meridian shows where the cut lies. | The cut opens. The ring rises into a helix. The two marked ends are now visibly distinct. | The marked curve becomes the straight axis. Rulings make the twist of the sheet legible. |
| Endpoint distance $0$ | Endpoint distance $\sqrt{2}\,\pi$ | Endpoint distance $2\pi$ |
| Curve length $2\pi$ | Curve length $2\pi$ | Curve length $2\pi$ |

**Composition.** Start from the paper palette in [the relativity demos](../../demos/_shared/theme.ts). Use a quiet matte teal sheet, a fine coordinate net, and a vermilion tube with small endpoint markers. Let the sheet be double-sided. Use light to separate overlapping parts. Check the same composition under a dark, reflective studio look. Choose one oblique camera that keeps the cut in view and the endpoints inside the frame throughout. Avoid an automatic zoom that makes length comparisons misleading.

**Interaction.** Put play, a scrubber with exact endpoints and the current angle along one edge. Drag the background to orbit. Make the cut visible even at the start, where the two boundaries coincide. A small optional readout compares arc length with endpoint distance. A second disclosure reveals a draggable point and normal. Keep the point fixed in parameter coordinates during deformation. Add a flat domain view only if it clarifies what is being held fixed.

**Motion.** Start paused. A single play moves to the other endpoint with a gentle start and finish. The viewer can reverse, scrub precisely, pause or reset. A still export uses the selected angle and view. A film uses the same angle function sampled at exact frame times.

## Why this is an unusually good first test

Let $u\in[-\pi,\pi]$, $v\in[-1.5,1.5]$, and $0\leq\theta\leq\pi/2$. Use $z$ as height and define

$$
\begin{aligned}
C(u,v)&=(\cosh v\cos u,\;\cosh v\sin u,\;v),\\
D(u,v)&=(\sinh v\sin u,\;-\sinh v\cos u,\;u),\\
X_\theta(u,v)&=\cos\theta\,C(u,v)+\sin\theta\,D(u,v).
\end{aligned}
$$

Here $D_u=C_v$ and $D_v=-C_u$. Thus the pair of tangent vectors rotates within its own plane. In particular

$$
g_\theta=\cosh^2 v\,(du^2+dv^2),\qquad
(X_\theta)_u\times(X_\theta)_v=C_u\times C_v.
$$

The **metric and oriented normal at every fixed parameter pair are independent of the slider**. This gives a cheap reference against which to check numerical derivatives, winding and shading. The coordinate functions also satisfy $X_{uu}+X_{vv}=0$. With the conformal metric above, the mean curvature vanishes.

At $v=0$ the marked curve is

$$
\gamma_\theta(u)=(\cos\theta\cos u,\;\cos\theta\sin u,\;u\sin\theta).
$$

Its speed is one and its acceleration is normal to the surface, so it is a unit-speed geodesic throughout. Its endpoints differ by $(0,0,2\pi\sin\theta)$. This explains both rows of measurements above.

Keep the parameter rectangle **cut throughout**. The sides at $u=\pm\pi$ coincide only at the catenoid. Welding them would draw a spurious curtain as soon as the angle changes. Coincident endpoints alone tell us nothing about which edges the author intends to identify.

## Proposed authoring test

Use the [object-owned angle and lifted curve](foundations.md#give-the-family-its-angle) as the authoring test. A numerical script should be able to set the angle and evaluate the geodesic before a studio exists. A second view should be able to subscribe to the same family with a different camera.

## Checks before calling the study complete

- Compare analytic and independently differenced tangents, metric, normals and mean curvature at the endpoints of the deformation and several interior angles. Keep centered differences away from the chart boundary. Check convergence as the step shrinks.
- Numerically measure the marked curve against $2\pi$. Test chord-length convergence under refinement. Distinguish that approximation from the exact length displayed in the UI. Check endpoint distance separately.
- Inspect the cut at $0°$, just above $0°$, halfway and at $90°$. No connecting triangles, doubled line, sudden frame flip or normal seam. Permit genuine self-intersections of the immersed patch.
- Drag a probe, scrub the angle and orbit in succession. Its parameter pair survives. The normal arrow translates without rotating in world coordinates. The camera never triggers a resample.
- Compare the three frames above at phone, article and desktop sizes, with controls hidden and visible. Record one deterministic clip. Verify the same state can later produce a faithful traced still.

The first study passes when a viewer can see **what changed and what stayed fixed**, and an author can reuse the sheet, curve, probe and scrubber for an unrelated example.
