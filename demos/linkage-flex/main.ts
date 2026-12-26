import * as T from 'three-study/webgpu'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import { cases, study, type Case } from './model.ts'
import './style.css'

document.title = 'Which linkages can move?'
document.body.innerHTML = `
<header><div class="kicker">Linkages &nbsp; / &nbsp; Local motion</div>
<h1>Which linkages can move?</h1>
<nav aria-label="Mechanism"></nav><a href="../linkage-branches/">Four poses →</a></header>
<main><canvas aria-label="Three-dimensional linkage. Drag to rotate and scroll to zoom."></canvas>
<button id="view">Reset view</button></main>
<footer><section><h2></h2><p></p><div id="counts"></div></section>
<section class="panel">
<div class="row"><button id="play">Play</button><label for="axis">Drive</label><select id="axis"></select><output></output></div>
<input type="range" min="-1" max="1" step=".001" value=".85" aria-label="Displacement">
<div class="row"><label><input type="checkbox" checked> Show linear prediction</label><button id="zero">Zero</button></div>
</section>
<section class="read"><div class="kicker">Largest fixed bar length error</div>
<div class="row"><span class="linear">Linear prediction</span><b id="linear"></b></div>
<div class="row"><span class="solved">Solid pose</span><b id="actual"></b></div>
</section></footer>`
const get = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!
const canvas = get<HTMLCanvasElement>('canvas')
const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100)
// The controls are typed against an older release of three.
type Camera = ConstructorParameters<typeof OrbitControls>[0]
type Events = { addEventListener(type: 'change', listener: () => void): void }
const controls = new OrbitControls(camera as unknown as Camera, canvas) as OrbitControls & Events
controls.enablePan = false
controls.minZoom = 0.45
controls.maxZoom = 6
scene.add(new T.HemisphereLight(0xfffdf8, 0xcbdbed, 1.45))
for (const [x, y, z, power] of [
  [4, 8, 5, 2.5],
  [-5, 2, -2, 2],
  [0, -4, 3, 0.65],
]) {
  const light = new T.DirectionalLight(0xfffcf6, power)
  light.position.set(x!, y!, z)
  scene.add(light)
}
const sphere = new T.SphereGeometry(1, 32, 20),
  cylinder = new T.CylinderGeometry(1, 1, 1, 20)
const metal = (color: string) =>
  new T.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.28 })
const gold = metal('#db9224'),
  ink = metal('#173449'),
  teal = metal('#00867f'),
  blue = metal('#386c9a')
const ghost = new T.MeshBasicMaterial({
  color: '#db553c',
  transparent: true,
  opacity: 0.64,
  depthWrite: false,
})
const root = new T.Group(),
  orientation = new T.Group()
orientation.add(root)
scene.add(orientation)
const up = new T.Vector3(0, 1, 0)
function vec(p: readonly number[]) {
  return new T.Vector3(p[0], p[1], p[2] ?? 0)
}
const axis = get<HTMLSelectElement>('#axis'),
  slider = get<HTMLInputElement>('[type=range]')
const toggle = get<HTMLInputElement>('[type=checkbox]'),
  play = get('#play')
let playing = false,
  phase = 0,
  dirty = true,
  last = 0
