import * as T from 'three-study/webgpu'
import { attribute, color, mix, vec2 } from 'three-study/tsl'
import { gridInk } from 'kit/three'
import { triangleMesh } from 'kit/mesh-fields'
import { requireComplete } from 'kit/math/problems'
import { page } from '../../common/page.ts'
import { hemisphere } from '../../common/shapes.ts'
import { dot, stage } from '../../common/stage.ts'
import { harmonicExtension, meshMetric, sample } from '../index.ts'
import { meshDrawing } from '../drawing.ts'

const { canvas, choose, toggle, read } = page('A harmonic chart · A',
  'Two harmonic functions u and v map the hemisphere to the unit disk. The lines are u and v held constant.')
const view = await stage(canvas)

/** Place the rim on the unit circle at the angle θ + w sin θ, then extend
 * both coordinates to harmonic functions. */
function chart(rings: number, warp: number) {
  const mesh = triangleMesh(hemisphere(rings))
  const g = meshMetric(mesh)
  const rim = (f: (angle: number) => number) => sample(mesh, (x, y) => {
    const angle = Math.atan2(y, x)
    return f(angle + warp * Math.sin(angle))
  })
  const u = requireComplete(harmonicExtension(g, rim(Math.cos)))
  const v = requireComplete(harmonicExtension(g, rim(Math.sin)))
  const energy = (g.dirichlet(u, u) + g.dirichlet(v, v)) / 2
  return { mesh, u, v, energy }
}

const material = new T.MeshPhysicalNodeMaterial({ roughness: 0.35, clearcoat: 0.4, side: T.DoubleSide })
const uv = vec2(attribute('u', 'float'), attribute('v', 'float'))
material.colorNode = mix(color('#2ba59a'), color('#fff1c9'), gridInk(uv.mul(8), 2))

let map = chart(32, 0)
const surface = meshDrawing(map.mesh, { material, fields: { u: map.u, v: map.v }, edges: 0x123440 })
surface.lines!.visible = false
const pin = dot(0.022, 0xe0245e)
view.scene.add(surface, pin)

let rings = 32
let warp = 0
function show() {
  map = chart(rings, warp)
  surface.show(map.mesh, { u: map.u, v: map.v })
  pin.visible = false
  read('Dirichlet energy', map.energy.toFixed(6))
  const { x } = map.mesh.geometry()
  const gap = map.u.coefficients().map((u, i) =>
    Math.hypot(u - x[3 * i]! / (1 + x[3 * i + 2]!), map.v.at(i) - x[3 * i + 1]! / (1 + x[3 * i + 2]!)))
  read('Distance from stereographic projection', warp ? '—' : Math.max(...gap).toExponential(2))
  view.render()
}
view.onClick(surface, hit => {
  const p = surface.readHit(hit)
  pin.place(map.mesh.position(p))
  read('(u, v) at the dot', '(' + map.u.evaluate(p).toFixed(4) + ', ' + map.v.evaluate(p).toFixed(4) + ')')
  view.render()
})
choose('Rings', [8, 16, 32, 64], rings, n => { rings = n; show() })
choose('Warp', [0, 0.4, 0.8], warp, w => { warp = w; show() })
toggle('Edges', false, on => { surface.lines!.visible = on; view.render() })
show()
