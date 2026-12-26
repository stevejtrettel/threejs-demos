import * as T from 'three-study/webgpu'
import { abs, mix, positionLocal, sin, smoothstep, uniform, uv, vec2 } from 'three-study/tsl'
import { gridInk, sheet } from 'kit/three'
import { lab, slider, tabs } from '../_shared/studies/lab.ts'
import { movingStage } from '../_shared/studies/moving-stage.ts'
import { strip } from './model.ts'

const page = lab({
  title: 'A Möbius strip with a <em>round</em> edge',
  description:
    'The dark edge of this strip is a perfect circle. Turn the 3-sphere it lives in. The edge stays a circle while the strip swells and passes through infinity.',
  sidebar: tabs('twists', 'Half twists', ['1', '3', '5', '7']),
  controls:
    slider('angle', 'Rotation', 0, 6.28, 0.35, 0.01) + slider('checkers', 'Checkers', 0, 20, 0),
  hint: 'Drag to orbit',
  math: `<h2>Lawson’s Möbius strip</h2>
  <div class="formula">(cos u cos v, cos u sin v, sin u cos kv/2, sin u sin kv/2)</div>
  <p>Each v gives an arc of a great circle in the 3-sphere. After one trip around, the arc returns with its ends exchanged.</p>
  <p>With one half twist the arcs can be full half circles. Their ends then trace a single great circle, and stereographic projection sends circles to circles.</p>
  <p>With k = 3, 5 or 7 half twists the strip stops on the Clifford torus. Its edge is a (2, k) torus knot.</p>
  <p>The motion turns the 3-sphere rigidly before projecting. When part of the strip passes the projection point it runs off to infinity, and the drawing leaves out what is too far away.</p>`,
})
const stage = await movingStage(page.canvas, { eye: [3.7, 4, 9.6], floor: -2.6 })

const checkers = uniform(0)
const material = new T.MeshPhysicalNodeMaterial({
  roughness: 0.35,
  clearcoat: 0.8,
  side: T.DoubleSide,
})
const fromMiddle = abs(uv().x.sub(0.5)).mul(2)
const edge = smoothstep(0.955, 0.965, fromMiddle)
const color = mix(new T.Color(0x1f9a94), new T.Color(0xf0a24a), fromMiddle.mul(fromMiddle))
const lines = gridInk(uv().mul(vec2(10, 48)), 1)
material.colorNode = mix(
  mix(color, new T.Color(0x0b2a33), lines.mul(0.35)),
  new T.Color(0x150c12),
  edge,
)
// The pattern repeats after u → 1 - u, so it also matches where the strip closes up.
const checker = sin(
  checkers
    .mul(2 * Math.PI)
    .mul(uv().x.sub(0.5))
    .add(Math.PI / 2),
).mul(
  sin(
    checkers
      .mul(4 * Math.PI)
      .mul(uv().y)
      .add(Math.PI / 2),
  ),
)
material.maskNode = positionLocal
  .length()
  .lessThan(12)
  .and(checker.greaterThan(-0.05).or(edge.greaterThan(0.5)))

let halfTwists = 1
const mesh = sheet(strip(halfTwists, 0), { samples: [65, 257], material })
mesh.castShadow = mesh.receiveShadow = true
stage.scene.add(mesh)

page.bind('twists', choice => {
  halfTwists = 2 * choice + 1
})
page.el('reset').onclick = () => {
  setAngle(0.35)
  stage.resetView()
}
stage.onOrbit(page.invalidate)

let angle = page.value('angle')
page.input('angle').addEventListener('input', () => {
  angle = page.value('angle')
})
function setAngle(value: number) {
  angle = value % (2 * Math.PI)
  page.input('angle').value = String(angle)
  page.output('angle', angle.toFixed(2))
  page.invalidate()
}

page.start(seconds => {
  if (seconds) setAngle(angle + seconds / 10)
  checkers.value = page.value('checkers')
  mesh.update(strip(halfTwists, angle))
  stage.render()
})
