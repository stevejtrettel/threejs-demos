import * as T from 'three-study/webgpu'
import { color, mix, uniform } from 'three-study/tsl'
import { backwardEulerHeat, closedSurface, piecewiseLinear, reconstruct } from 'kit/math/discrete'
import { prepare, requireComplete, solve } from 'kit/math/problems'
import { triangleMesh } from 'kit/mesh-fields'
import { heatStops, scale } from '../../common/color.ts'
import { page } from '../../common/page.ts'
import { sphere } from '../../common/shapes.ts'
import { dot, stage } from '../../common/stage.ts'
import { edgeInk, meshDrawing } from '../drawing.ts'

const { canvas, choose, toggle, read } = page('Heat on a sphere · B',
  'The temperature starts as x and should decay like e⁻²ᵗ. Click the sphere to read it.')
const view = await stage(canvas)

function evolve(level: number) {
  const mesh = sphere(level)
  const S = closedSurface(mesh)
  const initial = S.sample(x => x)
  const heat = prepare(S, backwardEulerHeat({ dt: 0.025 }))
  const at = (steps: number) => steps ? requireComplete(solve({ initial, steps }, heat)) : initial
  return { mesh, S, at }
}

const edges = uniform(1)
const temperature = mix(scale('temperature', [-1, 1], heatStops), color(0x14283c), edgeInk().mul(edges))
const lit = new T.MeshPhysicalNodeMaterial({ roughness: 0.4, clearcoat: 0.3 })
const flat = new T.MeshBasicNodeMaterial()
lit.colorNode = flat.colorNode = temperature

let model = evolve(3)
let u = model.at(0)
const surface = meshDrawing(model.mesh, { material: lit, vertex: { temperature: u.coefficients() } })
const pin = dot(0.022, 0x111827)
view.scene.add(surface, pin)

let steps = 0
function show() {
  u = model.at(steps)
  surface.recolor({ vertex: { temperature: u.coefficients() } })
  const { S } = model
  const exact = S.sample(x => Math.exp(-2 * 0.025 * steps) * x)
  const error = S.field(u.coefficients().map((v, i) => v - exact.at(i)))
  read('Largest temperature', Math.max(...u.coefficients()).toFixed(4))
  read('Total heat', S.integral(u).toExponential(1))
  read('RMS error', Math.sqrt(S.mass(error).pair(error) / S.area).toExponential(2))
  view.render()
}
view.onClick(surface, hit => {
  const p = surface.readHit(hit)
  const mesh = triangleMesh(model.mesh)
  pin.place(mesh.position(mesh.point(p.face, p.weights)))
  const value = reconstruct(u, piecewiseLinear()).evaluate({ surface: model.S, ...p })
  read('Temperature at the dot', value.toFixed(4))
  view.render()
})
choose('Steps', [0, 4, 16, 32], 0, n => { steps = n; show() })
choose('Refinement', [2, 3, 4, 5], 3, level => {
  model = evolve(level)
  surface.show(model.mesh)
  show()
})
toggle('Lighting', true, on => { surface.material = on ? lit : flat; view.render() })
toggle('Edges', true, on => { edges.value = Number(on); view.render() })
show()
