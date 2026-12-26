import './style.css'
import * as T from 'three-study/webgpu'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import { fieldSheet } from 'kit/three/field'
import { pathTubes } from 'kit/three/path'
import { mapPath, svgPath } from 'kit/paths'
import { frameEdits } from 'kit/interactive'
import license from '../../kit/math/integrate/dop853-license.txt?raw'
import { experiment, smoothRim } from './model.ts'

document.title = 'Cutting a saddle · Geometry'
const root = document.createElement('main')
root.innerHTML = `
<header><small>Surface geometry &nbsp; / &nbsp; Level curves</small>
<h1>Cutting a <i>saddle</i></h1>
<p>Keep the part of <i>z = xy</i> inside a ball centered at the origin. How closely does the orange rim follow the sphere?</p></header>
<div class="controls"><label>Radius <output></output></label>
<input type="range" aria-label="Ball radius" min=".65" max="1.15" step=".025" value="1">
<label>Grid <select aria-label="Grid resolution"></select></label>
<label><input type="checkbox" id="wire" checked> Triangles</label>
<label><input type="checkbox" id="exact" checked> Exact rim</label></div>
<section>
<figure><h2>Cut surface</h2><canvas aria-label="Drag to rotate the cut saddle"></canvas></figure>
<figure><h2>In the chart</h2><svg viewBox="0 0 400 400" role="img" aria-label="The same edges and curves in chart coordinates"></svg></figure>
</section>
<div class="key"><span>Cut rim</span><span>Exact rim</span><span>Curvature contours</span><span>Geodesic</span></div>
<div class="metrics"><div>Triangles<strong id="faces"></strong></div><div>Rim length<strong id="length"></strong></div>
<div>Max radial error at vertices<strong id="error"></strong></div><div>Contour arcs or loops<strong id="lines"></strong></div></div>
<p>Drag the surface to rotate it. At radius 1 the outer circle lies just inside the smooth rim. Compare 17 × 17 with 65 × 65 to see the gaps close. Then shrink the ball to cut the circle into arcs.</p>
<details><summary>What is being measured?</summary>
<p>The color shows Gaussian curvature K = −1/(1 + x² + y²)². White contours trace the linear interpolation of its sampled values at levels −0.75, −0.5 and −0.3. The true levels are circles in the chart.</p>
<p>We interpolate x² + y² + z² at the vertices and cut at the squared radius. Each new edge lies on the mesh. The dashed curve uses the smooth equation x² + y² + x²y² = R². The reported error measures only the rim vertices. A chord can miss the sphere by more between its endpoints.</p>
<p>The geodesic starts at the origin with chart velocity (1, 2). Its endpoint is found on the recorded smooth trajectory. It can extend past the polygonal rim. We show it through the surface to keep it visible during rotation.</p>
<details><summary>DOP853 license</summary><pre></pre></details></details>`
document.body.append(root)
const el = (id: string) => root.querySelector<HTMLElement>('#' + id)!
root.querySelector('pre')!.textContent = license
const grid = root.querySelector('select')!
for (const n of [9, 17, 33, 65, 129])
  grid.add(new Option(n + ' × ' + n, String(n), false, n === 17))
const radius = root.querySelector<HTMLInputElement>('[type=range]')!
const wire = root.querySelector<HTMLInputElement>('#wire')!
const exact = root.querySelector<HTMLInputElement>('#exact')!
const chart = root.querySelector('svg')!
const canvas = root.querySelector('canvas')!
const scene = new T.Scene()
const camera = new T.OrthographicCamera(-1.25, 1.25, 1.25, -1.25, 0.1, 20)
camera.up.set(0, 0, 1)
camera.position.set(2, -4, 2.6)
const controls = new OrbitControls(
  camera as unknown as ConstructorParameters<typeof OrbitControls>[0],
  canvas,
) as OrbitControls & { addEventListener(type: 'change', fn: () => void): void; dispose(): void }
controls.enablePan = controls.enableZoom = false
const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: true })
const ready = renderer.init()
const update = experiment()
type Answer = ReturnType<typeof update>
const ink = new T.MeshBasicNodeMaterial({ color: 0x172238, depthTest: false, depthWrite: false })
const cream = new T.MeshBasicNodeMaterial({ color: 0xfffee7 })
const orange = new T.MeshBasicNodeMaterial({ color: 0xf05722 })
const pen = new T.LineBasicMaterial({ color: 0x10303d, transparent: true, opacity: 0.28 })
const palette = [
  [18, 53, 89],
  [17, 106, 130],
  [54, 157, 157],
  [141, 201, 178],
  [208, 231, 186],
] as const
const project = ([u, v]: readonly [number, number]) => [200 + 160 * u, 200 - 160 * v] as const

