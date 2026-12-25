import * as T from 'three-study/webgpu'
import { triangleMesh } from 'kit/mesh-fields'
import { prepare, requireComplete, solve } from 'kit/math/problems'
import { heatStops, scale } from '../../common/color.ts'
import { page } from '../../common/page.ts'
import { sphere } from '../../common/shapes.ts'
import { dot, stage } from '../../common/stage.ts'
import { backwardEulerHeat, meshMetric, sample } from '../index.ts'
import { meshDrawing } from '../drawing.ts'

const { canvas, choose, toggle, read } = page('Heat on a sphere · A',
  'The temperature starts as x and should decay like e⁻²ᵗ. Click the sphere to read it.')
const view = await stage(canvas)

function evolve(level: number) {
  const mesh = triangleMesh(sphere(level))
  const g = meshMetric(mesh)
  const initial = sample(mesh, x => x)
  const heat = prepare(g, backwardEulerHeat({ dt: 0.025 }))
  const at = (steps: number) => steps ? requireComplete(solve({ initial, steps }, heat)) : initial
  return { mesh, g, at }
}

const temperature = scale('temperature', [-1, 1], heatStops)
const lit = new T.MeshPhysicalNodeMaterial({ roughness: 0.4, clearcoat: 0.3 })
const flat = new T.MeshBasicNodeMaterial()
lit.colorNode = flat.colorNode = temperature

let model = evolve(3)
let u = model.at(0)
const surface = meshDrawing(model.mesh, { material: lit, fields: { temperature: u }, edges: 0x14283c })
const pin = dot(0.022, 0x111827)
view.scene.add(surface, pin)

let steps = 0
function show() {
  u = model.at(steps)
  surface.show(model.mesh, { temperature: u })
  const exact = sample(model.mesh, x => Math.exp(-2 * 0.025 * steps) * x)
  const error = model.mesh.field(u.coefficients().map((v, i) => v - exact.at(i)))
  read('Largest temperature', Math.max(...u.coefficients()).toFixed(4))
  read('Total heat', model.g.integral(u).toExponential(1))
  read('RMS error', Math.sqrt(model.g.inner(error, error) / model.g.area).toExponential(2))
  view.render()
}
view.onClick(surface, hit => {
  const p = surface.readHit(hit)
  pin.place(model.mesh.position(p))
  read('Temperature at the dot', u.evaluate(p).toFixed(4))
  view.render()
})
choose('Steps', [0, 4, 16, 32], 0, n => { steps = n; show() })
choose('Refinement', [2, 3, 4, 5], 3, level => { model = evolve(level); show() })
toggle('Lighting', true, on => { surface.material = on ? lit : flat; view.render() })
toggle('Edges', true, on => { surface.lines!.visible = on; view.render() })
show()
