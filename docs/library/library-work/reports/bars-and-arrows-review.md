# Bars and arrows: review

**Merge.** The drawings are right side up, exact, free their memory, and refuse bad input. Four faults are fixed on this branch. Two of them gave plausible wrong answers.

Reviewed against [the report](bars-and-arrows.md).

## Attacks that worked

| Attack | What happened | Now |
| --- | --- | --- |
| A step function on whole-number edges | `partition([0, 49], 49)` had an edge at 0.9999999999999999. The left sum of ⌊x⌋ was 1169 instead of 1176. The edges of [0, n] in n parts were wrong for 316 of the n below 400 | The formula divides last. All are exact |
| A palette that is too short, or a misspelled color | The item silently took the color of the one before it. A `Color` containing NaN went to the GPU | Throws, with the index |
| Long arrows pointing almost straight down | Three.js rounds directions within 1.4 × 10⁻⁴ of straight down. The shaft of an arrow of length 1000 missed its head by up to 0.14 | Go down by a half turn first. Directions are good to 5 × 10⁻⁸ |
| A bad disk in a long list | The error did not say which disk, though the guide promised it | It does |

I broke the code in 12 ways. Five went unnoticed: neither mesh disposed (two ways), shadows lost on growth, the head of a short flat arrow, and caps on the shafts. New tests catch the first four. Caps only waste triangles.

## Attacks that failed

- **Orientation.** Corners in every order, negative heights, a group with scale −1, flat boxes and cones pointing down were rendered on the GPU. Faces and light were correct.
- **Memory.** 20 rounds of creating, growing to 3000, shrinking to 2 and disposing left the renderer's count of buffers and bytes exactly where it began.
- **Lists.** Empty at the start, empty later, growing after a failed update.
- **Arrows.** Lengths from 5 × 10⁻³²⁴ to 10³⁰⁸ with equal lengths, 10³⁰ in true length, and zero vectors. In a figure, vectors at either extreme (5 × 10⁻³²⁴ or 10³⁰⁷) become NaN strokes, which the figure is built to report as a problem.
- **Sums.** Unequal parts from a quadratic spacing, forward and backward, converge to e² − 1 with ratios 4.00 for midpoints and 2.00 for edges.
- **Demos.** All five checks pass, and I looked at each page at its opening settings only. I did not use their controls or try a phone size.

With the options in the guides I drew the normals of a torus and bars with a mirror image. No surprises. I had already read the code, so this was not a fresh reader.

## What remains

- **`rods` has the same fault near straight down.** A rod from (0, 0, 0) to (0.1, −1000, 0) is drawn vertical and misses both joints by 0.05. I left it alone because it is outside this module. `turnTo` in `copies.ts` is the repair.
- **`partition` refuses** an interval if n times the size of its ends overflows, near 10³⁰⁸. Before, some of these worked.
- A disk thinner than about 10⁻¹⁹ has no usable normals. Boxes are protected from this and disks are not.
- The weak points in the original report stand: poles near a sample point, disks without a hole, and one color for a list of flat arrows.

## Fit with the library

The list, `color`, `material`, `update` and `dispose` match `rods`, and `Triple` and `Pair` are the kit's own types. In a clean whole library I would settle these, and changed none:

1. **`rods` and `copies` are two versions of one thing.** `rods` should be built on `copies`, keeping its `show`.
2. **`arrows` and `Arrow` are exported by both `kit/three` and `kit/figure`,** with different types. A page that uses both must rename one.
3. **`length` is in scene units in space and in pixels in a figure.** This follows each neighbor, but it is easy to miss.
4. **Changing a drawing** is `update` for `sheet`, `rods` and these, `show` for `meshDrawing`, and `set` for trails. In `rods`, `show` means something else. `update` should win.
5. **The middle** is `'middle'` for an arrow and `'midpoint'` for a sum.

## Tests

898 pass and none fail, in three shards of 319, 319 and 260. That is the 893 from before and 5 new ones. `npm run check:kit` passes.