function draw({ patch, piece, field, rim, contours, error, path, radius: r }: Answer) {
  const sheet = fieldSheet(field, { range: [-1, -0.16], palette })
  const lines = new T.LineSegments(new T.WireframeGeometry(sheet.geometry), pen)
  sheet.add(lines)
  const tubes = [pathTubes(rim.path, { radius: 0.016, material: orange })]
  const arc = pathTubes(
    mapPath(path, ([x, y]) => [x, y, x * y]),
    { radius: 0.014, material: ink },
  )
  arc.children.forEach(child => (child.renderOrder = 2))
  const outline = svgPath(rim.inChart(patch.coordinates), project)
  let levels = ''
  for (const family of contours)
    for (const line of family.lines) {
      tubes.push(pathTubes(line.path, { radius: 0.009, material: cream, sides: 8 }))
      levels += svgPath(
        line.inChart(p => patch.coordinates(piece.source(p))),
        project,
      )
    }
  const { x, faces } = piece.mesh.geometry()
  const point = (i: number) => project([x[3 * i]!, x[3 * i + 1]!])
  let net = ''
  for (let i = 0; i < faces.length; i += 3)
    net += 'M' + point(faces[i]!) + 'L' + point(faces[i + 1]!) + 'L' + point(faces[i + 2]!) + 'Z'
  const [u, v] = project(path.points.at(-1)!)
  chart.innerHTML = `
    <path d="${outline}" fill="#75b9ab"/>
    <path class="wire" d="${net}" stroke="#18515c" stroke-width=".6" opacity=".45"/>
    <path d="M6 200H394M200 6V394" stroke="#31555b" stroke-width="1" opacity=".55"/>
    <path d="${levels}" stroke="#fffde8" stroke-width="2.8"/>
    <path d="${outline}" stroke="#f05722" stroke-width="4.5"/>
    <path class="exact" d="${svgPath(smoothRim(r), project)}" stroke="#59210e" stroke-width="1.6" stroke-dasharray="5 5"/>
    <path d="${svgPath(path, project)}" stroke="#172238" stroke-width="4"/>
    <circle cx="${u}" cy="${v}" r="4.8" fill="#172238"/>
    <circle cx="200" cy="200" r="4" fill="#172238"/>
    <text x="381" y="218">x</text><text x="207" y="18">y</text>`
  root.querySelector('output')!.value = r.toFixed(3)
  el('faces').textContent = String(piece.mesh.triangles)
  el('length').textContent = rim.length.toFixed(6)
  el('error').textContent = error.toExponential(3)
  el('lines').textContent = String(tubes.length - 1)
  scene.add(sheet, arc, ...tubes)
  return {
    lines,
    dispose() {
      scene.remove(sheet, arc, ...tubes)
      for (const tube of tubes) tube.dispose()
      arc.dispose()
      lines.geometry.dispose()
      sheet.dispose()
    },
  }
}

let art: ReturnType<typeof draw> | undefined,
  active = false,
  disposed = false
const frames = frameEdits<{ geometry: boolean }>(window, changes => {
  if (changes.geometry) {
    const next = draw(update(Number(grid.value), radius.valueAsNumber))
    art?.dispose()
    art = next
  }
  if (!art) return
  art.lines.visible = wire.checked
  root.classList.toggle('hideMesh', !wire.checked)
  root.classList.toggle('hideExact', !exact.checked)
  if (active) renderer.render(scene, camera)
})
const refresh = () => frames.edit({})
grid.onchange = radius.oninput = () => frames.edit({ geometry: true })
wire.onchange = exact.onchange = refresh
controls.addEventListener('change', refresh)
const resize = new ResizeObserver(() => {
  renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  renderer.setSize(canvas.clientWidth, canvas.clientWidth, false)
  refresh()
})
frames.edit({ geometry: true })
void ready.then(
  () => {
    if (disposed) return
    active = true
    resize.observe(canvas)
  },
  () => canvas.replaceWith('3D unavailable. The chart and measurements still work.'),
)
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    disposed = true
    frames.dispose()
    resize.disconnect()
    controls.dispose()
    art?.dispose()
    for (const material of [ink, cream, orange, pen]) material.dispose()
    void ready.then(
      () => renderer.dispose(),
      () => {},
    )
    root.remove()
  })
