# Drawing and saving mathematics

**[Current project checkpoint](review/current.md)** · Increment 8 results, rendering direction and open decisions.

**Increment 7 · Implemented.** Start with the [authoring guide](../../kit/README.md#find-a-working-example) for public imports. This page records how the pieces fit together, what the tests establish and what remains open.

## What shipped

Authors decide when to compute, which result to keep and which drawings share it. A drawing can use an existing field or path without knowing how it was calculated. Each application owns its controls, scene, clock and resource cleanup.

| Stage | Where to start | Check the result |
| --- | --- | --- |
| 1. Save vertex fields | [Sphere writer and reader](../../kit/README.md#save-and-read-vertex-fields) | Evaluate face 17 and independently recompute the weighted RMS below. |
| 2. Link Canvas and Three.js | `npm run replay` · [sphere-heat-replay](../../demos/sphere-heat-replay/replay.ts) | Point at either view. The readings refer to one triangle and one set of weights. Rotate the sphere to hide a far-side marker. |
| 3. Replay paths | `npm run kepler` · [sampled paths](../../kit/README.md#sample-a-path-once-for-two-drawings) | Select the first and fifth apocenters. Position repeats while the parameter and turn differ. |
| 4. Coordinate edits | `npm run dev` · [interactive updates](../../kit/README.md#interactive-updates) | In **associate-geodesic**, bend at natural height without a new solve. In **field-sensor**, move the probe without rebuilding the field. |
| 5. Construct geometry | `npm run cut` · [cuts and contours](../../kit/README.md#cut-a-surface-and-trace-contours) | At radius 1 compare 17 × 17 with 65 × 65. Six contour pieces become three loops. |
| 6. Copy a GPU field | `npm run torus` · [torus-pde](#capturing-one-torus-step) | Freeze the chart. Its step stays fixed while the live step increases. Requires WebGPU. |

### What survives replay

- A [mesh file](../../kit/mesh-fields/index.ts) preserves geometry and named linear vertex fields. Each read creates a new mesh identity. Keep chart coordinates, cut provenance, physical units and solver settings separately.
- A [sampled path](../../kit/paths/index.ts) preserves points, parameters, breaks and closure. Replay is linear between retained samples. The [Kepler writer](../../demos/kepler-replay/save.mjs) saves event information alongside the path. Its first four times are analytic references and the fifth comes from the numerical crossing.
- A [torus capture](../../demos/torus-pde/capture.ts) holds one step in memory. The application can change contrast after capture. There is no movie or restart file.
- The [update helpers](../../kit/interactive/index.ts) merge replaceable inputs and reject late results. Keep ordered commands such as continuation steps outside the batch. The model decides which calculation an edit invalidates.

## Draw a geodesic on a colored saddle

Use the [saddle study](../../demos/saddle-geodesic/model.ts) to draw the geodesic with initial chart velocity (1, 2). Color the saddle by Gaussian curvature and move an orthonormal frame along the curve.

The following works today in a lit Three.js scene, with imports relative to the study.

```ts
import { sheet, tube } from 'kit/three'
import { saddle, study } from './model.ts'

const ray = study(2, 'induced')
const patch = sheet(saddle, { samples: [129, 129] })
const trace = tube(ray.geodesic.surface, { radius: 0.025 })
scene.add(patch, trace)
```

For a quantitative drawing, build the field explicitly. This alternative uses the same saddle and a fresh scene. The drawing interpolates the scalar before applying the color ramp. The contour calculation uses the same nodal values in double precision.

```ts
import { saddle } from './model.ts'
import { triangulate, sections } from 'kit/geometry'
import { fieldSheet } from 'kit/three/field'
import { pathTubes } from 'kit/three/path'

const grid = triangulate(saddle, { samples: [129, 129] })
const curvature = grid.sampleField((u, v) => -1 / (1 + u*u + v*v)**2)
const patch = fieldSheet(curvature, {
  range: [-1, 0],
  palette: [[17, 48, 80], [86, 178, 168], [248, 242, 212]],
})
scene.add(patch)
const levels = sections(curvature, [-0.75, -0.5, -0.25])
for (const { lines } of levels) {
  for (const line of lines) scene.add(pathTubes(line.path, { radius: 0.009 }))
}
```

The [cut example](../../demos/saddle-cut/main.ts) keeps references to its drawings for disposal. It also traces each contour back through the cut to the original chart. The cut interpolates squared distance at mesh vertices. A feature entirely between vertices can be missed. At radius 1 the maximum radial error **at rim vertices** falls from 0.01079 to 0.000695 under the refinement above. The maximum along an edge can be larger.

Each crossing on an edge uses the same fraction in the spatial and chart drawings. The spatial contour lies on the triangles. Lifting the chart contour through the smooth saddle generally moves it off the triangles. Compare the chart contours with the exact circles of squared radius `1 / sqrt(-K) - 1`. Refine the mesh with the geodesic held fixed. This comparison gives a reason to expose the mesh and a useful accuracy test for sections.

## Save a heat solution

The [sphere heat calculation](../../demos/sphere-heat/model.ts) produces a mesh and two scalar fields. Both measurements below can be reproduced without drawing anything.

### What the author writes

The writer imports the model relative to [its study directory](../../demos/sphere-heat/save.mjs). Keep file access in the application so the same bytes work in Node, a worker or a browser.

```ts
import { writeFile } from 'node:fs/promises'
import { encodeMeshFields } from 'kit/mesh-fields'
import { unitSphere, evolve } from './model.ts'

const S = unitSphere(2)
const heat = evolve(S, 0.4, 16)
const bytes = encodeMeshFields({
  temperature: heat.field,
  difference: heat.difference,
})
await writeFile('sphere.ktmf', bytes)
```

The encoder accepts a nonempty collection of vertex fields. It gets the surface from the first field and checks every other field against the same surface by identity before copying anything. It writes the mesh once. A named quantity travels with its association and reconstruction rule. This first format supports one triangle mesh with real, piecewise linear vertex fields.

In a separate program with no study or solver imports, read the file once and share the result.

```ts
import { readFile } from 'node:fs/promises'
import { readMeshFields } from 'kit/mesh-fields'

const data = readMeshFields(await readFile('sphere.ktmf'))
const u = data.field('temperature')
const d = data.field('difference')
const p = data.mesh.point(17, [0.2, 0.3, 0.5])

console.log(u.evaluate(p), d.evaluate(p))
```

The reader returns a mesh with coordinates and incidence. Reading it should never assemble a stiffness matrix. Validate the face and barycentric coordinates as in [piecewiseLinear](../../kit/math/discrete/surface.ts). A missing field reports the available names. A point from an unrelated mesh fails even if both meshes have 162 vertices.

Draw the two fields with independent scales. The difference in this study is the numerical field minus the backward Euler reference for the smooth coordinate mode. Label it accordingly. It differs from the error against continuous time.

```ts
import { fieldSheet } from 'kit/three/field'
import { drawTriangles, palette } from '../sphere-heat/draw.ts'

const globe = fieldSheet(u, { range: [-scale, scale], palette })
scene.add(globe)
const pick = drawTriangles(canvas, data.mesh.geometry(), d, error, undefined, true)
```

In the [replay application](../../demos/sphere-heat-replay/replay.ts), `scale` and `error` are positive limits for the two legends. A Canvas hit from `pick(event)` gives a face and weights for `data.mesh.point`. A Three.js intersection goes through `globe.readHit(hit)`. Both return locations suitable for evaluating both fields. The Canvas projection assumes a convex sphere viewed along the z axis. Hide the marker when its face turns away.

### A numerical reference for replay

At revision `f2d7ef3`, an in-memory transfer of the four arrays from the calculation above gave the following values. The check used the existing model, structured cloning and independent arithmetic on the transferred arrays. The [file tests](../../test/kit/mesh-fields.test.mjs) now repeat these checks from disk.

| Check | Expected result |
|---|---:|
| Vertices and faces | 162 and 320 |
| Zero-based face 17 in saved corner order | 51, 15, 52 |
| Temperature with weights (0.2, 0.3, 0.5) | −0.06018750740865583 |
| Normalized lumped error from the study | 0.00037009019896921383 |
| Same error from triangle areas by Heron's formula | 0.00037009019896921405 |
| Raw bytes for positions, indices and both fields | 10,320 |

Reproduce the second measurement without any field solver. For each face of area A and nodal differences a, b, c, add `A * (a*a + b*b + c*c) / 3`. Divide by total area and take the square root. This checks the lumped mass convention. Integrating the square of the linear interpolant exactly would include cross terms and give a different norm. For this fixed example use an absolute tolerance of 1e-12 for the two readings and require exact array equality across a lossless round trip.

### What needs to be saved

Use a versioned header and packed arrays for this first file. Specify byte order, coordinate dimension, counts, zero-based face order, scalar names, association and interpolation. Store positions and both fields as Float64 and indices as Uint32. Validate lengths, safe integer arithmetic, offsets, finite values and index ranges before exposing a reader. Reject unsupported versions and truncated files. A failed solve cannot masquerade as a completed heat run.

Keep a separate study record with the mesh construction, initial field, method, time, steps, tolerances, report, source revision and definition of the difference. Keep camera, colors, display units and selected point with the figure. Changing the palette should leave the binary file untouched.

The reader owns private storage. Copy incoming bytes by default. Allow callers to copy out arrays. Keep the existing fast path for drawing directly from live data. There is no reason to encode and decode a field to see it on screen. If copies become expensive, measure the cost before adding a transfer-of-ownership option.

Within one read, all fields refer to one mesh object. Two reads establish separate identities. For linked windows exchange the file identity and local face location, then validate them against the loaded file. A face number alone cannot identify a location after a diagonal flip. The [edit study](../../demos/sphere-heat/edit.ts) owns any transfer rule.

## What changes in the other studies

The following sketches use each study's current model. Drawing functions and variables such as markers refer to application code. Extract them only when a second study benefits.

### Compare two clocks on the saddle

```ts
const ray = study(2, 'induced')
function seek(t: number, clock: 'time' | 'distance') {
  const { r, u, v, linePoint } = ray.compare(t, clock)
  chart.move([u, v], linePoint)
  space.move(ray.geodesic.surface.evaluate(t), ray.reference.surface.evaluate(r))
}
```

The reference line has its own parameter r. Linking by sample index would silently change the equal-distance experiment. For saved playback, store the paired parameters at the chosen frames or retain enough information to recompute them. A sampled polyline alone cannot recover the original dense solution.

### Bend a surface and keep the intrinsic path

```ts
const model = study()
const art = drawing(model.current, 160)
function change(edit: Partial<Inputs>, t: number) {
  const answer = model.update(edit)
  art.show(answer, 160)
  art.mark(answer.probe(t))
}
```

This is the [existing design](../../demos/associate-geodesic/drawing.ts). Keep it. The model knows when a bend preserves the metric. The drawing knows how to blend two sampled surfaces and how to share the tube geometry with a dashed copy for hidden portions. At natural height a bend requires zero integrations. A simultaneous bend and relaunch requires one. A palette change calls only `art.recolor` and requests a frame.

### Mark a selected return

```ts
const { peak } = kepler()
const shot = peak.shootDirection([1.1], [1], { record: true })
const path = shot.trajectory!
const points = Array.from({ length: 241 }, (_, i) => path.evaluate(shot.t * (i / 240)))
drawOrbit(points)
markReturn(shot.t, shot.value)
showSlopes(shot.fixedVariation[1], shot.endpointVariation[1])
```

The [moving apocenter](../../demos/moving-apocenter/main.ts) illustration draws one revolution. This sketch deliberately draws the entire recording through the fifth detected apocenter. The same spatial location can appear on several revolutions. Preserve parameter and occurrence when selecting the point. Label the fixed-time and moving-endpoint derivatives separately. A response plot over 41 launch speeds is an explicit family of calculations. Keep that loop out of a plot's repaint function.

### Move a sensor

```ts
const plate = medium(64, 0)
const answer = plate.field(1)
const probe = (x: number, y: number) => answer.read.probe([x, y])
const compare = (x: number, y: number) => answer.sensitivity([x, y])
```

Moving the probe reads four supporting nodes for a bilinear value. The explicit comparison requests two additional solves. Preserve an unspecified spatial derivative on a grid line. A triangular height plot and the bilinear field can give different readings at the same coordinates. Keep the [0 versus 0.16 regression](../../test/kit/observations.test.mjs).

### Draw finite stable norm estimates

```ts
const rows = study().compare([0, 0])
const outer = rows.map(({ ball }) => [ball.report.cutoff, ball.areaEstimate.outer] as const)
const vertices = rows[7]!.ball.polygon
drawPolygon(vertices.map(v => v.point))
drawSeries(outer)
```

Keep the original vertex records for inspecting slopes. At cutoff 10 the outer estimate is unavailable. End the stroke and show the unresolved count. The inner polygon remains drawable. A row selection costs no solves. Retain this as a counterexample to making every saved figure a triangle mesh.

## Capturing one torus step

Run `npm run torus` in a WebGPU browser. Choose **Both**, then **Waves** and **Freeze chart**. The chart holds its selected step while the torus evolves. Contrast still operates on both fields. Resume reconnects the chart to the live buffer. Restart, equation and metric changes discard the selection.

The [simulation](../../demos/torus-pde/gpu.ts) owns the step counter. The host advances it once per frame in pairs of steps, so both live drawings can read the same storage buffer. The [chart](../../demos/torus-pde/main.ts) only requests a CPU copy on demand. Each copy holds two Float32 components per site in grid order, 192 KiB in total. At step zero the initial CPU array is authoritative.

```ts
const pending = sim.capture()  // enqueue the copy now
sim.advance(3)                 // six more steps
const saved = await pending
if (saved) console.log(saved.step, sim.step, saved.elapsed)
```

Three r187 submits a private buffer copy before waiting for the CPU mapping. This ordering matters. The [WebGPU test](../../test/kit/torus-pde.ts) checks both components against the CPU stencil at the selected and subsequent steps. Rerun `/test/kit/torus-pde.html` after renderer upgrades. The reported milliseconds measure elapsed time to obtain owned CPU data, including queue and scheduling delays. The chart upload and subsequent draw happen afterward.

A cancelled or superseded request resolves to `undefined`. The GPU work already submitted can finish. The [chart request](../../demos/torus-pde/capture.ts) discards its result and the simulation keeps its current step. Pinning the live buffer would require another simulation buffer or a pause before the next pair. Occasional copies avoid both costs. For a purely visual freeze a GPU-only copy could avoid the round trip. This study exercises access to numerical values and leaves recording sequences and file formats open.

## Verification

From the repository root, run `npm run check:kit` for TypeScript and import checks and `npm run test:kit` for the Node suite, including [in-memory builds](../../test/kit/build.test.mjs). Both passed at handoff with 474 tests on Node 26.13.1. The builds verify that the sphere and Kepler replays exclude the original solvers.

Regenerate both examples outside the working tree. Both comparisons were byte-for-byte identical on that Node version. Across platforms, use the numerical checks as the reference if the last bits differ.

```sh
out=$(mktemp -d)
node demos/sphere-heat/save.mjs "$out/sphere.ktmf"
cmp "$out/sphere.ktmf" demos/sphere-heat-replay/sphere.ktmf
node demos/kepler-replay/save.mjs "$out/orbit.json"
cmp "$out/orbit.json" demos/kepler-replay/orbit.json
```

Run `npm run dev` and open these paths on the Vite server. These are **separate browser checks**. All three reported PASS at handoff.

| Path | Result |
| --- | --- |
| `/test/kit/browser/` | The browser and module worker agree on the saddle point and all six grid samples. |
| `/test/kit/browser/updates.html` | 90 bends produced one tube update and zero new solves. 100 probe moves produced zero extra solves or field images. Palette and probe edits left geometry uploads unchanged. |
| `/test/kit/torus-pde.html` | Cancellation, retry and reset passed. Saved step 6 and live step 12 matched their CPU references. Across three equations and two metrics, maximum absolute component error after 20 steps was below 6.6 × 10⁻⁷ against a 10⁻⁴ limit. |

## Replay lifetime and PNG export

In `npm run replay`, choose **Save discrepancy PNG** to export the fixed Canvas image at its current resolution, including the cut and triangle settings. The marker, legend, text and rotatable Three.js view remain on the page. Preserve the mesh file for numerical readings.

The [page](../../demos/sphere-heat-replay/main.ts) owns the renderer. The [replay](../../demos/sphere-heat-replay/replay.ts) borrows its canvas until `dispose()` and releases its drawings, controls, event handlers and resize observer. It invalidates pending reads and exports. A new file, region change, triangle toggle or newer export supersedes an outstanding PNG request. The browser can finish encoding the old image. Its promise resolves to `undefined` and no download starts.

With `npm run dev`, open `/test/kit/browser/lifetime.html`. The [browser test](../../test/kit/browser/lifetime.html) mounts two independent replays, interrupts an initial file load and keeps one sibling active through a warm-up and 20 measured cycles. Each cycle mounts the other replay on the same renderer, resizes it, cuts the sphere, toggles triangles, decodes a PNG, changes the region during a second export, then disposes twice during a third export. The sibling changes region and can still export afterward.

The WebGPU run passed 20/20. The empty renderer retained one geometry and one vertex attribute for its output pass. After each disposal those counts returned to the empty-scene baseline. No reported memory counter increased over the warm-up result. There were zero extra tracked document or canvas listeners, zero extra resize observers and no further renders from the disposed replay over two frames. After both renderers shut down, zero tracked animation callbacks remained. These measurements cover Three.js counters and tracked browser registrations. They do not bound driver memory, JavaScript heap retention or multi-frame export behavior.

## Rendering performance and responsive layouts

Run `npm run dev`. Open [performance.html](../../test/kit/browser/performance.html) at `/test/kit/browser/performance.html` in a foreground WebGPU tab. Run one benchmark at a time. The [benchmark](../../test/kit/browser/performance.ts) bends a 129 × 97 sheet and updates a 256-segment tube with 16 sides once per animation frame. Each drawing buffer gets a one-second warm-up and ten seconds of edits at pixel ratio one. Reload to repeat or choose the first size using the links above the drawing.

First run on Apple M5 (Mac17,3), in-app browser, Three.js r187 WebGPU, antialiasing enabled.

| Drawing buffer | Frames | Median interval | 95th percentile | Mean fps |
| --- | ---: | ---: | ---: | ---: |
| 390 × 844 | 600 | 16.70 ms | 17.60 ms | 60.0 |
| 720 × 480 | 601 | 16.70 ms | 17.60 ms | 60.0 |
| 1440 × 900 | 601 | 16.70 ms | 17.60 ms | 60.0 |

Timing varied substantially on repeat runs. Each cell below gives mean fps and the 95th percentile interval. The median remained 16.70 ms throughout.

| Run | 390 × 844 | 720 × 480 | 1440 × 900 |
| --- | ---: | ---: | ---: |
| During the Node suite with other test tabs open | 35.1 / 83.30 ms | 46.5 / 83.40 ms | 60.0 / 17.10 ms |
| After the suite, other test tabs closed | 23.9 / 50.00 ms | 56.7 / 17.60 ms | 60.0 / 16.90 ms |

The first size still showed long stalls after the builds finished. A fourth run starting with 1440 × 900 reached 60.0 fps at all three sizes (95th percentile 17.10 ms at 1440 × 900 and 17.60 ms at both smaller sizes). Neither size nor order consistently predicted stalls. Capture a browser performance trace during a slow run before attributing the stalls to a particular operation.

These intervals measure browser animation cadence, including scheduling and display limits. GPU execution time and performance on a phone remain unknown. PASS checks work counts and resource reuse. Timing stays informational until we have repeatable device baselines.

The two endpoint sheets took 25,026 evaluations at setup. Each bend reused those samples and evaluated the curve 257 times. We saw three backend writes per edit (sheet positions, tube positions and tube normals, 255,012 bytes of attribute data) and three draw calls including output. Attribute and array identities stayed stable. Recoloring caused zero evaluations or writes to those attributes. Ten idle animation frames produced zero additional renders.

Open [layout.html](../../test/kit/browser/layout.html) at `/test/kit/browser/layout.html` to run all 18 cases or select one for visual inspection. The sphere and Kepler replays, saddle cut, associate geodesic, field sensor and torus PDE each load in a fresh frame at the three sizes above in CSS pixels. Only the outer preview scales to fit. All 18 passed after adjusting the temperature buttons and enabling scrolling in the geodesic study.

Checks cover horizontal overflow, blocked page scrolling, canvas size, button text overflow, programmatic focus and center hit testing for enabled controls, including expanded details. Inspect the previews separately for contrast, seams, framing and visible keyboard focus. A passing layout can still contain a blank or incorrectly drawn canvas.

## Sphere image comparison

With `npm run dev`, open [visual.html](../../test/kit/browser/visual.html) at `/test/kit/browser/visual.html`. It mounts the saved replay, decodes its exported PNGs and displays the reference, export and differences side by side. Each row tests the fixed front view of the spatial discrepancy, first without triangles and then with them enabled.

The [reference](../../test/kit/browser/sphere-reference.mjs) projects the original front faces, computes barycentric weights at pixel centers and interpolates the two saved fields. It applies the temperature threshold of 0.01 per pixel and evaluates a fixed copy of the color scale. This bypasses the production mesh cut, field restriction and Canvas gradient code. Both paths depend on the saved data and its reader. When deliberately changing the palette, review the reference colors against the intended legend.

At approximately 384 × 384 pixels, exclude the two-pixel band around the reference silhouette and cut boundary to allow for antialiasing and triangle strokes. Count alpha deviations above 16 as coverage errors (red) and interior RGB deviations above 10 in any channel as color errors (blue), on an 8-bit scale. Coverage errors including stray pixels outside the region may total at most 0.1% of the interior count. Allow at most 0.5% color errors. The overlay must darken the green channel by more than 10 on between 1% and 30% of the interior count, measured over opaque pixels. This checks that the grid appears without obscuring the field. It does not verify individual edges.

| In-app browser at 384 × 384 | Interior pixels | Coverage errors | Color errors | Pixels darkened by grid |
| --- | ---: | ---: | ---: | ---: |
| Whole sphere | 110,452 | 0 | 4 | 19,307 |
| Temperature ≤ 0.01 | 55,994 | 0 | 0 | 11,175 |

The [Node tests](../../test/kit/visual.test.mjs) exercise the comparison with small channel noise, a blank image, swapped regions, reversed red and blue channels and a reflection. Run the browser page separately to check actual exports. This covers the Canvas image. It leaves the rotatable Three.js view, typography and controls to separate checks.

## Three.js fixed views

With `npm run dev`, open [three-visual.html](../../test/kit/browser/three-visual.html) at `/test/kit/browser/three-visual.html` in a WebGPU browser. The [test](../../test/kit/browser/three-visual.js) draws six 384 × 384 orthographic views with unlit materials, no multisampling and a transparent background. It copies the rendered canvas immediately after each draw. The camera looks at the origin from (0, 0, 6) with +y up, except for the catenoid side view from (0, −6, 0) with +z up.

| Drawing | Half-width | Independent reference |
| --- | ---: | --- |
| Whole and clipped temperature | 1.2 | Interpolate the saved temperature on front faces and threshold at 0.01. Use the [sphere tolerances](#sphere-image-comparison) above. |
| Catenoid, axial and side | 2.7 | Project the surface with radius cosh(z) for −1.5 ≤ z ≤ 1.5. The axial view is an annulus. The side view checks both neck and ends. |
| Saddle at ball radii 1.1 and 0.95 | 1.25 | Project z = xy. The rim satisfies x² + y² + x²y² = R². The curvature levels satisfy x² + y² = 1/√(−K) − 1 for K in {−0.75, −0.5, −0.3}. The outer loop becomes four arcs. |

The [shape reference](../../test/kit/browser/three-reference.mjs) approximates each saddle tube by its tangent cylinder near the pixel. It compares the front depth of the rim (radius 0.016), contours (radius 0.014) and saddle. This matters where a contour meets the rim. Always painting the rim last gave 44 missing and 48 unexpected pixels in the smaller cut.

For flat shapes, each pixel must find a match within one pixel along each axis, with a tolerance of four per 8-bit RGBA channel. Check both directions so an extra seam and a missing line both count. Allow eight unmatched samples in total per view. The [Node checks](../../test/kit/three-visual.test.mjs) cover displacement, cracks and the change in contour connectivity.

All six views passed on Three.js r187 WebGPU in the in-app browser with zero differences beyond tolerance. The same run rejected a camera shift of 0.08, an open meridian, a missing loop and a missing arc. These tests exercise the rendering adapters with controlled scenes. Gallery camera defaults, lighting, shading across seams and interactive controls require additional review.

## Before a wider release

The six stages support further mathematical work. The [shared release exercise](review/studies.md#shared-release-exercise) and [gallery criteria](roadmap.md#quality-checks-that-follow-every-study) go further. These release checks remain open. They do not set the order of development.

- Ask a new author to substitute a different field, change the drawing and verify a value using public imports alone. Record any missing documentation.
- Repeat the benchmark on a named phone and review the layouts across devices. For release review, run the existing comparisons on a pinned browser and inspect grazing angles in a physical illustration. Extend the single-image lifetime exercise to interrupted multi-frame output when a sequence exporter exists.
- Try another mesh application before stabilizing the file format. Keep custom scenes and GPU pipelines available. A common host or sequence exporter needs a second concrete use case.
