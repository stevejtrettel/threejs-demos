# Repairs

**Goal:** fix the errors these studies uncovered in existing demos, and make one small addition to the formula language.

You are the **one chat allowed to edit existing files**, and only the ones named here. Keep each repair small and separate, one commit each, with a message that says what was wrong and how you know it is fixed. Do not tidy anything else.

| Repair | What is known |
| --- | --- |
| The metric at t = π/2 | `metric4` in `m4-geodesic-linkage`, `m4-gaussK`, `m4-jacobi` and `geodesic-metric-compare` keeps an old branch that gives a degenerate metric at exactly t = π/2, where one entry should be about 0.566. `psi4Position` in the same files already has the right formula and an explanation. |
| Tiles drawn twice | `demos/triangle-tiling` draws 13 of 1,500 tiles twice for (2, 3, 7), because negative zero makes a different key. |
| A wrong explanation | `demos/certify-krawczyk` tells the reader "the box is too small to contain the root" in cases where the root is inside. |
| A first-order step | `linkage-config-space` halves its error when the step halves. Correcting along the constraint directions from the **start** of each step makes it second order at about the same cost. |

Confirm each fault yourself before fixing it. If one is not as described, say so and leave it.

**The addition:** `atan` in `kit/math/functions`, with its derivative in every mode the language supports: forward, reverse, Taylor and generated code. Consider whether `atan2` is the more honest operation, since the usual purpose is an angle. State the branch cut in the README. Follow how `log` handles its domain.

## Check

A test for each repair that fails on the old code. Every derivative mode of the new operation against the others and against differences. All existing tests unchanged.
