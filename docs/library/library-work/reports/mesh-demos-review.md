**Merge.** The eigenvalues, contractions and harmonic forms were right wherever I could check them independently. What broke was at the ends: many modes on a small mesh, a time step far too long, and a conserved field on a surface with no area left. All three are fixed on `review-modes`.

[The report under review](mesh-demos.md) · [Mesh guide](../../../../kit/mesh/README.md)

## Attacks that worked

Each fix has its own commit, with a test that failed before.

| Attack | What happened | Now |
| --- | --- | --- |
| Ask for 60 modes with 162 vertices | The run failed after 60 steps. Once the search space filled up, rounding let the constants back in as an eigenvalue 0 | Works. Every vector is projected as it joins the basis |
| Ask for 3 modes of an octahedron, or 150 with 162 vertices | Refused, though they exist | Works up to all of them |
| One mean curvature step of time 1 on the unit sphere, which is gone at 1/4 | A sphere of radius 0.13, inside out, reported as complete | Fails with "time step too large" |
| Contract and move until a closed surface is almost flat, with a conserved field | The area left was rounding, about 10⁻¹⁵. Values grew to 10¹⁵ and later the integral was wrong by a third | Refused, like exactly zero area before |

The first review made the zero-area check. It tested for exactly zero, and rounding gets past that.

One old check changed: asking for 150 modes with 162 vertices no longer throws, so the test now asks for 162.

## Attacks that failed

- **Missed or repeated eigenvalues.** I built the matrices separately and found all their eigenvalues by another method. On 400 random meshes, with one to three pieces, random stretching and noise, and either boundary, 387 runs agreed to 10⁻⁶, with functions orthonormal to 10⁻⁹. The other 13 asked for more than exist and were refused. Eight equal spheres in one mesh, where each eigenvalue repeats 24 or 40 times, also agree. So do three nearly equal spheres, a needle, a pancake, a dumbbell, sizes 10⁻⁶⁰ and 10⁶⁰, and pieces 30,000 times apart in size.
- **Long mixes of edits.** 48 runs of 1,200 random steps on eight surfaces made 8,105 flips, 10,095 splits, 8,722 contractions and 8,807 moves. I compared them with a plain list of triangles. Triangles, positions, Euler characteristic, boundary loops and links agree. `contractible` gave the same answer as a direct check of the result every time, 12,720 of them refusals. Integrals hold to about 10⁻¹⁵, or 10⁻⁹ at 10⁶ from the origin.
- **Harmonic forms.** I built closed forms from a spanning tree and its dual. There are 2 on a torus and 4 at genus two. They come out closed to 10⁻¹⁵, co-closed to 10⁻⁹, with periods right to 10⁻¹⁵. A harmonic form goes back in unchanged to 10⁻¹¹, and the form of a function gives nearly zero. On an annulus the energy is 1.3% from log 2 / 2π.
- **Shrinking spheres.** At time 0.1 the radius is 0.77461 against 0.77460 after 40 steps, and the same at sizes 10⁻⁴⁰ and 10⁴⁰.
- **Values per triangle.** They stay right after new values, a new size, a new mesh, and five kinds of refused input. Resizing frees the old buffer.
- **Deliberate errors.** Of 15, four passed the tests at first. A new check of boundary loops catches two, and `ddg.test` catches a third. The last only makes a solve slower.

## Speed

Fifteen modes at 10,242 vertices took 10.0 s when I began and between 3.6 and 6.3 s at the end. The machine was busy, so most of that difference is noise. The fair comparison is processor time side by side.

| Rough solve to | Outer steps | Inner steps | Processor time |
| --- | --- | --- | --- |
| 0.01, as it was | 13 | 9,806 | 4.8 s |
| **0.05, now** | 14 | 6,448 | 4.4 s |
| 0.1 | 16 | 5,311 | 5.3 s |

That one number is the change I made. It saves about a tenth here, and between nothing and a quarter on the three other meshes.

**A sparse factorization is not worth it yet.** I did not build one. I did solve the corrections almost exactly, on three smaller meshes, and the outer steps only fell from 14, 16 and 14 to 12, 15 and 12. In a profile, about 60% of the time is keeping the 57 vectors orthogonal, which a factorization does not touch. I estimate a gain below two for about a hundred lines. A larger shift and an unrolled inner product gained nothing I could measure.

## What remains

- A step a little past the end of a flow, up to about 0.5 on the unit sphere, still gives a plausible surface. The guide now says to use small steps and compare with half the dt.
- `move` copies all positions when a field is conserved, about 0.1 ms each at 40,962 vertices. Moving every vertex would take some 4 s.
- A small residual still cannot prove that no eigenvalue was missed. I never saw one missed.

## Interface

Nothing here needs a redesign. Three things would not fit a whole library well:

- **A form is a bare array**, not tied to its mesh as a `MeshField` is. One from another mesh with the same number of edges is caught only if it is not closed there.
- **`harmonicForm` needs a closed form to start from**, and the kit cannot make one. I wrote 20 lines for a basis, and `torus-lattice` and `genus-two` have their own. A function giving the 2g forms would complete it.
- **`meanCurvatureStep` ends in two ways.** A solver failure or a long step returns `failed`, but a triangle that is too thin throws.

## Checks

- All 888 kit tests pass, in shards of 318, 250 and 320. `npm run check:kit` passes.
- I opened `ddg` and `geometric-flows` in the app's browser and ran modes, reconstruction and mean curvature flow to the end on the sphere and torus. There were no console errors, and mode 8 of the sphere still reads 5.997863. I did not open the other demos, or test a phone.
- I used the guide while writing the attacks, but did not do the separate test of solving two problems from the guide alone.
