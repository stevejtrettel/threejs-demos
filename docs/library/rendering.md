# Three ways to light a mathematical illustration

## Shading is a separate choice

Design for **Cartoon** and **Realistic** independently of light or dark mode and palette. Keep the mathematics, camera and selected objects fixed when changing styles. A diagram can stay illustrated alongside a physical model. The sphere in [Hopf fibers](hopf-links.md) does this. Press **C** there to compare the two styles on the same strands.

Cartoon uses a [TSL material](../../kit/three/cartoon.ts) with camera-relative color bands and a contour at grazing angles. A plain ground and no reflected environment keep the drawing readable. The contour depends on the normal field and works best on rounded shapes. It does not trace open boundaries or sharp creases. Realistic uses a physical material, reflections and a shadow where those help reveal the shape.

## Lighting studies

**First use in the kit.** Open **saddle** for a [WebGPU scene](../../demos/saddle/scene.ts) built from the first two reusable drawings. A studio panorama lights the physical materials. The key casts filtered shadows. The TSL glaze uses height for color, the analytic normal for highlights and the original chart coordinates for the grid. A narrow contact band follows the moving section. The [soft floor shadow](../../demos/saddle/shadow.ts) is a one-time approximation for this fixed saddle. It would need to change if the surface deformed. Orbiting and changing the section reuse it.

**Reflection experiment.** In **saddle**, orbit the surface and press **W** to switch between the original HDR lighting and the same lighting with extra window reflections. Set their strength in **Display**. The [procedural cube map](../../demos/saddle/reflections.ts) uses six 64 × 64 RGBA8 faces (96 KiB of texels) generated once. The TSL material samples it in the reflected view direction and adds the highlight before tone mapping. The soft edges and grazing response are artistic approximations. The map contains only the studio cards, so it cannot show the moving curve reflected in the surface.

Run `npm run dev` and open the following entries in the gallery. These are independent experiments in this repo. The two WebGL studies and the TSL study use Three.js r187 through the pinned `three-study` alias. The older gallery stays on its existing version.

| Study | What to try |
| --- | --- |
| [associate-family](../../demos/associate-family/main.ts) | Set 45°, turn on the normal and move it. Compare satin with matcap as you orbit. Try a plain backdrop lit by a panorama. The room here is drawn by a shader. |
| [lighting-study](../../demos/lighting-study/main.ts) | Move the key light low. Compare the shadow at 0° and 4° angular radius. Disable the wall and floor shadows separately. Switch on the gold sphere’s local capture and turn the knot. |
| [radiance-study](../../demos/radiance-study/main.ts) | In Studio, compare direct lighting, 48 probes and screen-space GI with the same camera. Try the amplified bounce view to see what the GI pass contributes. Turn off the floor reflection for a cleaner comparison. |

All three have light and dark versions of [Lagoon, Iris, Ember and Porcelain](../../demos/_shared/studies/palettes.ts). Treat the pairing as part of a palette’s definition. Check occluded markings, labels and highlights in both modes. The first two studies accept local 2∶1 HDR, PNG and JPEG images. The included HDR is an understated studio.

## What the comparisons tell us

**For a mathematical explanation, start with the curve and its contrast.** In the associate family the marked curve should read all the way through the deformation. Broad light sources, analytic normals and the fine grid do most of the work. A two-sided estimate of sky visibility darkens folds as the surface moves. This is approximate occlusion. It cannot scatter color between surfaces. Check the metric and the displayed distances with `node scripts/validate-associate.ts`.

**For a room, start with the direction and size of the light.** The trefoil uses a depth map, estimates the distance to occluders and widens the filter on distant receivers. Soft contact shading and the darkening between strands are approximations. The local cube capture on the gold sphere takes six additional views, so leave it off unless the viewer can see the reflected subject. A bright environment can wash out the very cast shadow we want to teach with.

