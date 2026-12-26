# Hopf fibers

Open **hopf-links** in the gallery. Choose **Pair** and trace one circle as it passes through the disk bounded by the other. Choose **Ring** and drag the marked point up the sphere. Every circle grows relative to the central hole. The drawing rescales to keep the family in view. **Wave** varies the latitude with longitude.

Select a strand or a point to follow the same fiber in both views. Play turns the base around its polar axis. Orbiting the sculpture changes only the view. Use the arrow keys on the sphere to select adjacent points or change latitude. **H** hides the controls and **R** resets the drawing.

Press **C** or choose **Display → Shading** to compare **Realistic** and **Cartoon**. The current view, selection and palette carry over. A link ending in `?shading=cartoon` opens directly in Cartoon.

Press **G** to add a subtle [parameter grid](../../kit/guides.md#draw-a-grid-on-a-tube) in either finish. Adjust **Display → Tube grid** to change its strength. The 60 divisions along each circle mark equal projected central angles. The eight around each cross-section follow the transported frame. The cells stretch with the taper.

## What can another illustration use?

- [`hopfCircle`](../../kit/math/lie/hopf-circle.ts) returns a regular `kit/math` space curve with the geometry of its circle and the differential scale of the projection. [Draw one fiber](../../kit/guides.md#draw-a-hopf-fiber) with a few lines of code.
- [`tube`](../../kit/three/tube.ts) sweeps a constant or varying radius around any regular sampled curve. The same buffers serve successive curves. A closed tube distributes residual frame twist over the loop.
- The light and dark [palettes](../../demos/_shared/studies/palettes.ts) already serve several studies.
- [`cartoon`](../../kit/three/cartoon.ts) is a TSL material for any smooth mesh with normals. It uses a camera-relative light, three bands of color and a fine silhouette.

The [sphere picker](../../demos/hopf-links/globe.ts), [family](../../demos/hopf-links/model.ts), [material and occlusion](../../demos/hopf-links/sculpture.ts) and [table shadow](../../demos/hopf-links/shadow.ts) are local experiments. The picker assumes a marked family with a common longitude shift. The occlusion estimate uses distances to neighboring circles. The soft floor shadow uses projected centerline samples. Three.js handles directional self-shadowing and studio image lighting.

## From phase to angle

Use the identity window of [HopfChart](../../src/math/hopf/HopfChart.ts). Write $\theta$ for longitude, $\lambda$ for latitude, $\phi=\lambda+\pi/2$, $a=\cos(\phi/2)$ and $b=\sin(\phi/2)$. Then

$$
(z_1,z_2)=(b e^{iq},a e^{i(q-\theta)}),\qquad q=t+\theta.
$$

The Hopf map $(2\operatorname{Re}(z_1\bar z_2),2\operatorname{Im}(z_1\bar z_2), |z_1|^2-|z_2|^2)$ gives the requested point on the unit sphere, independent of phase. Project by

$$
P=\frac{(\operatorname{Re}z_2,-\operatorname{Re}z_1,\operatorname{Im}z_2)}{1+\operatorname{Im}z_1}.
$$

The pole $(-i,0)$ belongs to the north fiber. That fiber becomes the $y$ axis. The south fiber becomes the unit circle in the $xz$ plane and we fix its otherwise arbitrary longitude at zero.

With $e_1=(a\cos\theta,-b,-a\sin\theta)$ and $e_2=(\sin\theta,0,\cos\theta)$, substitution gives

$$
P=\frac{\cos q\,e_1+a\sin q\,e_2}{1+b\sin q}
=\frac{-\sin u\,e_1+(\cos u-b)e_2}{a},\qquad
u=\operatorname{atan2}(-a\cos q,\sin q+b)\pmod{2\pi}.
$$

Thus the center is $-b e_2/a$, the oriented axis is $e_1\times e_2$, and the radius is $1/a$. Uniform steps in $u$ give equal arcs in the drawing. The differential magnification is $m=(1+|P|^2)/2=(1-b\cos u)/a^2$. A longitude shift rotates both basis vectors rigidly around $y$, so playback reuses the mesh.

## Why the circles link

Take the two equatorial points of longitude $0$ and $\pi$. The first circle meets the second's plane on the $z$ axis at $-1\pm\sqrt{2}$. Exactly one of those points lies inside the disk centered at $z=1$ of radius $\sqrt{2}$. The crossing is transverse. Its sign is negative with the orientation above. Any ordered pair of distinct points away from the north pole can move to this pair while staying distinct and avoiding the pole. Their fibers remain disjoint throughout, preserving linking number.

## How thick can we draw them?

The taper is a drawing choice. The radius is $w m$ where $w=\min(0.091,0.178\delta)$ and $\delta$ is the angular distance to the nearest marked point on the base. Two base points at distance $d$ have fibers at distance $d/2$ in the unit three-sphere. Indeed the squared absolute Hermitian inner product of two unit lifts is $(1+\cos d)/2$, and varying phase maximizes the real part at its modulus.

The [clearance test](../../test/kit/hopf.test.mjs) checks that every triangle lifts to within angular distance $\delta/4$ of its own fiber. These open neighborhoods are pairwise disjoint. The argument uses the following bounds.

1. Over one parameter step $h$, a point of a triangle differs from the exact centerline at the interpolated parameter by at most $wm+E$. The linear interpolation errors for center and radius contribute at most $(1/a+wb/a^2)h^2/8$ to $E$, by bounding their second derivatives. The test adds a float32 rounding allowance.
2. For $m\in[L,H]$ let $W=w+E/L$. A displacement of at most $Wm$ at $P$ lifts to a chord of length at most $W/(1-W\sqrt{H/2})$. This follows from the inverse projection chord formula $2|P-Q|/(\sqrt{1+|P|^2}\sqrt{1+|Q|^2})$ and the reverse triangle inequality on $(1,Q)$.
3. Require this bound to be smaller than $2\sin(w/(8\cdot0.178))\leq 2\sin(\delta/8)$. The bound is convex in $w$ and the threshold is concave, so it suffices to check both endpoints of the width interval. The smallest possible separation follows from longitude spacing and the maximum absolute latitude. Splitting the magnification interval at 8 keeps the estimates tight.

This argument depends on the demo's limits and sampling. Arbitrary radius functions on arbitrary curves can self-intersect.

## Reproduce the checks

Run `npm run test:kit` for inverse projection, signed disk crossings, both hemispheres of the picker, taper, seam and clearance checks. Run the independent [phase comparison](../../scripts/validate-hopf-kit.ts) against the original chart with

```sh
node --import ./scripts/reg-alias.mjs scripts/validate-hopf-kit.ts
```
