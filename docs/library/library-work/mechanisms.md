# Mechanisms

**Goal:** bars and joints on any graph, in the plane and in space, in `kit/math/mechanisms/`.

## Start from a finished study

`/Users/stevejtrettel/Code/threejs-demos/.claude/worktrees/overnight-mechanisms-81b9c8/experiments/studio/mechanisms/`, read-only. Read its `REPORT.md` and `step.md`, then the code and its 94 checks. The mathematics is right: a separate chat reran every check. The code is a study, not yet something to live with.

Your job is to turn it into a library: smaller, plainer, in the kit's style.

## Build

1. The model, motion, dragging and geometry of the pose space. The report lists which files should move.
2. The test for singular poses. Leave `branches` and the walker behind.
3. A sparse factorization for large mechanisms, since the report measured it at 7 to 50 times faster.

At a crossing of two motions the default is **stop and say so**. Steve chose this. Damping stays proportional to momentum, with the reason stated in the README.

Accept the graphs used by `experiments/math/linkages`, so both keep working on the same examples.

## Check

Bring over the checks that test the mathematics, rewritten as readable tests: −12π and 4π total curvature, Bricard flexing and the locked octahedron refusing, the six-leg platform's signs, order of accuracy, long-run energy. Each test file under a minute. Keep one that proves dragging never changes branch.

## Rebuild

`m4-geodesic-linkage` in a new demo folder, and the Bricard octahedron.