**For interleaved geometry, the Hopf study is our first lighting reference.** Large rectangular lights trace the fibers. One smaller spot casts the shadow. The [TSL material](../../demos/radiance-study/fibers.ts) maps strand coordinates to pigment, roughness and metalness over a physical clearcoat. The centerlines are stereographic images of Hopf circles. The varying thickness is an illustration choice that preserves the gaps around the inner turn.

## Which light transport do we need?

| Technique | Best use here | Limitation |
| --- | --- | --- |
| [Filtered environment](https://threejs.org/docs/pages/PMREMGenerator.html) | A controllable highlight on a moving surface. Use shaped softboxes for legibility or an HDR for varied reflections. Choose the visible [background independently](https://threejs.org/docs/pages/Scene.html). | One distant environment cannot encode nearby moving objects or cast a room shadow by itself. |
| [Matcap](https://threejs.org/docs/pages/MeshMatcapMaterial.html) | A view-relative illustration with an authored highlight, useful for inspecting curvature. | The baked light stays with the viewer. The subject ignores the scene’s light directions. |
| [Single diffuse probe](https://threejs.org/docs/pages/LightProbe.html) | A compact directional summary of diffuse light around one object. | One location. Adding it to the same HDR fill can count that light twice. |
| [Probe grid](https://threejs.org/docs/pages/LightProbeGrid.html) | Baked, spatially varying diffuse light, including off-camera walls. The Hopf study captures the empty room at 4 × 3 × 4 sites and lights the fibers from that bake. | Rebake after changing the room. A moving object omitted from the bake receives light but leaves no color in it. Keep receivers inside the volume. |
| [Screen-space GI](https://threejs.org/docs/pages/SSGINode.html) | Live color transfer and occlusion between nearby strands. The [pipeline](../../demos/radiance-study/pipeline.ts) combines the diffuse contribution with the shaded image before temporal antialiasing. | Missing off-screen information, noise and history artifacts. Inspect during movement. The diagnostic view multiplies the color transfer by three. |
| [Ground-truth ambient occlusion](https://threejs.org/docs/pages/GTAONode.html) | A possible cheaper comparison if separation between sheets matters more than color transfer. | Only estimates occlusion. Do not blindly stack it on top of SSGI’s occlusion. |
| [Light maps](https://threejs.org/docs/pages/MeshStandardMaterial.html) | Bake complex lighting into a fixed architectural set and reuse it. | Requires surface coordinates and a bake. Poor fit for changing geometry. |
| [Planar reflection](https://threejs.org/docs/pages/ReflectorNode.html) | The Hopf floor renders a reflected view at half resolution and softens it with mipmapped bicubic sampling. | An additional view for a single plane. [Screen-space reflections](https://threejs.org/examples/webgpu_postprocessing_ssr_denoise.html) work on curved receivers but lose hidden detail. |
| [Path tracing](https://github.com/gkjohnson/three-gpu-pathtracer) | A future reference for checking indirect light, transmission and physical depth of field on a settled scene. | Accumulation restarts after changes. Procedural node materials need an explicit equivalent. None of these studies uses it. |

## Camera and measurement

The Hopf camera uses a 36 mm film gauge. The 24–105 mm slider moves the camera to preserve framing at the center while changing perspective. The focus offset is measured from the target plane in world units. [DepthOfFieldNode](https://threejs.org/docs/pages/DepthOfFieldNode.html) approximates blur from depth, with an artistic falloff. Exposure multiplies scene brightness before ACES tone mapping. These controls do not simulate a calibrated lens, aperture, shutter or ISO. Keep the whole object sharp when viewers need to compare distant points.

A short local check in headless Chrome on Apple Metal 3 at 1080 × 706 delivered about 60 animation callbacks per second for direct, probe and SSGI views while orbiting. Each check used 60 intervals after 1.2 seconds of warmup. This measures presentation cadence at the browser’s cap. It cannot rank GPU costs or predict sustained performance on other hardware. The WebGL 2 fallback also rendered the TSL study in Chromium. Before selecting a library default, measure GPU time, initial compilation, probe bake latency and temporal stability on target devices.
