import '../_shared/equations/study.css'
import './style.css'
import * as T from 'three-study/webgpu'
import { attribute, abs, color, fract, fwidth, mix, min, smoothstep, uniform } from 'three-study/tsl'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import type { Result } from './worker.ts'

document.title = 'Harmonic maps'
document.body.innerHTML = `<main>
<header><a href="../surface-paths/">← Surface paths</a><button id="why">The mathematics</button><a href="../ddg/">Discrete geometry →</a></header>
<article><h1>Harmonic <em>maps</em></h1><div class="tools">
<select id="shape" aria-label="Surface"><option value="cap">Hemisphere</option><option value="saddle">Saddle</option><option value="waves">Rippled disk</option><option value="plane">Flat disk</option></select>
<select id="weights" aria-label="Weights"><option>Cotangent weights</option><option>Uniform weights</option></select>
<select id="rings" aria-label="Resolution"><option value="8">8 rings</option><option value="16">16 rings</option><option selected value="32">32 rings</option><option value="64">64 rings</option></select></div></article>
<section><div><h3>Surface <span>Drag to rotate</span></h3><canvas aria-label="Surface with harmonic coordinates"></canvas></div>
<div><h3>Parameter disk <span>Fixed circular rim</span></h3><canvas aria-label="Planar harmonic map"></canvas></div></section>
<div class="tools panel">
<label>Boundary warp <output>0.00</output><input type="range" min="-90" max="90" value="0" step="5" id="warp"></label>
<select id="field" aria-label="Display"><option>Coordinate grid</option><option>Angle distortion</option><option>Relative area</option></select>
<label><input type="checkbox" id="grid" checked> Grid</label>
<label><input type="checkbox" id="wire"> Triangles</label>
<button id="reset">Reset</button></div>
<div id="guide"></div><div id="legend"></div><div role="status"></div><dl></dl>
<dialog><form method="dialog"><button>Close</button></form><h2>Two Dirichlet problems</h2>
<p>Click either drawing to follow a point. Each vertex gets two coordinates (u, v) in the disk. Interpolate them inside each triangle to sample a texture or draw the disk’s straight grid lines on the curved surface.</p>
<p>Try Flat disk, zero warp and Uniform weights. The triangles connect like a hexagonal lattice stretched to fit a circle. Equal neighbor weights preserve that sixfold pattern even under refinement. Cotangent weights use the physical triangle angles and recover the identity map on this disk.</p>
<p>Walk along the rim by arc length, scaled to one turn. Assign angle θ + w sin θ on the unit circle. Changing w crowds the boundary points on one side without changing their order.</p>
<p>Hold these values fixed and solve for two harmonic coordinates. Cotangent weights minimize the piecewise linear Dirichlet energy on the surface. Uniform weights average neighboring vertices and depend only on connectivity in the interior.</p>
<p>On the hemisphere with zero warp, compare to the exact map (x,y)/(1+z). The square grid pulls back to orthogonal curves in the smooth limit. The local area scale still changes from ¼ at the pole to 1 at the rim.</p>
<p>In each triangle use an orthonormal source frame. K is the ratio of the larger to the smaller singular value of the map. K = 1 preserves angles locally for an orientation-preserving map. Relative area divides the signed Jacobian by the mean area scale. Pink flags reversed or collapsed faces. The energy is half the integral of the squared gradient norms of both coordinates.</p></dialog>
</main>`
const el = (id: string) => document.getElementById(id)!
const select = (id: string) => el(id) as HTMLSelectElement
const input = (id: string) => el(id) as HTMLInputElement
const status = document.querySelector('[role=status]')!
el('why').onclick = () => document.querySelector('dialog')!.showModal()
const grid = uniform(1),
  wire = uniform(0)
const uv = attribute('chart', 'vec2'),
  b = attribute('bary', 'vec3'),
  paint = attribute('paint', 'vec3')
const freq = uv.mul(8),
  d = abs(fract(freq.add(0.5)).sub(0.5)).div(fwidth(freq).max(0.00001))
const line = smoothstep(0.32, 1.15, min(d.x, d.y)).oneMinus().mul(grid)
const pix = b.div(fwidth(b).max(0.00001))
const edge = smoothstep(0.05, 0.95, min(pix.x, min(pix.y, pix.z)))
  .oneMinus()
  .mul(wire)
