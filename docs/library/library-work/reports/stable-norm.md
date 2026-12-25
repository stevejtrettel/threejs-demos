# Stable norms: report

`kit/math/stable-norm/`, seven short files and a [README](../../../../kit/math/stable-norm/README.md). Tests in `test/kit/stable-norm.test.mjs`.

```ts
const torus = markedTorus([3, 15, 6])        // tr of (1,0), (0,1), (1,1)
const ball = normBall(torus, 4)
ball.inner.area                              // 0.8917179…
ball.outer?.area                             // 0.8918043…
ball.excess                                  // 8.647e-5
remark(torus, [1, 0], [2, 1]).traces         // [3, 3, 3]
jet(compose(innerArea(8), tracesFromSimplex), [1/3, 1/3], 2)
```

## The two ideas

**Store the shortest curves, with the marking as integers.** The old error came from reading a marked trace off two others. The shortest three curves and a + b, a − b leave no such choice: in their fan u + v is always at least as long as u − v. The descent uses t(a−b) = (t(a)² + t(b)²)/t(a+b), which cancels nothing. The larger root was right all along for reduced markings, which is why the demos near (3,3,3) looked correct.

**Do not subtract to find a cap.** The study's support deficits were differences of nearly equal lengths, so it withheld its outer estimate from cutoff 9. With m = t(u+v) − ρ/σ − σ/ρ the Markoff equation gives them as 2 log(1 + 4/(m(m + (ρ − 1/ρ)/σ))). Every term is positive. The case with no outer estimate remains, for traces beyond about 10¹⁶⁰.

## Why the old code was as it was

`_shared/markoff.ts` is a small engine for pictures near the hexagonal torus: seeds, Vieta steps, a Euclidean cutoff. `stableNormUpper.ts` glued caps to it so that any cutoff gives an outer polygon. `stable-area` fixed the slopes so the area could be differentiated, used p² − pq + q² because it treats the three seeds alike, and refused to call a Float64 number a bound. I kept the last three decisions. Its implicit chart covers |a|, |b| ≤ 1/4. Simplex coordinates α = x/yz, β = y/xz are explicit and cover all of Teichmüller space.

**The second design.** I first planned to pass a trace triple and a list of slopes to every function, as both old versions do. It is more flexible, but the marking then lives in the caller's head, a bad one loses digits, and the cutoff means something different in each. A torus that owns its marking removes all three.

## How I know

- Traces against products of explicit matrices, for (3,3,3), (3,6,3), (3,15,6) and 30 random tori.
- Areas and excess against a 200-digit calculation that shares no code with the kit and finds the caps by direct subtraction (`test/kit/stable-norm-reference.py`). Largest relative errors: 3 × 10⁻¹⁵ in area for two ordinary tori, 3 × 10⁻¹⁴ with shortest trace 2.003, about 10⁻¹³ in excess.
- At cutoff 8 on the hexagonal torus, all printed digits of the certified values in the `stable-norm` project.
- Containment of far curves between the polygons at cutoffs 1, 2 and 3, for 25 random markings and the listed triples. Areas unchanged under 60 random markings to 10⁻¹⁴.
- Derivatives against differences, and the Hessian 0.0256261156696509 in the `stable-area` chart.
- All 490 existing kit tests pass unchanged with these 17, and `npm run check:kit` passes.
- Two deliberate breaks, no descent and a wrong constant in the cap, were both caught.

- A fresh subagent with only the README solved four problems on the square torus and one other. It found the square torus to be a saddle of the area, as in the pictures. Its complaints about undefined signatures, ties and the crease are fixed.

## Demos

`demos/norm-ball-bracket` rebuilds `norm-ball-estimates`. `demos/stable-norm-landscape` rebuilds `stable-norm-graph` on `kit/three`, computed as it loads in place of a stored table. Both checked in a browser at desktop and phone sizes. The originals are untouched.

The cutoff now counts from the shortest curves, so a polygon at cutoff 2 differs from the old one with p² + q² ≤ 4. Its vertices jump when the pointer crosses a line where the shortest curves change. The area does not.

## Left out

- **Certified numbers.** That needs interval arithmetic. The words "bound" and "contains" are kept for the exact polygons.
- Bounds on derivatives of the true area, and the norm of a real direction.
- Support lines as covectors. `markoff-support-line` and `markoff-support-bracket` draw them. They can be read from a corner and the next vertex of `outer`.

## Changes wanted elsewhere

- Move the demos that import `_shared/{markoff,stableNorm,stableNormUpper}` over, then delete those files. `stable-area` could take its fan from here and stop withholding at 9 and 10.
- `docs/notes/stable-norm-extremal-supports.md` could gain the formula without cancellation.
- `kit/math/functions` has no `log1p`, so the outer area is not offered as a differentiable formula.

## For Steve

1. Is the cutoff counted from the shortest curves what you want in pictures? The alternative keeps the vertices fixed as the torus moves, with a looser bracket away from the reduced region.
2. The formula for the caps may be worth a line in the `stable-norm` project. It is its identity for a + b − c, applied to the support deficits.
