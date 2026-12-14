import * as T from 'three-study/webgpu'
import { mix, positionGeometry, uniform, varying, vec3, vertexIndex } from 'three-study/tsl'
import { lab, tabs, slider } from '../_shared/studies/lab.ts'
import { webgpu, ocean, resize } from '../_shared/studies/field.ts'
import { reactor } from './gpu.ts'
import { n, recipes, seed } from './model.ts'

const page = lab({
  title: 'Gray–<em>Scott</em>',
  description:
    'Two chemicals diffuse at different rates. Add a little of the second one and watch the reaction reshape its surroundings.',
  sidebar:
    tabs(
      'recipe',
      'Initial rates',
      recipes.map((r) => r.name),
    ) +
    tabs('view', 'Field', ['Activator', 'Nutrient', 'Relief']) +
    tabs('tool', 'Interaction', ['Seed', 'Erase', 'Rotate']),
  controls:
    slider('feed', 'Feed', 0.01, 0.08, 0.029, 0.0001) +
    slider('kill', 'Removal', 0.04, 0.075, 0.057, 0.0001) +
    slider('speed', 'Steps/s', 0, 1200, 400, 20),
  hint: 'Drag to seed the field',
  math: `<h2>Reaction and diffusion</h2><div class="formula">uₜ = 0.16 Δu − uv² + F(1 − u)<br>vₜ = 0.08 Δv + uv² − (F + k)v</div>
  <p>One unit of nutrient u and two of activator v become three units of v. Feed replaces depleted nutrient. Both chemicals flow out and activator also decays.</p>
  <p>The square repeats in both directions. A nine-point Laplacian weights axial neighbors by ⅔ and diagonal ones by ⅙, then subtracts 10/3 of the center. Each explicit step advances one model time unit.</p>
  <p>Presets start from the same seeds and run 1,200 steps. Restart shows the original seeds. Changing rates leaves the current concentrations intact. Relief raises the activator field.</p>`,
})
const { el, input, value, canvas } = page
const renderer = await webgpu(canvas, page.status),
  sim = reactor(renderer)
const world = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 12)
camera.position.z = 5
const material = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
const lift = uniform(0),
  nutrient = uniform(0)
const row = sim.field.element(vertexIndex)
material.positionNode = vec3(positionGeometry.xy, row.y.mul(lift))
material.colorNode = ocean(varying(mix(row.y.mul(2.7), row.x, nutrient)))
const mesh = new T.Mesh(new T.PlaneGeometry(2, 2, n - 1, n - 1), material)
world.add(mesh)
let ticks = 0,
  owed = 0,
  tool = 0,
  angle = -0.4
function rates() {
  sim.feed.value = value('feed')
  sim.kill.value = value('kill')
  for (const id of ['feed', 'kill']) page.output(id, value(id).toFixed(4))
}
function restart(pairs: number) {
  sim.upload(seed())
  sim.advance(pairs)
  ticks = 2 * pairs
  owed = 0
  page.invalidate()
}
function preset(i: number) {
  const r = recipes[i]!
  input('feed').value = String(r.feed)
  input('kill').value = String(r.kill)
  rates()
  restart(600)
}
function interaction(i: number) {
  tool = i
  page.select('tool', i)
  page.select('view', i === 2 ? 2 : nutrient.value)
  el('hint').textContent = ['Drag to seed the field', 'Drag to erase', 'Drag to rotate'][i]!
  canvas.style.cursor = i === 2 ? 'grab' : 'crosshair'
}
page.bind('recipe', preset)
page.bind('view', (i) => {
  nutrient.value = Number(i === 1)
  interaction(i === 2 ? 2 : 0)
})
page.bind('tool', interaction)
input('feed').oninput = input('kill').oninput = () => {
  page.select('recipe', -1)
  rates()
}
el('reset').onclick = () => restart(0)
let px = 0,
  py = 0
function drag(e: PointerEvent) {
  if (tool === 2) angle += (e.clientX - px) * 0.009
  else {
    const box = canvas.getBoundingClientRect(),
      steps = Math.ceil((Math.hypot(e.clientX - px, e.clientY - py) * n) / box.width / 4) || 1
    for (let j = 1; j <= Math.min(steps, 40); j++) {
      const t = j / Math.min(steps, 40)
      sim.paint(
        ((px + t * (e.clientX - px) - box.left) / box.width) * n,
        ((py + t * (e.clientY - py) - box.top) / box.height) * n,
        9,
        tool === 0,
      )
    }
  }
  px = e.clientX
  py = e.clientY
  page.invalidate()
}
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId)
  px = e.clientX
  py = e.clientY
  drag(e)
}
canvas.onpointermove = (e) => {
  if (canvas.hasPointerCapture(e.pointerId)) drag(e)
}
interaction(0)
preset(0)
page.start((dt) => {
  owed += (dt * value('speed')) / 2
  const pairs = Math.floor(owed)
  sim.advance(pairs)
  owed -= pairs
  ticks += 2 * pairs
  resize(renderer)
  const raised = tool === 2
  lift.value = raised ? 0.64 : 0
  mesh.rotation.set(raised ? -0.91 : 0, 0, raised ? angle : 0)
  mesh.scale.setScalar(raised ? 0.7 : 1)
  renderer.render(world, camera)
  el('stats').textContent = 't = ' + ticks.toLocaleString()
})