const base = mix(mix(paint, color('#09263b'), edge), color('#fff1bf'), line)
async function view(canvas: HTMLCanvasElement, flat: boolean) {
  const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
  await renderer.init()
  renderer.setClearColor(0, 0)
  const world = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 30)
  camera.up.set(0, 0, 1)
  if (flat) {
    camera.up.set(0, 1, 0)
    camera.position.set(0, 0, 5)
  } else camera.position.set(2, -4, 3.4)
  camera.lookAt(0, 0, 0)
  const material = flat
    ? new T.MeshBasicNodeMaterial()
    : new T.MeshStandardNodeMaterial({ roughness: 0.72 })
  material.side = T.DoubleSide
  material.colorNode = base
  const object = new T.Mesh(new T.BufferGeometry(), material)
  const sun = new T.DirectionalLight(0xfff7e1, 2)
  sun.position.set(-2, -3, 5)
  world.add(object, sun, new T.HemisphereLight(0xfffaff, 0xbddeff, 1.6))
  object.visible = false
  const pin = new T.Mesh(
    new T.SphereGeometry(0.031, 24, 16),
    new T.MeshBasicMaterial({ color: 0xff3768 }),
  )
  pin.visible = false
  world.add(pin)
  const ray = new T.Raycaster(),
    down = new T.Vector2()
  canvas.addEventListener('pointerdown', (e) => down.set(e.clientX, e.clientY))
  canvas.onclick = (e) => {
    if (!object.visible || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return
    const r = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2((2 * (e.clientX - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height),
      camera,
    )
    const hit = ray.intersectObject(object)[0]
    if (!hit?.face || !hit.uv) return
    const pos = object.geometry.getAttribute('position')
    const corner = (i: number) => new T.Vector3().fromBufferAttribute(pos, i)
    const { a, b, c } = hit.face
    const weights = T.Triangle.getBarycoord(hit.point, corner(a), corner(b), corner(c), new T.Vector3())
    if (!weights) return
    for (const panel of panels) panel.mark(a, weights)
    el('guide').textContent =
      'Selected (u, v) = (' +
      hit.uv.x.toFixed(4) +
      ', ' +
      hit.uv.y.toFixed(4) +
      '). Rotate the surface if the point is hidden.'
  }
  function mark(a: number, w: T.Vector3) {
    const pos = object.geometry.getAttribute('position')
    pin.position.set(0, 0, 0)
    for (let j = 0; j < 3; j++)
      pin.position.addScaledVector(new T.Vector3().fromBufferAttribute(pos, a + j), w.getComponent(j))
    pin.visible = true
    render()
  }
  function render() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const scale = (flat ? 1.07 : 1.18) / Math.min(w, h)
    camera.left = -w * scale
    camera.right = w * scale
    camera.bottom = -h * scale
    camera.top = h * scale
    camera.updateProjectionMatrix()
    renderer.render(world, camera)
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  new ResizeObserver(() => {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    render()
  }).observe(canvas)
  const controls = flat
    ? null
    : new OrbitControls(camera as unknown as ConstructorParameters<typeof OrbitControls>[0], canvas)
  if (controls) {
    controls.enablePan = false
    controls.enableZoom = false
    ;(controls as unknown as T.EventDispatcher<{ change: {} }>).addEventListener('change', render)
  }
  function show({ mesh, chart, metrics }: Result) {
    const geo = new T.BufferGeometry(),
      n = mesh.faces.length
    const pos = new Float32Array(n * 3),
      coord = new Float32Array(n * 2),
      bary = new Float32Array(n * 3),
      rgb = new Float32Array(n * 3)
    const mode = select('field').selectedIndex
    const low = new T.Color('#5146aa'),
      middle = new T.Color('#26c8b2'),
      high = new T.Color('#ffac45'),
      tint = new T.Color()
    for (let k = 0; k < n; k++) {
      const i = mesh.faces[k]!,
        f = Math.floor(k / 3),
        u = chart.u[i]!,
        v = chart.v[i]!
      coord[2 * k] = u
      coord[2 * k + 1] = v
      bary[3 * k + (k % 3)] = 1
      if (flat) pos.set([u, v, 0], 3 * k)
      else pos.set(mesh.x.subarray(3 * i, 3 * i + 3), 3 * k)
      const j = metrics.area[f]!,
        ratio = metrics.ratio[f]!
      const value =
        mode === 0
          ? 0.4 * u + 0.55 * v
          : mode === 1
            ? Math.log2(ratio)
            : Math.log2((j * metrics.total) / metrics.mapped)
      if (j <= 0 || ratio >= 1e12) tint.set('#ff2567')
      else if (value < 0) tint.copy(middle).lerp(low, Math.min(1, -value))
      else tint.copy(middle).lerp(high, Math.min(1, value))
      tint.toArray(rgb, 3 * k)
    }
    for (const [name, arr, size] of [
      ['position', pos, 3],
      ['chart', coord, 2],
      ['bary', bary, 3],
      ['paint', rgb, 3],
    ] as const)
      geo.setAttribute(name, new T.BufferAttribute(arr, size))
    if (!flat) {
      const indexed = new T.BufferGeometry()
      indexed.setAttribute('position', new T.Float32BufferAttribute(mesh.x, 3))
      indexed.setIndex(new T.BufferAttribute(mesh.faces, 1))
      indexed.computeVertexNormals()
      const normals = indexed.getAttribute('normal'),
        dst = new T.BufferAttribute(new Float32Array(3 * n), 3)
      mesh.faces.forEach((i, k) => dst.setXYZ(k, normals.getX(i), normals.getY(i), normals.getZ(i)))
      geo.setAttribute('normal', dst)
      indexed.dispose()
    }
    geo.setAttribute('uv', geo.getAttribute('chart'))
    object.geometry.dispose()
    object.geometry = geo
    object.visible = true
    render()
  }
  return {
    show,
    render,
    mark,
    clear: () => {
      pin.visible = false
    },
    reset: () => controls?.reset(),
  }
}
const panels = await Promise.all(
  Array.from(document.querySelectorAll('canvas'), (c, i) => view(c, i === 1)),
)
let latest: Result | undefined, worker: Worker | undefined
function draw() {
  el('legend').textContent = [
    'The same grid on both surfaces. Pink marks flipped or collapsed faces.',
    'Teal K = 1   ·   amber K ≥ 2   ·   pink invalid',
    'Violet ≤ ½×   ·   teal 1×   ·   amber ≥ 2×   ·   pink invalid',
  ][select('field').selectedIndex]!
  if (latest) for (const p of panels) p.show(latest)
}
function solve() {
  worker?.terminate()
  const w = (worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
  status.textContent = 'Solving…'
  w.onerror = (e) => {
    status.textContent = e.message
  }
  w.onmessage = ({ data }: MessageEvent<Result | string>) => {
    if (w !== worker) return
    if (typeof data === 'string') {
      status.textContent = data
      return
    }
    latest = data
    for (const panel of panels) panel.clear()
    el('guide').textContent =
      'Click either view to match a point. ' +
      (select('weights').selectedIndex === 1
        ? 'Uniform weights follow the six sectors of this mesh. Try the flat disk to see the kinks.'
        : 'Cotangent weights use the angles of the surface triangles.')
    const { metrics: m, chart: c, error } = data
    const stats = {
      Triangles: m.area.length.toLocaleString(),
      Energy: m.energy.toFixed(6),
      'RMS log K': m.rms.toFixed(4),
      'Flipped / collapsed': m.flips + ' / ' + m.collapsed,
      'CG residual': c.residual.toExponential(1),
      ...(error === null
        ? {}
        : {
            [select('shape').value === 'plane' ? 'Max identity gap' : 'Max stereo gap']:
              error.toExponential(2),
          }),
    }
    document.querySelector('dl')!.innerHTML = Object.entries(stats)
      .map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>')
      .join('')
    status.textContent = ''
    draw()
  }
  w.postMessage({
    shape: select('shape').value,
    n: Number(select('rings').value),
    uniform: select('weights').selectedIndex === 1,
    warp: Number(input('warp').value) / 100,
  })
}
for (const k of ['shape', 'weights', 'rings', 'warp']) el(k).onchange = solve
input('warp').oninput = () => {
  document.querySelector('output')!.value = (Number(input('warp').value) / 100).toFixed(2)
}
el('field').onchange = draw
function style() {
  grid.value = Number(input('grid').checked)
  wire.value = Number(input('wire').checked)
  panels.forEach((p) => p.render())
}
for (const id of ['grid', 'wire']) el(id).onchange = style
el('reset').onclick = () => {
  for (const id of ['shape', 'weights', 'field']) select(id).selectedIndex = 0
  select('rings').value = '32'
  input('warp').value = '0'
  document.querySelector('output')!.value = '0.00'
  input('grid').checked = true
  input('wire').checked = false
  panels.forEach((p) => p.reset())
  style()
  solve()
}
solve()
