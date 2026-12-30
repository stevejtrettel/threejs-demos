# Ten graphics by newcomers

26 December 2026. Ten fresh agents each made one new graphic, starting from [the front page](../../../../kit/README.md) and nothing else. The graphics are on the branch `ten-graphics`, in `demos/ten-*`. Steve judges whether they are beautiful.

| Graphic                                     | Page, model (lines) | Checked against                                                                 |
| ------------------------------------------- | ------------------- | ------------------------------------------------------------------------------- |
| Wavefront on an ellipsoid                   | 139, 203            | Focusing at umbilics to 4e-9, four cusps for each of 100 conjugate loci          |
| Trefoil in S³                               | 45, 102             | Linking numbers 6, 2, 3, 1, and where the knot meets infinity                    |
| Adding points on a cubic                    | 174, 119            | Chord and tangent against ℘(z + w), 7,008 cases, to 4e-13                         |
| Vibrating dumbbell                          | 116, 241            | Finite elements on a mesh, and the limits 0, 0, 2, 2, 6, 6                        |
| Light past a spinning black hole            | 146, 125            | Bardeen's capture edges to six decimals                                          |
| Soap film between rings                     | 161, 184            | The Laplace limit 0.66274, and one negative direction for the unstable catenoid  |
| Billiards in a hyperbolic pentagon          | 187, 211            | The golden ratio, the Coxeter growth series, and Santaló's mean free path        |
| Two square roots of a cubic                 | 223, 247            | The period 5.2441, Euler number −1, and the kit's own continuation               |
| A vector carried around a latitude          | 195, 80             | Projection between tangent planes, converging at first order                     |
| A curve drawn by turning circles            | 109, 152            | Coefficients of the square, and Parseval                                         |

**What it shows.** All ten work, and nobody found an error in the mathematics. The calculation was longer than the page in seven of the ten. The newcomer before the cleanup read about 15,000 words before a first picture. These read roughly 9,000 to 12,000 where they counted words, so the way in is found at once but the reading is still long.

## Fixed

- Undo recorded a motion that had changed nothing.
- The light stayed behind when `from` pointed another way. Three agents worked around it.
- Two pictures in space slid over each other on a phone.
- Flat sheets threw streaks of shadow on themselves, and shadows had hard edges.
- A curve in the plane was drawn in equal steps, useless for a ray that winds.
- Charts kept room for numbers that they did not have, and captions stood far below.
- A label with a chosen side could run off without a word.
- The guides did not say that `scale` takes the number first (three guessed wrong), that `radius` may be a function, or what `height` means.

## Asked for by more than one

Written by hand each time, so these belong in the library. The first five were added on 26 December 2026: `through`, `atUnitSpeed`, `circle`, `revolve` and `root`. The arrowhead is still missing.

1. **A curve through points**, smooth, open or closed (three).
2. **A curve at constant speed**, and points spaced evenly along it (three).
3. **A circle** in a chart (three).
4. **A surface of revolution** from its profile (two).
5. **The root of a function of one variable** (two).
6. **An arrowhead along a curve** (two).

## Asked for once, and large

- **Reflections and tilings of the hyperbolic plane.** One agent wrote hyperboloid geometry from nothing. This is the gap that the proposal put first. Now in [`kit/math/spaces`](../../../../kit/math/spaces/README.md), with [a report](spaces.md).
- **Rotations of S³**, x ↦ p x q̄.
- **Geodesics on a surface F = 0**, which cross no poles.
- **A shooting solver for a second-order eigenvalue problem**, q'' = λ q with weights.

## Still open

- A row of controls that grows a line resizes the pictures, even during a drag.
- `complex(1).mul(z)` fails when z is inside a formula, and `z.mul(1)` works.
- The edges of a `field` are jagged where it is clear.
- Glass inside glass is drawn in the wrong order.
- An axis name can lie under a curve.
