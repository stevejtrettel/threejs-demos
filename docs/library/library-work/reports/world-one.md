# World scenes, first batch: report

All five scenes are rebuilt. Each was opened in a browser at desktop and phone width, with every control used, and World's version was opened as well. Each has a `check.mjs` that runs in Node. `npm run check:kit` passes. The kit is unchanged.

Run `npm run dev` and choose a demo by name.

## The scenes

| Demo | What you see and try | Checked against | Left out |
| --- | --- | --- | --- |
| [`choreographies`](../../../../demos/choreographies/main.ts) · [picture](world-one/choreographies.jpg) | 345 small orbits. Pick one and three masses chase each other along it, each leaving a trail | Energy −1/2 for all. The figure eight followed for a whole period without symmetry agrees to 5 × 10⁻⁷ | Sorting and searching the atlas |
| [`projective-plane`](../../../../demos/projective-plane/main.ts) · [picture](world-one/projective-plane.jpg) | Boy's surface as a disk and a Möbius strip. Slide the cut, pull the pieces apart, or drag a point out through the edge of the disk and watch it come back opposite | Opposite edge points agree to 4 × 10⁻¹⁵. ∫H² is 12π to 5 × 10⁻⁵, as Bryant and Kusner proved | Cutting by height or angle, and stripes |
| [`curvature-torsion`](../../../../demos/curvature-torsion/main.ts) · [picture](world-one/curvature-torsion.jpg) | Pull on the graph of κ or τ and the space curve follows. The curve is orange or blue by the sign of τ | An exact helix, both ways from 0, to 3 × 10⁻¹⁰. If κ and τ are even, a half turn takes the curve to itself | Typed formulas. Pulling the graph replaces them |
| [`torus-matrices`](../../../../demos/torus-matrices/main.ts) · [picture](world-one/torus-matrices.jpg) | Drag the corners of a parallelogram on the grid to choose the matrix, then repeat it. Graphs show steady and exponential growth | Powers of the twist, Fibonacci numbers in powers of the cat map, and every invertible matrix with entries up to 3 | The sweater. It is a 2 MB photograph, and a cat took its place |
| [`complex-exponential`](../../../../demos/complex-exponential/main.ts) · [picture](world-one/complex-exponential.jpg) | Drag z. Triangles for (1 + z/N)^N, a path of partial sums, and both errors against N | (1 + iπ/2)², 65/24, and the error \|z²eᶻ\|/2N | 3D rods. These are plane pictures |

### Corrections to World and to the notes

- **All 345 orbits close.** The notes say eleven miss, one by 0.06. That is instability, not bad digits. Following each orbit for half a delay and reflecting the result shortens the calculation, and the pieces then meet to 1.5 × 10⁻⁶ or better in position. For orbit 251, a change in the start grows by up to 7 × 10¹⁰ in that half delay.
- **Which mass follows which** differs in rows 5, 19, 20 and 21. The model finds this from the orbit instead of from a list.
- Torsion has the right sign on both halves. The twist is a single twist. The picture shows the pattern carried by Aⁿ, and says so. A matrix without an integer inverse is refused with a reason. The product has all N factors.

## What was written twice, or wished for

Ranked by how much it would save. Paths are inside `demos/`. "Scenes" counts these five.

