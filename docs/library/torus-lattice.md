# Recovering a torus lattice

[Viewer](../../demos/torus-lattice/main.ts) · [Harmonic forms](../../demos/torus-lattice/periods.ts) · [Examples](../../demos/torus-lattice/examples.ts) · [Tests](../../test/kit/torus-lattice.test.mjs)

The input to the solve is an oriented connected triangle mesh of genus one. Only the vertex positions and triangle indices enter. The same code sees a ring torus, two stereographic images of Hopf tori, and a twisted level set triangulated by surface continuation.

## From edges to periods

Build a primal spanning tree and a dual spanning tree avoiding those primal edges. Euler characteristic zero leaves two unused edges. Set the cochain to zero on the primal tree, one on one unused edge and zero on the other. Work from the leaves of the dual tree to its root. Each leaf equation determines one edge value by requiring the oriented sum around the triangle to vanish. The last equation follows by cancellation. Reverse half-edges carry opposite values. Repeat for the second generator.

For each closed integer cochain z, minimize the cotangent energy of z + dx. The resulting linear system has the usual stiffness matrix and a load determined by the weighted outgoing edge sums of z. A single pin removes constant freedom. Adding dx preserves every period by telescoping. The cochains have unit periods on their corresponding fundamental cycles because they vanish on the primal tree before projection.

The solver measures triangle closure, weighted divergence and the signed total area of the map to the unit coordinate square modulo integer translations. Require absolute degree one and orient the pair positively. The squared norms A and C and cross term B of the harmonic forms define the Gram matrix G. If the complex coordinate is u + τv with τ = x + iy, the energy per target area is

    (A + 2Bx + C(x² + y²)) / (2y).

Its minimum is √det G at τ = (−B + i√det G)/C. The excess over one measures integrated distortion. It does not bound the worst triangle. Reduce by integer translation and negative reciprocal, carrying the corresponding integer coordinate changes along. At modular domain boundaries equivalent representatives can have very different displayed complex numbers.

Each triangle receives separate corner coordinates. Start with one vertex potential modulo one and integrate the two incident harmonic edge increments. Wrapping all three corners independently would tear the grid. Across adjacent faces, both endpoints of a common edge differ by the same integer translation. The shader evaluates the periodic pattern after interpolation. For primitive winding (p,q), draw the locus where p(v−v₀) − q(u−u₀) is an integer. Its lift is straight in the flat metric. The conformal factor generally changes geodesics.

## Benchmarks

For major radius R and tube radius r, integrate r/(R + r cos θ) around the meridian and reduce the rectangular lattice. For R = 0.9 and r = 0.38 this gives τ ≈ 2.14695558i. For the [Pinkall construction](boards-and-tori.md), independently use the phase of the horizontal lift and length of the spherical curve, then reduce the marked modulus. The Clifford reference is i.

| Resolution | Ring Im τ | Clifford Im τ | Pinkall wave τ | Implicit twist τ |
| --- | ---: | ---: | ---: | ---: |
| 16 | 2.161776 | 1.001709 | −0.170746 + 1.206198i | −0.156391 + 2.622978i |
| 32 | 2.150664 | 1.000417 | −0.184744 + 1.197869i | −0.166150 + 2.601052i |
| 64 | 2.147883 | 1.000104 | −0.188471 + 1.195668i | −0.168504 + 2.595890i |
| Reference | 2.146956 | 1 | −0.189740 + 1.194922i | Unknown |

The first three examples use 2n by n periodic samples. The implicit example uses continuation spacing 1.8/n. The reported accuracy concerns these meshes. Refinement changes the polyhedral metric, the triangulation and potentially the marking. The tests also permute vertices and faces, rescale the embedding and check degree and shared-edge translations. Higher genus would require a larger period system and different uniformization machinery.
