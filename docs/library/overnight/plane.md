# 2D figures

**By morning:** a design for flat mathematical figures that is as good as the 3D side, proved by rebuilding three real demos with it.

## Why

A large share of Steve's work is flat: 23 oscillator demos, the stable-norm balls, phase portraits, Poincaré sections, spectra. Today each builds its own axes, scales, lines and dragging. In the prototype, `plane` in `web/page.ts` grew one method at a time (`draw`, `curve`, `point`, `shapes`, `shade`, `show`, `grab`). It is a pile, and the newest demos still wrote raw SVG by hand.

## Read closely

At least six, including `oscillator-coupled-phase-portrait`, `oscillator-linear-absorption`, `oscillator-duffing-fourier`, `norm-ball-estimates`, `stable-norm-outer`, `markoff-support-line` and `henon-heiles-section`. For each, write down what is drawn, what can be grabbed, what is linked to what, and which lines are mathematics and which are plumbing. Then see how `World/code/items/calculus` and `vector-calculus` drew graphs and domains, and `docs/library/presentation.md`.

Do this before designing. An earlier chat did it for the linkage demos and it changed the design.

## Design

Questions the design must answer:

- What is the small set of things a figure is made of? Curves, points, regions, fields, contours, labels, axes, shaded areas are candidates. Aim for one idea, not a list of methods.
- Marks should be descriptions the figure draws and updates, as in `web/marks.ts`. Say how that works in 2D.
- SVG, Canvas or WebGPU? Measure with a stable-norm cloud, a Poincaré section with 100,000 points, and a smooth animated curve. One figure may need more than one.
- Curves with breaks, poles and infinite values. A pole must not be joined by a vertical line, and a missing value must not vanish silently.
- Labels and mathematics in labels, placed so they do not collide.
- Zooming and panning into a figure, and redrawing at the new resolution.
- Several linked figures on one page, with the 3D view beside them.
- Export to clean SVG or PDF for a paper.

Try at least two different overall designs on one demo before choosing.

## Prove it

Rebuild three that differ: one driven oscillator with a spectrum, one stable-norm figure with inner and outer bounds, and one Poincaré section. Match the original's mathematics exactly and check it: the linear absorption integral is π/4, the inner polygon must lie inside the outer one, energy must be conserved along orbits.

## Traps

- Rebuilding a general charting library. This is for mathematics, where the axes, units and exactness matter.
- Choosing colors and type. The looks chat is doing that. Use plain names for roles, such as curve, accent and region, so a look can supply them.
