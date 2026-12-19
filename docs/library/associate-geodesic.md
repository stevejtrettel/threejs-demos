# Bending a geodesic

[Design](design.md) · [Study A](review/studies.md#A) · [Immersion formulas](first-study.md) · [Tests](../../test/kit/associate-geodesic.test.mjs)

Run `npm run dev` and open **associate-geodesic**. Move the bend slider while watching the chart and the solve count. Then select **Stretch ×1.4** and repeat. The vertical stretch is an experimental control. It generally takes the surface outside the minimal associate family.

## What the author shares

```ts
import { study } from './model.ts'

const run = study()
const first = run.current
const bent = run.update({angle: Math.PI/2})
console.assert(bent.shot === first.shot)
const next = run.update({angle: 0, dv: -.24})
const chartPoint = next.shot.curve.at(.6).point
const inSpace = next.lifted.evaluate(.6)
const oldProbe = first.probe(.6)
```

The [model](../../demos/associate-geodesic/model.ts) runs without a renderer. The author creates **one study per shared calculation** and passes the same answer to the [chart and surface views](../../demos/associate-geodesic/main.ts). Calling `study()` twice starts two independent calculations. Each update applies all its arguments together and explicitly runs any necessary solve before publishing. A failed solve leaves the last complete answer available. Reading a retained curve never starts a solve. The study keeps only its current answer. Keeping extra answers costs the space for their distinct recordings.

This example needs three different notions of change. A geodesic depends on the connection, launch and interval. A lift depends on that curve and an immersion. Sheet buffers depend on a sampling plan and the drawing technique. The author supplies the mathematical equivalence and the [drawing](../../demos/associate-geodesic/drawing.ts) tracks the displayed answer independently. These decisions are local. They require no universal test for equality of two functions. Two separate updates can still pay for an intermediate solve even when the browser combines both renders.

## Which bends are isometric?

Keep the cut $[-π,π]×[-1.5,1.5]$ throughout. The catenoid's boundary meridians occupy the same position in space. Their chart coordinates remain distinct. With $X_θ=\cos θ\,C+\sin θ\,D$ the conjugate relations $D_u=C_v$ and $D_v=-C_u$ rotate the ordered tangent pair. Its Gram matrix is $cI$ for $c=\cosh^2 v$. The oriented normal stays fixed at each chart point.

Now scale the ambient vertical coordinate by $a$. Write $d=(\sin θ,\cos θ)^T$ and $δ=a^2-1$. Since the original height is $u\sin θ+v\cos θ$, the new metric is

$$
g=cI+δdd^T=\begin{pmatrix} E&F\\F&G\end{pmatrix},\qquad \det g=c(c+δ).
$$

The extra term is constant in chart coordinates. The three first-kind Christoffel covectors are still $(0,-h),(h,0),(0,h)$ with $h=\sinh v\cosh v$. Raising their indices uses the **new** inverse metric. Thus the connection generally changes when bending a stretched sheet. The normal transforms by the normalized inverse transpose. The waist $v=0$ has $h=0$ and stays geodesic for every setting. Testing only the waist would miss incorrect reuse.

## A common interior time interval

Launch at $(-1.5,0)$ with chart velocity $(3,b)$, $|b|≤0.32$, on $0≤t≤1$. We allow $1≤a≤1.4$ and $0≤θ≤π/2$. Let $Q$ be squared speed and $p=E u'+F v'$ the momentum for the cyclic coordinate. Both are constant. With $k=\sqrt{9+0.32^2}$ we have $Q≤a^2k^2$ and

$$
(v')^2=\frac{QE-p^2}{\det g}
=\frac{Q\sinh^2 v + a^2 b^2}{c(c+δ)}
≤ k^2 v^2 + b^2.
$$

Here $c+δ≥a^2$ and $|\tanh v|≤|v|$. Comparison gives $|v|≤0.32\sinh(k)/k<1.081$. Since $g≥I$, both coordinate speeds are bounded by $1.4k$. Also $p≥3-0.48(0.32)$ and $|F|≤0.48$, so $u'=(p-Fv')/E>0$. Thus $-1.5≤u<2.724$. These bounds concern the exact curve. The integrator checks its own evaluation points, including intermediate stages. The regression grid exercises 117 launches with both signs of $b$.

## Numerical evidence

Run `node demos/associate-geodesic/check.mjs` with Node 26.13.1 or another compatible TypeScript runtime. The [script](../../demos/associate-geodesic/check.mjs) computes speed and cyclic momentum from the ambient tangent pair independently of the connection. Float64 DOP853 uses relative tolerance $10^{-12}$, absolute tolerance $10^{-13}$ and maximum step 0.1. Repeat with both tolerances divided by ten and maximum step 0.05.

For $b=0.26$, at 0°, 30° and 90° and both height settings, the largest chart separation from the refined run over 101 times was $4.98×10^{-12}$. Maximum speed and momentum drifts were below $4×10^{-12}$ and $3×10^{-12}$. The wider regression grid allows $10^{-10}$ in momentum and $2×10^{-10}$ in squared speed, leaving room for the speed factor and dense interpolation. These are empirical checks. Reusing the original recording at 30° and 1.4× height gives **0.289** speed drift and **0.260** momentum drift.

## Observed work per edit

Start with both views current and render once per edit. The initial 160 × 80 cells use two sets of 161 × 81 samples. The tube uses 128 segments. The browser counters measure Three r187 backend calls for creating and updating the two position attributes. They exclude normals, uniforms, indices, marker transforms and driver activity. Sheet replacements count whole geometries. The tests also inspect attribute identity, versions, contents and disposal.

| Edit | Solves | Sheet point evaluations | Position uploads, sheet / tube | Sheet replacements |
| --- | ---: | ---: | ---: | ---: |
| Bend at natural height | 0 | 0 | 1 / 1 | 0 |
| Launch velocity | 1 | 0 | 0 / 1 | 0 |
| Bend and velocity together | 1 | 0 | 1 / 1 | 0 |
| Palette | 0 | 0 | 0 / 0 | 0 |
| Probe time | 0 | 0 | 0 / 0 | 0 |
| Change to 48 × 24 cells | 0 | 2,450 | 1 / 0 | 1 |
| Stretch at fixed angle | 1 | 0 | 0 / 1 | 0 |
| Bend while stretched | 1 | 0 | 1 / 1 | 0 |

The [shared sheet](../../demos/associate-family/moving-sheet.ts) blends two Float32 position arrays in place. A bend still writes every sheet vertex and resamples the lifted tube. The vertical stretch uses the sheet's model matrix. The drawing keeps the tube radius fixed in world units. A probe reads one chart state and evaluates the immersion and oriented normal there. Three's dynamic usage hint sends unchanged buffers again on this renderer, so position updates use explicit version changes. The upload observer wraps two backend methods on this renderer instance and should be checked again on a Three upgrade.
