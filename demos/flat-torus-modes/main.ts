import * as T from 'three-study/webgpu'
import { abs, cos, mix, positionLocal, sin, smoothstep, uniform, uv } from 'three-study/tsl'
import { sheet } from 'kit/three'
import { lab, slider } from '../_shared/studies/lab.ts'
import { movingStage } from '../_shared/studies/moving-stage.ts'
import { frequency, wave } from './model.ts'
import './style.css'

const page = lab({
  title: 'The sound of a <em>flat</em> torus',
  description:
    'A rectangle with opposite sides joined fits in the 3-sphere without stretching. Here is one of its pure tones, carried into our own space as the 3-sphere turns.',
  sidebar:
    slider('m', 'Waves around the first circle', 0, 10, 3) +
    slider('n', 'Waves around the second circle', 0, 10, 3) +
    slider('shape', 'Shape', 0.05, 0.95, 0.8, 0.01),
  controls:
    slider('amplitude', 'Amplitude', 0, 3, 0.75, 0.01) +
    slider('turning', 'Turning', 0, 1, 0.1, 0.01),
  hint: 'Drag to orbit',
  math: `<h2>Standing waves on the flat torus</h2>
  <div class="formula">(r₁ eⁱˢ, r₂ eⁱᵗ), &nbsp; r₁² + r₂² = 1</div>
  <p>These points of the 3-sphere form a torus whose metric is r₁² ds² + r₂² dt². The coefficients are constant, so it is flat.</p>
  <p>Its pure tones are products of cosines, one around each circle.</p>
  <div class="formula">f = cos(ms) cos(nt), &nbsp; ω² = m²/r₁² + n²/r₂²</div>
  <p>The frequency depends on the radii. Waves around the shorter circle are shorter, so they vibrate faster. Compare (3, 0) with (0, 3).</p>
  <p>The wave moves each point along the normal of the torus inside the 3-sphere. Then the 3-sphere turns and is projected to space, which bends the torus but keeps every angle.</p>`,
})
const stage = await movingStage(page.canvas, { eye: [4.5, 5.5, 9], floor: -3.6 })

const settings = { m: uniform(0), n: uniform(0), height: uniform(0) }
const material = new T.MeshPhysicalNodeMaterial({
  roughness: 0.3,
  clearcoat: 0.8,
  side: T.DoubleSide,
})
const f = cos(
  uv()
    .x.mul(2 * Math.PI)
    .mul(settings.m),
)
  .mul(
    cos(
      uv()
        .y.mul(2 * Math.PI)
        .mul(settings.n),
    ),
  )
  .mul(settings.height)
const strength = smoothstep(0, 0.13, abs(f))
const rest = new T.Color(0xe9e1cf)
const hue = f
  .greaterThan(0)
  .select(mix(rest, new T.Color(0xe0522d), strength), mix(rest, new T.Color(0x176f9c), strength))
// Level curves of f at odd multiples of 0.015.
const contours = smoothstep(0.96, 0.995, abs(sin(f.mul(Math.PI / 0.03))))
material.colorNode = mix(hue, new T.Color(0xffffff), contours.mul(0.5))
material.maskNode = positionLocal.length().lessThan(8)

const mesh = sheet(wave(3, 3, 0.8, 0, 0), { samples: [193, 193], material })
mesh.scale.setScalar(1.25)
mesh.castShadow = mesh.receiveShadow = true
stage.scene.add(mesh)

const defaults = { m: 3, n: 3, shape: 0.8, amplitude: 0.75, turning: 0.1 }
page.el('reset').onclick = () => {
  for (const [id, value] of Object.entries(defaults)) {
    page.input(id).value = String(value)
    page.output(id)
  }
  phase = angle = 0
  stage.resetView()
  page.invalidate()
}
stage.onOrbit(page.invalidate)

// Add up phase and angle, so that moving a slider never makes them jump.
let phase = 0
let angle = 0
page.start(seconds => {
  const m = page.value('m')
  const n = page.value('n')
  const shape = page.value('shape')
  phase += (seconds * frequency(m, n, shape)) / 4
  angle += seconds * 0.3 * page.value('turning')
  const height = 0.2 * page.value('amplitude') * Math.sin(phase)
  settings.m.value = m
  settings.n.value = n
  settings.height.value = height
  page.el('stats').textContent = 'ω = ' + frequency(m, n, shape).toFixed(2)
  mesh.update(wave(m, n, shape, height, angle))
  stage.render()
})
