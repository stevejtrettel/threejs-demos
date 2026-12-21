# Area of a stable norm ball

[Design](design.md) · [Model](../../demos/stable-area/model.ts) · [Marked fan](../../demos/stable-area/fan.ts) · [Regression tests](../../test/kit/stable-area.test.mjs)

Run `npm run dev` and open **stable-area**. At the symmetric point compare cutoffs 1 and 2. The second partial changes sign. Move to 8 to see the small gap in area estimates. At 10 the calculation keeps the inner polygon and withholds the outer estimate. Moving either chart slider changes the marked hyperbolic structure of a once-punctured torus.

## One finite calculation

```ts
import { prepare, solve, requireComplete } from 'kit/math/problems'
import { jet } from 'kit/math/functions'
import { stableNormBalls, markedFan } from './demos/stable-area/model.ts'

const family = stableNormBalls()
const B = prepare(family, markedFan(8))
const p = [0, 0] as const
const ball = requireComplete(solve(family.at(p), B))
const { polygon, caps, areaEstimate, report } = ball
const aa = jet(B.innerArea, p, 2).partial(2, 0)[0]
```

The study fixes the marking $x\leftrightarrow(1,0)$, $y\leftrightarrow(0,1)$, $z\leftrightarrow(1,1)$. Make one family and share it across prepared cutoffs. Each preparation fixes the combinatorics. The polygon, lengths, supports and numerical evidence come from one solve. A jet explicitly differentiates the finite inner area with this same fan. The [comparison](../../demos/stable-area/study.ts) computes both at each of ten cutoffs and retains the results. Selecting a different row costs no solve.

**Save calculation** writes JSON with the selected polygon in homology coordinates, support data, marking, cutoff, chart point, recovered root, correction diagnostics, area estimates and three second partials. The figure uses a determinant-one change of basis $(p,q)\mapsto(c(p-q/2),q/c)$ with $c=\sqrt{2/\sqrt3}$ for a regular hexagon at the symmetric point. Saved vertices are in the original basis.

## Which function does the jet describe?

Write $h=3+s$, $u=a/\sqrt2$, $v=b/\sqrt6$ and let

$$
(x,y,z)=(h+u+v,h-u+v,h-2v).
$$

The Markoff equation $xyz=x^2+y^2+z^2$ becomes

$$
F=s(s+3)^2-\tfrac12(s+5)(a^2+b^2)+b(3a^2-b^2)/(3\sqrt6)=0.
$$

The [implicit chart](../../kit/math/continuation/README.md) starts at $(s,a,b)=(0,0,0)$ with drivers $(a,b)$. For $|s|,|a|,|b|\le1/4$, $F_s=3(s+1)(s+3)-(a^2+b^2)/2>6$. The endpoints in $s$ have opposite signs throughout the parameter box. The solve checks the branch, residual and correction with absolute tolerance $10^{-14}$ and rank tolerance $10^{-12}$.

Keep the primitive classes satisfying $p^2-pq+q^2\le N^2$. For each Farey gap $(U,V)$ the marked mediant trace is $t_{U+V}=t_U t_V-t_{U-V}$. The opposite trace matters because the desired root can be the smaller one. Write $\ell_U=2\operatorname{acosh}(t_U/2)$. The polygon has vertices $\pm U/\ell_U$. Consecutive classes have determinant one. Pairing antipodal edges in the shoelace formula gives

$$
A_N(a,b)=\sum_{\text{half fan}}\frac{1}{\ell_U\ell_V}.
$$

The graph differentiates this scalar through the implicit chart at fixed $N$. There is no claim about interchanging differentiation and the limit in $N$.

## When support estimates fail

In the $(U,V)$ basis the two supporting lines have rows $(l,r-d_l)$ and $(l-d_r,r)$ with $l=\ell_U$, $r=\ell_V$. With $x=t_U$, $y=t_V$, $z=t_{U+V}$ and $s_x=\sqrt{x^2-4}$, the first support difference is

$$
d_l=r-2\log((z-2y/(x+s_x))/s_x).
$$

Interchange endpoints for $d_r$. The intersection is $(d_l U+d_r V)/D$ where $D=l d_l+r d_r-d_l d_r$. The antipodal pair adds $d_l d_r/(lrD)$ to the area estimate. Tests also measure the area of the full outline with these intersections inserted.

Subtraction can lose nearly all significant digits. The study requires $d_l>32\epsilon r$, $d_r>32\epsilon l$, positive determinant and finite positive cap area, using Float64 machine epsilon. The factor 32 is a heuristic. A rigorous bound would require validated arithmetic and a geometric containment argument. If any pair fails, the result omits the outer estimate on export. Orange ticks identify those pairs. The finite polygon remains a complete result. All estimates carry `certified: false`.

## Checks and measurements

Run `node demos/stable-area/check.mjs` on a TypeScript-capable Node runtime. At $(0,0)$ on Node 26.13.1 the comparison gives

| N | Vertices | Inner area | Outer estimate | Unresolved pairs | $\partial_a^2 A_N$ |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 6 | 0.80970848479 | 0.89700106501 | 0 | −0.092722018 |
| 2 | 12 | 0.88416831062 | 0.89203927819 | 0 | +0.002902638 |
| 4 | 36 | 0.89171791713 | 0.89180438692 | 0 | +0.025061724 |
| 8 | 144 | 0.89180315680 | 0.89180316609 | 0 | +0.025626116 |
| 9 | 180 | 0.89180316502 | withheld | 6 | +0.025626283 |
| 10 | 228 | 0.89180316588 | withheld | 30 | +0.025626305 |

The [independent calculation](../../demos/stable-area/reference.mjs) bisects the unexpanded cubic, enumerates a Euclidean superset of primitive slopes, filters and sorts them, then measures a new polygon by shoelace. It uses a five-point centered second difference. Across cutoffs 1–10 at $(0,0)$ and $(0.12,-0.07)$ the maximum absolute discrepancies were $3.67\times10^{-10}$ at step 0.01 and $1.18\times10^{-10}$ at 0.005. The regression tolerance $2\times10^{-9}$ allows for subtraction error amplified by the inverse squared step. The [earlier path-series experiment](operators.md#stable-norm-and-the-limits-of-a-common-interface) provides another check and the rounded reference fixtures. Neither comparison validates the limiting area or its Hessian.