| | Piece | Scenes | Where |
| ---: | --- | ---: | --- |
| 1 | **The page and stage as part of the kit.** Four demos use `lab` and `movingStage` from `_shared`. The same wiring follows each time: reset the sliders and the view, redraw on orbit and on resize, set a slider from code, pause when the reader takes hold of it. The resize line is a workaround. While paused, `lab` watches a canvas whose size `movingStage` sets, so neither notices the window change | 4 | Resize: `choreographies/main.ts:133`, `projective-plane/main.ts:134`, `curvature-torsion/main.ts:153`, `torus-matrices/main.ts:180`. Set a slider: `projective-plane/main.ts:117`, `curvature-torsion/main.ts:128`, `torus-matrices/main.ts:160`. Pause: `:124`, `:145`, `:171` in the same three |
| 2 | **A figure inside a page with its own style.** The page's rule `svg { stroke: currentColor }` outlines every shape without a stroke. Each demo undoes it, removes the focus ring from a figure that does not zoom, and repeats a look for dark and light pages. A forced height of 160 pixels also has to be overridden | 3 | Style: `projective-plane/style.css:2`, `curvature-torsion/style.css:8`, `torus-matrices/style.css:12`. Look: `projective-plane/main.ts:79`, `curvature-torsion/main.ts:87`, `torus-matrices/main.ts:72`. Height: `curvature-torsion/style.css:12` |
| 3 | **Room for figures on a phone.** `lab` hides everything in its sidebar but the tabs, so each demo with graphs lays out the phone page again | 4 | The `@media` rule at the end of each `style.css` |
| 4 | **Balls, and marks that follow a point.** The same sphere and glossy material each time | 3 | `choreographies/main.ts:44`, `projective-plane/main.ts:67`, `curvature-torsion/main.ts:62` |
| 5 | **Numbers along a tube.** Coloring a tube by a function of its parameter needs its private vertex order, one more than `sides` for each ring. `tube(path, { values })` or a documented attribute would do | 1, and 1 that avoided it | `curvature-torsion/main.ts:50` and `:78`. `choreographies/main.ts:29` could use the texture coordinate |
| 6 | **Fit a curve to the stage.** Find its farthest point, then scale the drawing but not its thickness | 2 | `choreographies/main.ts:62`, `curvature-torsion/main.ts:73` |
| 7 | **Record or throw.** `record` returns a status and an optional trajectory, and a demo always wants the trajectory or an error | 2 | `choreographies/model.ts:47`, `curvature-torsion/model.ts:33` |
| 8 | **Arrows in space** | 1 | `curvature-torsion/main.ts:53` |
| 9 | **Closed ends on a tube.** An open tube shows its hollow inside | 1 | `curvature-torsion/main.ts:64` |
| 10 | **Complex arithmetic inside a formula.** `complexFormula` has no division and always returns a plane, so a rational map into space is written out in pairs | 1 | `projective-plane/model.ts:10` |
| 11 | **Glass**, the part of a surface not in question | 1 | `projective-plane/main.ts:44` |
| 12 | **Small integer matrices.** Product, power and inverse. `SL2R` is for determinant 1 only | 1 | `torus-matrices/model.ts:15` |

Smaller things:

- `lab` gives its tabs and buttons plain ids. My tabs called `show` were hidden by its own button called `show`, with no error.
- A checkbox from `figurePage` cannot be changed by code, so swinging z became a button.
- `gridInk` with a constant in one coordinate draws ink everywhere if the constant is a whole number. Its guide could say so.

**What I would build first:** pieces 1 to 3 together. They are one problem, which is a page that holds a stage and some figures.

## What was a pleasure

Please keep these.

- **`sheet.update` with a new chart.** Boy's surface is two sheets over [0, c] and [c, 1]. The cut edge is exact, with no material that hides part of a surface. This was worth more than the feature the notes asked for.
- **`figure.draw(list)` and `grab`.** Pulling a graph, dragging lattice vectors and dragging z were each a few lines. Returning a value from `press` and receiving it in `move` made a new bump per drag almost free.
- **Formulas with exact derivatives.** The 12π check took ten lines.
- **`Dop853` and `record`.** Backward integration needed nothing special.
- **Texture coordinates on `tube` that follow the parameter.** The trails are a few lines of material, with no moving geometry.
- **`planarThreeBody`, `samplePath` and `svgPath`.** 345 orbits and their pictures appear within seconds, while the page stays usable.

## For Steve

Nothing blocks. The pages are dark by default because `lab` is, and the flat one is on paper because `figurePage` is. They could be one look.
