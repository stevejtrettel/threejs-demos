# Figures

**Goal:** flat mathematical figures in `kit/figure/`, at the top level of the kit because it draws and does not calculate.

## Start from a finished study

`/Users/stevejtrettel/Code/threejs-demos/.claude/worktrees/overnight-plane-d9d3c4/experiments/studio/plane/`, read-only. Read `REPORT.md` and `READING.md` first. The design is settled: **a figure is a window on the plane and a list of marks, and anything that depends on what is visible is a function from the window to marks.** Keep that. Make the code worthy of it.

## Build

1. Marks as plain data: points, curves, regions, fields and labels. They need no browser.
2. A figure that draws them as SVG and updates them in place.
3. Axes, graphs of functions with poles handled, and contours, written as functions from the window to marks.
4. Dragging and picking, following the study.
5. Clean SVG export from Node and the browser.

Decided: zooming with the wheel needs a modifier key by default, so a figure can sit in a scrolling article. An author can turn that off. Labels take simple text with subscripts, superscripts and Greek. No TeX dependency.

Colors and type come in by role, such as curve, accent and region, with one good default.

`scripts/check-kit-imports.mjs` checks the portable folders by name. Do not edit it. Say in your report what line it needs.

## Check

Poles, gaps, NaN reported and not drawn, labels that avoid curves, picking after zooming, and exported SVG that matches the screen. Text a colorblind reader can still follow.

## Rebuild

`oscillator-linear-absorption`, `stable-norm-outer`, and `World/worlds/calculus/riemannSumPlotter`.
