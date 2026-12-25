# Figures: review

**Merge.** The design holds: a window, a list of marks, and functions of the window. I wrote a World scene from the README alone and it worked the first time. The faults were at the edges. The ones I could fix are fixed on `review-figures`, each with a test that failed before.

## Errors found and fixed

| What went wrong | Now |
| --- | --- |
| **A fast oscillation was drawn as a slow one.** sin(2π·587x) on [0, 1], in a window 586 pixels wide, came out as one clean sine wave | Each interval is checked off center. The picture is a solid band |
| **`area(f, { from: 0, to: x })` vanished for x < 0**, without a word. This is the README's first example, dragged left | The ends may come in either order. NaN throws |
| A tangent with a NaN or infinite slope vanished without a word | Reported |
| On [100000, 100010] the last number on the x axis lost its final digits at the edge | Left out |
| `multiplesOfPi` made a tick for every multiple. Zooming out to ±10⁵ took 14 seconds | It thins out above 24 |
| A window such as [1, 1 + 10⁻¹⁵] had repeated numbers on its axis | Refused, with the limit that already stopped the reader's zoom |
| Zooming out on a logarithmic axis ran into 0 and threw | It stops |
| exp(x²) was reported as missing where it is only very large | Not reported |
| **If the first movement of a drag threw, the figure never let go** | The release is always heard |
| **A second finger took over the drag and then ended it** | One pointer drags |
| In a figure scaled by CSS, as in slides, the pointer was in the wrong place | Found at any scale |
| **Linked figures could lose their first view for good**, following the README's own recipe | `setView(view, { home: false })` |
| Setting only y made the reader's current x the place to return to | Only the axis given changes |
| On a phone, the absorption demo's second picture was blank | It has room |

`setView(…, { home: false })` is the one addition to the interface. The README and two demos use it. `contours` now also refuses NaN as a value.

## Attacks that failed

- Poles, jumps, steep rises, floor, 1/sin, tan(1/x) and random noise. Areas across a pole and a jump, and against calculus.
- Contours through the saddles xy, x² − y² and x³ − 3xy², near and at the critical value, along poles and jumps, and on a rise of slope 10⁹.
- Numbers on the axes, read back and compared, for intervals from 10⁻¹¹ of their position up to 10³⁰⁷, and logarithmic axes from 10⁻³⁰⁰ to 10³⁰⁰.
- Inverted, empty and NaN windows. All throw.
- In Chrome: a release outside the page, a resize during a drag, two figures on one page. On a phone the text stays at 12 pixels or more.
- The exported SVG has the same shapes and words as the page in four figures. At a whole-number size every pixel agrees. At fractional positions up to 0.06% of the color values differ by more than 8 of 255.

## Tests

I made ten small breaks, and one did not apply. Five of the other nine passed the tests unnoticed, including **the wheel's modifier key, which was decided and had no test**. All nine are now caught. Dragging had no tests in the repository. `test/kit/figure-page.test.mjs` runs it in Node with a stand-in for the page.

The full suite passes: 570 tests, of which 550 were there before and 20 are new.

`check:kit` now covers the folder. That needed two lines in `test/kit/imports.test.mjs`: its sample kit gets a `figure` folder, and three forbidden imports are tried.

## Using it

World's `ftcPlotter`: the area function, its secant and two points to drag, in two linked figures. It took 41 lines. Five are the mathematics, 14 are marks, 2 say what a drag changes, and **20 are neither**. Eight of those 20 are closing brackets or calls to `draw`, five make the page and the figures, and the rest open the drawing and the drag.

## What remains weak

- A contour where f touches the value without passing it, such as x² = 0, is not drawn or reported. The README now says so.
- Pressing within 14 pixels of a point, or 28 for a finger, moves the point to the pointer. A click can shift it slightly.
- A curve with one point draws nothing and says nothing.
- With `equal: true`, `zoom: 'x'` alone does little, because the window is widened again.
- A second table in `kit/README.md`, on what each folder may import, and its list of entry points do not mention `kit/figure`.
- Safari, Firefox and real phones were not tried. Phones were imitated in Chrome.
