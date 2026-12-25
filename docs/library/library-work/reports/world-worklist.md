# World worklist: how it was checked

**Result:** [the worklist](../../world-worklist.md) and [notes for each scene](../../world-worklist-notes.md). 146 scenes: 44 ready, 52 close, 7 later, 43 skip.

**Reading.** Five subagents each read whole folders, including the shared code and shaders behind each scene. They used one written rule for the four statuses and one list of names for missing pieces. A script confirms that every page in World has exactly one line, that every kit function named exists, and that every cited file and line exists. The one missing file is cited because it is missing.

**Sampling.** I read code from 16 scenes myself, eight of them before seeing any subagent's lines: geodesic stripes, the Hopf torus, both kinds of black hole, curvature and torsion, `solitar`, the double pendulum and the sphere modes. I found no line that misdescribed its scene.

**One correction by me.** The subagents called integrals a missing piece in 14 scenes. The kit's solver already gives them, so eight scenes moved from Later to Close and four Close scenes now wait for a graph figure instead.

**Ready claims run in Node on the kit:**

| Scene | Check | Result |
| --- | --- | --- |
| `curvature-torsion` | Exact helix after length 10 | 3 × 10⁻¹³ |
| `choreography` | Bodies trade places after a third of a period | 334 of 345 within 10⁻⁴ |
| `mpbh-binary` | Conserved speed along a ray of length 150 | 1 × 10⁻¹³ |
| `bh4` | Its ray equation: light bending at 1000M | Matches the series to its next term, 4 × 10⁻⁸ |
| `hyperbolic-spring` | Energy to time 50 | 3 × 10⁻¹² |
| `morseFunctionPlotter` | Curves at three heights of a torus | 1, 2, 1 as they should be |
| `boysSurface` | Opposite points of the edge agree | 2 × 10⁻¹⁵ |
| `gradientDescentGrid` | 2,500 balls as one system | Runs, about 0.5 s for each unit of time |
| `torusFundamentalGroup`, `modulusPlot` | Drawing objects built and updated | No invalid points |

The figure eight, geodesic stripes, `solitar` at one angle and a Hopf torus also ran. A subagent ran the three woodcut surfaces.

**Not checked.** No picture was looked at in a browser, for World or for the kit. The tests build the kit's drawing objects but do not render them. The other Ready claims rest on reading. The fault in the GPU spring solver was found by copying its steps into Node, not on a GPU. Timings came from a busy machine.

**Errors I confirmed myself:** the first-order integrator and the wrong normalization, by running World's classes. The Bessel zeros, the failed inverse projection, the torus double twist, the mirrored earth, the ignored black hole mass, the reversed torsion and the collapsing trails, by calculation or derivation.

**Judgments that could go the other way.** A scene whose whole picture is a flat graph is Close even though tubes could draw it. A field of arrows and a family of bars are named pieces, although each is one instanced mesh. Counting them as the author's work would make 11 more scenes Ready.

**Surprise.** The kit lacks almost no mathematics that World needs. It lacks a surface that can move.

**Changes wanted in existing kit files.** `sheet` in `kit/three/sheet.ts` should return an `update(surface)`, as `tube` does, with normals that match across a closed seam.

**Only Steve can say:** which polygons the four coordinates in `pentagramMap` describe. Also, `hyperbolic_soccer` is an empty stub and is marked Skip. If the idea matters to him, it needs Lie groups and many curves.