let update: () => void, resetView: () => void
function stop() {
  playing = false
  play.textContent = 'Play'
}
function select(key: Case) {
  stop()
  root.clear()
  const { graph, edges, rank, dimension, sample, limits, gap, blocked } = study(key)
  const [title, desc] = cases[key]
  get('h2').textContent = title
  get('p').textContent = desc
  get('#counts').textContent =
    graph.points.length +
    ' joints · ' +
    graph.bars.length +
    ' fixed bars · rank ' +
    rank +
    ' · nullity ' +
    dimension +
    (gap === undefined ? '' : ' · second-order gap ' + gap.toExponential(1))
  for (const button of document.querySelectorAll('nav button'))
    button.setAttribute('aria-pressed', String(button.textContent === title))
  axis.replaceChildren(
    ...limits.map(
      (_, i) => new Option((key === 'platform' ? 'Leg ' : 'Direction ') + (i + 1), String(i)),
    ),
  )
  axis.disabled = dimension === 1
  if (key === 'platform') axis.selectedIndex = 2
  toggle.checked = true
  slider.value = '.85'
  const box = new T.Box3().setFromPoints(graph.points.map(vec))
  const center = box.getCenter(new T.Vector3()),
    span = box.getSize(new T.Vector3())
  const width = Math.max(span.x, span.y, span.z)
  root.position.copy(center).negate()
  const r = key === 'cells' ? 0.034 : width * (key === 'web' ? 0.006 : 0.011)
  resetView = () => {
    orientation.rotation.x = key === 'web' || key === 'cells' ? 0 : -Math.PI / 2
    camera.position.set(
      ...((key === 'web' ? [0, 0, 1] : key === 'cells' ? [0.21, 0.37, 1] : [1.3, 1.05, 1.8]) as [
        number,
        number,
        number,
      ]),
    )
    camera.position.setLength(25)
    camera.zoom = 1
    controls.target.set(0, 0, 0)
    controls.update()
    resize()
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const ratio = w / h,
      size =
        key === 'cells'
          ? Math.max((width * 0.57) / ratio, 2.5)
          : (width * (key === 'web' ? 0.59 : 0.71)) / Math.min(1, ratio)
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    renderer.setSize(w, h, false)
    camera.left = -ratio * size
    camera.right = ratio * size
    camera.top = size
    camera.bottom = -size
    camera.updateProjectionMatrix()
    dirty = true
  }
  resizeCurrent = resize
  resetView()
  function drawing(predicted: boolean) {
    const group = new T.Group()
    root.add(group)
    const joints = graph.points.map((_, i) => {
      const pin = graph.pins.includes(i)
      const ball = new T.Mesh(sphere, predicted ? ghost : pin ? gold : ink)
      ball.scale.setScalar(r * (predicted ? 1.32 : pin ? 2.7 : 2.05))
      group.add(ball)
      return ball
    })
    const rods = edges.map((_, i) => {
      const material =
        i >= graph.bars.length
          ? gold
          : (key === 'cells' ? Math.floor(Math.max(...edges[i]!) / 3) % 2 : i % 2)
            ? teal
            : blue
      const rod = new T.Mesh(cylinder, predicted ? ghost : material)
      group.add(rod)
      return rod
    })
    return (p: number[][]) => {
      group.visible = !predicted || toggle.checked
      const xyz = p.map(vec)
      joints.forEach((j, i) => j.position.copy(xyz[i]!))
      rods.forEach((rod, i) => {
        const [a, b] = edges[i]!,
          d = xyz[b]!.clone().sub(xyz[a]!),
          length = d.length()
        rod.position.lerpVectors(xyz[a]!, xyz[b]!, 0.5)
        rod.quaternion.setFromUnitVectors(up, d.normalize())
        const radius = r * (predicted ? 0.4 : i >= graph.bars.length ? 1.22 : 1)
        rod.scale.set(radius, length, radius)
      })
    }
  }
  const pose = drawing(false),
    prediction = drawing(true)
  update = () => {
    let data
    try {
      data = sample(axis.selectedIndex, slider.valueAsNumber)
      get('p').textContent = desc
    } catch (e) {
      if (!(e instanceof RangeError)) throw e
      stop()
      get('p').textContent =
        'Solve unresolved. Showing the last successful pose. Move the slider toward zero.'
      return
    }
    pose(data.corrected)
    prediction(data.prediction)
    get('output').textContent = (data.h >= 0 ? '+' : '') + data.h.toFixed(3)
    get('#actual').textContent = blocked ? 'fixed' : data.actual.toExponential(2)
    get('#linear').textContent = data.linear.toExponential(2)
    dirty = true
  }
  update()
}
let resizeCurrent = () => {}
new ResizeObserver(() => resizeCurrent()).observe(canvas)
controls.addEventListener('change', () => {
  dirty = true
})
get('#view').onclick = () => resetView()
for (const key of Object.keys(cases) as Case[]) {
  const btn = document.createElement('button')
  btn.textContent = cases[key][0]
  btn.onclick = () => select(key)
  get('nav').append(btn)
}
play.onclick = () => {
  if (playing) return stop()
  playing = true
  phase = Math.asin(slider.valueAsNumber)
  play.textContent = 'Pause'
}
slider.oninput = () => {
  stop()
  update()
}
axis.onchange = toggle.onchange = () => update()
get('#zero').onclick = () => {
  stop()
  slider.value = '0'
  update()
}
select('cells')
async function start() {
  await renderer.init()
  renderer.setClearColor(0, 0)
  renderer.setAnimationLoop((time: number) => {
    if (playing) {
      phase += Math.min(50, time - last) * 0.001
      slider.value = String(Math.sin(phase))
      update()
    }
    last = time
    if (dirty) {
      renderer.render(scene, camera)
      dirty = false
    }
  })
}
start().catch(e => {
  get('p').textContent = 'Renderer unavailable. ' + String(e)
})
