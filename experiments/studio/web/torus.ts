import * as T from 'three-study/webgpu'
import { color, instancedArray, mix, normalView, storage, uniform, uint, varying, vertexIndex } from 'three-study/tsl'
import { ocean, webgpu } from '../../../demos/_shared/studies/field.ts'
import { m, n, R, r } from '../../../demos/torus-pde/model.ts'
import { surface } from '../../../demos/torus-pde/gpu.ts'
import { page } from './page.ts'

const p = page({ title: 'A field on a <i>torus</i>', about: 'The same step around the outer rim travels farther than it does near the hole.' })
const canvas = p.canvas('Heat, waves or reaction on one GPU field')
const renderer = await webgpu(canvas, document.createElement('p')), sim = surface(renderer)
const law = p.choice('Equation', ['Heat', 'Waves', 'Reaction']), geometry = p.choice('Solver', ['Induced', 'Flat'])
const display = p.choice('Display', ['Both', 'Surface', 'Chart'])
const rate = p.slider('Steps/s', { min: 2, max: 900, value: 100, step: 2, format: String })
const contrast = p.slider('Contrast', { min: .2, max: 6, value: 1.5 }), spin = p.slider('Spin', { min: 0, max: .6, value: .12 })
const gain = uniform(1), kind = uniform(0)
const copy = instancedArray(n*m, 'vec2'), saved = storage(copy.value, 'vec2', n*m).toReadOnly()
function material(chart: boolean, field = sim.field) {
  const mat = new T.MeshBasicNodeMaterial()
  const x = vertexIndex.mod(uint(n+1)).mod(uint(n)), j = vertexIndex.div(uint(n+1))
  const s = varying(field.element((chart ? uint(m).sub(j) : j).mod(uint(m)).mul(uint(n)).add(x)))
  const wave = s.x.mul(gain).mul(4)
  const shade = mix(color('#101a33'), mix(color('#24bcf6'), color('#ffb453'), wave.greaterThan(0).select(1, 0)), wave.abs().min(1))
  const base = kind.equal(1).select(shade, ocean(kind.equal(2).select(s.y.mul(2.2), s.x).mul(gain)))
  mat.colorNode = chart ? base : base.mul(normalView.z.mul(.68).add(.32))
  return mat
}
const world = new T.Scene(), camera = new T.OrthographicCamera(-3.2, 3.2, 3.2, -3.2, .1, 20); camera.position.z = 8
const ring = new T.Mesh(new T.TorusGeometry(R, r, m, n), material(false)), plane = new T.Mesh(new T.PlaneGeometry(6.4, 4, n, m), material(true))
const live = plane.material, frozen = material(true, saved)
world.add(ring, plane)

// A new problem restarts the evolution. These are commands, not derived values.
let due = 0, angle = .36
const resume = () => { sim.cancel(); plane.material = live; freeze.textContent = 'Freeze chart' }
const freeze = p.button('Freeze chart', async () => {
  if (sim.pending || plane.material === frozen) return resume()
  const frame = await sim.capture(); if (!frame) return
  copy.value.array.set(frame.data); copy.value.needsUpdate = true; plane.material = frozen; freeze.textContent = 'Resume chart (step '+frame.step+')'
})
p.step('restart', [law, geometry], (l, g) => { resume(); kind.value = ['Heat','Waves','Reaction'].indexOf(l); sim.reset(kind.value, g === 'Flat'); if (kind.value === 2) sim.advance(500); due = 0 })
p.step('contrast', [contrast], c => { gain.value = c })
p.step('layout', [display], d => { const both = d === 'Both'
  ring.visible = d !== 'Chart'; plane.visible = d !== 'Surface'
  ring.position.y = both ? 1.34 : 0; plane.position.y = both ? -1.88 : 0; ring.scale.setScalar(both ? .64 : 1); plane.scale.setScalar(both ? .62 : 1) })
p.tick(dt => {
  due += dt*rate.value/2; const pairs = Math.floor(due); due -= pairs; sim.advance(pairs)
  angle += dt*spin.value; ring.rotation.set(-.86, 0, angle)
})
p.onFrame(() => { const w = canvas.clientWidth, h = canvas.clientHeight
  if (w && h && (renderer.domElement.width !== Math.round(w*2) || renderer.domElement.height !== Math.round(h*2))) { renderer.setPixelRatio(2); renderer.setSize(w, h, false); camera.left = -3.2*w/h; camera.right = 3.2*w/h; camera.updateProjectionMatrix() }
  renderer.render(world, camera) })
Object.assign(window, { p, law, geometry, sim, rate })
