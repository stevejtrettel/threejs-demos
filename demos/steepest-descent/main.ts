import * as T from 'three-study/webgpu'
import { attribute, mix, vec2 } from 'three-study/tsl'
import { curve, surface } from 'kit/math'
import { arrows, gridInk, sheet, tube } from 'kit/three'
import { lab, slider, tabs } from '../_shared/studies/lab.ts'
import { movingStage } from '../_shared/studies/moving-stage.ts'
import { D, downhill, heights, landscape } from './model.ts'

const names = Object.keys(heights) as (keyof typeof heights)[]
const page = lab({
  title: 'The steepest way <em>down</em>',
  description:
    'Below the landscape lies its map. Each arrow is minus the gradient of the height. The path follows the arrows, and on the map it crosses every height line at a right angle.',
  sidebar:
    tabs('height', 'Landscape', names) + tabs('lengths', 'Arrows', ['Equal', 'True to scale']),
  controls:
    slider('x', 'Start x', -5, 5, 0.83, 0.01) +
    slider('y', 'Start y', -4, 4, 0.4, 0.01) +
    slider('a', 'a', 0.5, 4, 2, 0.05) +
    slider('b', 'b', 0.5, 4, 1.5, 0.05),
  hint: 'Drag to orbit',
  math: `<h2>The gradient lives on the map</h2>
  <div class="formula">(x′, y′) = −∇f(x, y)</div>
  <p>The gradient of a function of two variables is a vector in the plane of the map, not on the graph above it. It points in the direction in which f grows fastest and is perpendicular to the line of constant height. So the path of steepest descent crosses the height lines at right angles there.</p>
  <p>Along the path the height falls at the rate |∇f|², so the path slows down as the ground levels out and needs forever to reach the bottom. Here it stops when the slope is 1/1000, or at the edge of the map.</p>
  <p>Where the gradient is zero there is no direction to go. The arrow at such a place is drawn as a dot. Look for it at the pass between the two wells, or at the bottom of the valley. Start exactly on the ridge, at x = 0, and the path ends at the pass.</p>
  <div class="formula">hills: a (sin bx + sin by)/(1 + x² + y²)</div>`,
})
const stage = await movingStage(page.canvas, { eye: [4.5, 5.5, 9], floor: -2.4 })

const MAP = -3.6
const SPACING = 0.5
const samples = [201, 161] as const
const low = new T.Color(0x176f9c)
const high = new T.Color(0xf2e6c8)

/** Color by height, with a line at each quarter. The sheet needs a value `height` at each point. */
function heightLines() {
  const material = new T.MeshPhysicalNodeMaterial({
    roughness: 0.5,
    clearcoat: 0.2,
    side: T.DoubleSide,
  })
  const height = attribute<'float'>('height', 'float')
  const lines = gridInk(vec2(height.mul(4), 0.5))
  material.colorNode = mix(
    mix(low, high, height.mul(0.25).add(0.5).clamp()),
    new T.Color(0x10303f),
    lines.mul(0.7),
  )
  return material
}
const material = heightLines()
let land = landscape(heights.Hills, 2, 1.5)
const graph = sheet(land.graph, { samples, material })
const map = sheet(
  surface(D, (x, y) => [x, y, MAP]),
  { samples, material },
)
const values = new T.BufferAttribute(new Float32Array(samples[0] * samples[1]), 1)
for (const mesh of [graph, map]) mesh.geometry.setAttribute('height', values)

const line = curve([0, 1], s => [s, 0, 0])
const ink = { radius: 0.045, segments: 500, color: 0xff5017 }
const paths = [tube(line, ink), tube(line, ink)] as const
const ball = new T.SphereGeometry(0.13, 32, 24)
const paint = new T.MeshPhysicalNodeMaterial({ color: 0xffc44d, roughness: 0.25, clearcoat: 0.6 })
const balls = [new T.Mesh(ball, paint), new T.Mesh(ball, paint)] as const

/** The length of an arrow is an option of the drawing, so each choice has its own. */
const fields = [
  arrows([], { length: 0.8 * SPACING, anchor: 'middle', radius: 0.018, color: 0x14303c }),
  arrows([], { anchor: 'middle', radius: 0.018, color: 0x14303c }),
] as const

// Turn the model's z upward. Exchanging two coordinates would show its mirror image.
const model = new T.Group().add(graph, map, ...paths, ...balls, ...fields)
model.rotation.x = -Math.PI / 2
model.scale.setScalar(0.55)
model.position.y = 0.55
model.traverse(object => {
  object.castShadow = object.receiveShadow = true
})
stage.scene.add(model)

let height: (typeof heights)[keyof typeof heights] = heights.Hills
let equal = true
let time = 0
let path = land.descend([0, 0])
let solved = ''

/** Solve again if anything but the time has changed. */
function solve() {
  const [x, y, a, b] = ['x', 'y', 'a', 'b'].map(page.value) as [number, number, number, number]
  const question = [names.find(name => heights[name] === height), x, y, a, b].join()
  if (question === solved) return
  solved = question
  land = landscape(height, a, b)
  graph.update(land.graph)
  const z = graph.geometry.getAttribute('position')
  for (let k = 0; k < values.count; k++) values.setX(k, z.getZ(k))
  values.needsUpdate = true

  // One factor for the whole map keeps true lengths comparable.
  const field = downhill(land, SPACING, MAP + 0.05)
  fields[0].update(field)
  const longest = Math.max(...field.map(([, v]) => Math.hypot(...v)))
  const scale = longest > 0 ? (3 * SPACING) / longest : 1
  fields[1].update(field.map(([p, v]) => [p, [scale * v[0], scale * v[1], 0]]))

  path = land.descend([x, y])
  // The path is fast at first and slow at the end, so take small steps in time at first.
  const at = (s: number) => path.at(path.time * s ** 3)
  const lifted = curve([0, 1], s => {
    const p = at(s)
    return [p[0], p[1], land.at(p).z + 0.03]
  })
  const flat = curve([0, 1], s => {
    const p = at(s)
    return [p[0], p[1], MAP + 0.06]
  })
  const moves = Math.hypot(at(1)[0] - x, at(1)[1] - y) > 1e-3
  paths.forEach((tube, i) => {
    tube.visible = moves
    if (moves) tube.update(i === 0 ? lifted : flat)
  })
  time = 0
}

page.bind('height', index => {
  height = heights[names[index]!]
})
page.bind('lengths', index => {
  equal = index === 0
})
page.el('reset').onclick = () => {
  time = 0
  stage.resetView()
  page.invalidate()
}
stage.onOrbit(page.invalidate)
addEventListener('resize', page.invalidate)

page.start(seconds => {
  solve()
  fields[0].visible = equal
  fields[1].visible = !equal
  time += seconds
  // Rest at the end for a second, then start again.
  if (time > Math.min(path.time, 12) + 1) time = 0
  const p = path.at(Math.min(time, path.time))
  const { z, gradient } = land.at(p)
  balls[0].position.set(p[0], p[1], z + 0.03)
  balls[1].position.set(p[0], p[1], MAP + 0.06)
  page.el('stats').textContent =
    `height ${z.toFixed(3)} · slope ${Math.hypot(...gradient).toFixed(3)}`
  stage.render()
})
