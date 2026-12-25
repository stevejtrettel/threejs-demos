# Looks

**By morning:** one page of images, the same scenes down the side and different looks across the top, so Steve can circle what he likes. Your job is to give him good choices. Do not pick a winner.

He asked for looks inspired by his own work across all his projects, with better final graphics, **and he wants to be surprised.**

## Look at his pictures first

Open the images, not just the code. The folders are siblings of this repo in `~/Code`. Read only.

| Family | Where | What I see in it |
| --- | --- | --- |
| Jewel rooms | `ElementaryTracer-renders/contact-sheet.png` | One object in a deep colored room. Brass, copper, glass and celadon glaze. One soft window highlight. A quiet floor shadow. |
| The quiet page | `spindle-earth/dist-gallery/_thumbs`, `shader-course-gallery/_thumbs`, `demos/_gallery/house.ts` | Warm cream or near-black page, small serif title, thin controls, the object floating in space. |
| Still life | `PathTracer/renders/picks/img`, `PathTracerWGPU/reports/paper` | Real materials: painted ceramic, wood, marble, folded paper in window light. |
| Light on black | `vibes/specular-polynomials/studies` | Caustics and rays glowing amber and violet. The light is the subject. |
| Linkage posts | `demos/m4-geodesic-linkage`, `demos/art-linkage-pair` | Cream, burgundy and silver. The Pastel, Museum and Plaster themes have notes on their intent. |
| Woodcuts | `World/code/packages/woodcuts`, `World/worlds/woodcut-orig` | Surfaces drawn by dense lines instead of shading. |
| Metal weave | `demos/omega`, `demos/weave`, `knitted-surfaces` | Gunmetal and aluminum strands on white. |

The "what I see" column is an earlier chat's reading from thumbnails. Correct it where you disagree. Also read `docs/library/rendering.md`, `demos/saddle/scene.ts` and `demos/radiance-study/`, which record lighting experiments already done and their limits.

## Build

**Six scenes, fixed for every look.** Hopf torus, linkage, geodesic fan, heat on a mesh, boxes under a graph, and one 2D figure (the pendulum's phase portrait works). All exist in `experiments/studio/web`. Between them they have a smooth surface, thin rods, many curves, a colored field, flat faces and a flat page.

**Six to eight looks.** About half grow from the families above, done better than the originals. The rest are your surprises. A surprise should come from an idea about how to show mathematics, not from an effect.

A look is one small file covering light, environment, background, shadows, materials by role (surface, curve, accent, structure, field) and the matching 2D colors and type. It is chosen by name.

## The rule that matters

**A look must work on all six scenes with no per-scene adjustment.** If it needs tuning for one, it fails or it changes for all. A look that needs hand-tuning every time is how the saddle scene reached 149 lines.

## Check

- The important curve stays readable from three camera angles, including a grazing one.
- A colored field stays readable as a scale. Lighting must not change what a color means. `docs/library/review/current.md` explains why value and shading may need to be separate.
- It works in a light and a dark version, or says plainly that it only has one.
- The key distinctions survive simulated color blindness.
- Frame time for each look, measured the same way.
- Compare your version of a family beside his original image. Say honestly where his is better. His jewel rooms and still lifes are path traced, so a live version cannot match everything. Say what you gave up.

## Traps

- A pretty default torus on a gradient, eight times.
- Bloom, noise and glossy plastic standing in for a decision.
- Judging by code. Look at every image at full size, then fix what bothers you.

## Deliver

`sheet.png`, a page that switches looks live on any scene, full-size images, the look files, and `REPORT.md` with two sentences per look: the idea, and what it is bad at.
