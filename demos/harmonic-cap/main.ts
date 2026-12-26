import * as T from 'three-study/webgpu'
import { attribute, mix, uniform } from 'three-study/tsl'
import { edgeInk, gridInk, meshDrawing } from 'kit/three'
import { lab, slider, tabs } from '../_shared/studies/lab.ts'
import { movingStage } from '../_shared/studies/moving-stage.ts'
import { capChart, flatten, stereographicGap, type CapChart } from './model.ts'

const page = lab({
  title: 'Flattening a <em>cap</em>',
  description:
    'Fix the rim of a spherical cap on a circle and let the rest settle. The two coordinates u and v are then harmonic. Unless you warp the rim, their level curves cross at right angles.',
  sidebar:
    tabs('level', 'Triangles', ['Coarse', 'Medium', 'Fine']) +
    tabs('edges', 'Edges', ['Off', 'On']),
  controls:
    slider('height', 'Cut height', -0.8, 0.8, -0.3, 0.02) +
    slider('flat', 'Flatten', 0, 1, 0, 0.01) +
    slider('warp', 'Warp the rim', 0, 0.45, 0, 0.05),
  hint: 'Drag to orbit',
  math: `<h2>A chart from the rim alone</h2>
  <p>Cut a triangulated sphere at a height h and keep the top. Send the rim point at angle θ to angle θ + w sin 2θ on the unit circle. Then extend both coordinates into the cap by solving ∫∇u · ∇φ = 0 for every φ that vanishes on the rim.</p>
  <p>The Dirichlet energy ½∫|∇u|² + ½∫|∇v|² is at least the area π of the disk, with equality only for a conformal map. A round rim gives stereographic projection, so the energy is close to π and the lines cross at right angles. Warping the rim costs energy.</p>
  <p>The flat picture moves each vertex straight to its place (u, v).</p>`,
})
const stage = await movingStage(page.canvas, { eye: [2, 3.2, 5.4], floor: -1.02 })

const showEdges = uniform(0)
const material = new T.MeshPhysicalNodeMaterial({
  roughness: 0.4,
  clearcoat: 0.5,
  side: T.DoubleSide,
})
const lines = gridInk(attribute<'vec2'>('chart', 'vec2').mul(8), 2)
const painted = mix(new T.Color(0x23968f), new T.Color(0xffedc0), lines)
material.colorNode = mix(painted, new T.Color(0x0b2a33), edgeInk(1).mul(showEdges))

/** The chart as an array, so that the flattened mesh can use it too. */
function coordinates({ mesh, u, v }: CapChart) {
  return Float64Array.from({ length: 2 * mesh.vertices }, (_, i) => (i % 2 ? v : u).at(i >> 1))
}

let level = 3
let map = capChart(level, page.value('height'), page.value('warp'))
const surface = meshDrawing(map.mesh, { material, vertex: { chart: coordinates(map) } })
surface.castShadow = surface.receiveShadow = true
stage.scene.add(surface)

let shown = ''
function update() {
  const height = page.value('height')
  const warp = page.value('warp')
  const next = [level, height, warp].join()
  if (next !== shown) {
    map = capChart(level, height, warp)
    shown = next
    page.el('stats').textContent =
      map.mesh.triangles +
      ' triangles · energy/π = ' +
      (map.energy / Math.PI).toFixed(5) +
      (warp
        ? ''
        : ' · gap from stereographic projection ' + stereographicGap(map, height).toExponential(1))
  }
  surface.update(flatten(map, page.value('flat')), { vertex: { chart: coordinates(map) } })
}

page.bind(
  'level',
  choice => {
    level = choice + 2
  },
  1,
)
page.bind('edges', choice => {
  showEdges.value = choice
})
page.el('reset').onclick = () => {
  for (const [name, value] of [
    ['height', '-0.3'],
    ['flat', '0'],
    ['warp', '0'],
  ] as const) {
    page.input(name).value = value
    page.output(name)
  }
  stage.resetView()
  page.invalidate()
}
stage.onOrbit(page.invalidate)
page.toggle(false)
page.start(seconds => {
  if (seconds) {
    page.input('flat').value = String((page.value('flat') + seconds / 4) % 1)
    page.output('flat')
  }
  update()
  stage.render()
})
