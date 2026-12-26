export const notes = `
<h2>What moves</h2>
<p>The color shows a solution of the wave equation on the surface,</p>
<div class="formula">u(x, t) = φ(x) cos(√λ t), &nbsp; −Δφ = λφ.</div>
<p>The surface itself does not move: u is a function on it. Where φ = 0 nothing ever happens, and
these are the nodal lines. All modes run on the same clock, so a low eigenvalue is seen as a slow swing.
With no circle and no plane φ is constant, λ = 0, and nothing swings.</p>
<h2>The surface</h2>
<p>Two unit spheres, with centers 3.1 apart, are joined by a cylinder. The two are blended so that the
curvature is continuous, and the blend shrinks with the neck. The surface has an axis of rotation, so its eigenfunctions are</p>
<div class="formula">φ = f(s) cos(mθ), &nbsp; −(r f′)′/r + m² f/r² = λ f,</div>
<p>where s is arc length along the profile and r the distance from the axis. The nodal lines are m planes
through the axis and the circles where f = 0. If m > 0 the eigenvalue is double, and sin(mθ) gives the
same picture, turned.</p>
<h2>A narrow neck</h2>
<p>Cutting the neck of radius ε in the middle leaves a curve of length 2πε between two halves of equal area. So
Cheeger's constant goes to zero with ε, and by Buser's inequality λ₁ does too. The function is nearly
constant on each bell and all its change is in the neck. This gives, with A the area of one half,</p>
<div class="formula">λ₁ ≈ 1 / (A R), &nbsp; R = ∫ ds / (2πr) from the middle of the neck into the bell.</div>
<p>The other eigenvalues go to those of two separate spheres, ℓ(ℓ + 1) = 0, 2, 6, 12, …, and to those of
the segment between the spheres with φ = 0 at its ends. The segment has length 1.1, so the first of these is
(π/1.1)² ≈ 8.16. The curve that ends between 6 and 12 is the vibration of the neck itself.</p>
`
