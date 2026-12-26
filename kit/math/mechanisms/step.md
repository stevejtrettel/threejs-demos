# Why a step can be trusted

`move` in [pose.ts](pose.ts) goes from one pose to another. When `canMove` says yes, the two are joined by poses, and none of them is singular. So a drag or a motion cannot jump to another branch.

This is proved below in exact arithmetic. The program evaluates the test in ordinary floating point, without interval bounds.

**Setting.** Let q be a regular pose, W the kinetic metric and |x|² = xᵀWx. The equations c of the bars are quadratic. With J the derivative at q, and B the constant second derivative,

    c(q + y) = Jy + ½ B(y, y),        J(q + y) = J + B(y, ·).

Put A = JW⁻¹Jᵀ and R = W⁻¹JᵀA⁻¹. Then JR = 1 and |Rb|² = bᵀA⁻¹b. Let N be the image of R. Let σ be at most the square root of the least eigenvalue of A. The program uses 1/√tr(A⁻¹). Then |Rb| ≤ |b|/σ.

**Three numbers.**

- `bend` satisfies |B(x, y)| ≤ bend |x||y| for all x and y. It depends only on the lengths and masses.
- `turn` = √tr(A⁻¹ B(x, ·) W⁻¹ B(x, ·)ᵀ) bounds the size of y ↦ R B(x, y).
- `correction` = ½|R B(x, x)| is the length of the first correction.

**Claim.** Let Jx = 0, with turn < 1 and (1 − turn)² ≥ 4 · correction · bend/σ. Then for each s in [0, 1] there is exactly one ν(s) in N with

    |ν(s)| ≤ ρ = (1 − turn)σ/(2 bend)    and    c(q + sx + ν(s)) = 0.

It depends continuously on s, and J has full rank at all these poses.

_Proof._ Apply R. The equation becomes ν = Φ(ν), where Φ(ν) = −½ R B(sx + ν, sx + ν). For |ν| ≤ ρ the derivative of Φ has size at most

    κ = turn + bend ρ/σ = (1 + turn)/2 < 1.

Also |Φ(0)| = s² · correction ≤ (1 − turn)²σ/(4 bend) = (1 − κ)ρ. So Φ maps the ball of radius ρ to itself and contracts it by κ, the same for every s. It has one fixed point there, continuous in s, and ν(0) = 0. At that pose, R J(q + sx + ν) restricted to N is the identity plus a map of size at most κ. It is invertible, so J there is onto. ∎

The program finds ν(1) by iterating Φ, which needs no new factorization. It asks for turn < ½, so that the iteration settles quickly.

**What this does not say**

- The true motion between the two poses is another curve with nearly the same end. Nothing checks that curve.
- With redundant bars, as in Bricard's octahedron, the claim is about the independent bars in use. The others are only measured at the end of each step.
- Where an event stops a run, the pose comes from the cubic between two steps and
  Newton's method. It is close to the path, but this test is not applied to it.
- Bars pass through each other.
