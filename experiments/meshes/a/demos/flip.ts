import * as T from 'three-study/webgpu'
import { triangleMesh, type MeshField } from 'kit/mesh-fields'
import { prepare, requireComplete, solve } from 'kit/math/problems'
import { heatStops, scale } from '../../common/color.ts'
import { page } from '../../common/page.ts'
import { sphere } from '../../common/shapes.ts'
import { rod, stage } from '../../common/stage.ts'
import { backwardEulerHeat, connectivity, flip, meshMetric, sample } from '../index.ts'
import { meshDrawing } from '../drawing.ts'

const { canvas, choose, read } = page('One edge flip · A',
  'Heat has spread for a while. Click a triangle to flip its first edge and carry the temperature across.')
const view = await stage(canvas)

const start = triangleMesh(sphere(2))
const heat = prepare(meshMetric(start), backwardEulerHeat({ dt: 0.025 }))
const settled = requireComplete(solve({ initial: sample(start, x => 1 + x), steps: 16 }, heat))
const total = meshMetric(start).integral(settled)

let u: MeshField = settled
let policy: 'interpolate' | 'conserve' = 'conserve'
const material = new T.MeshPhysicalNodeMaterial({ roughness: 0.45, flatShading: true })
material.colorNode = scale('temperature', [0.4, 1.6], heatStops)
const surface = meshDrawing(start, { material, fields: { temperature: u }, edges: 0x14283c })
const mark = rod(0.012, 0x111827)
mark.visible = false
view.scene.add(surface, mark)

function show() {
  surface.show(u.mesh, { temperature: u })
  read('Total heat', meshMetric(u.mesh).integral(u).toFixed(6))
  read('Change since the start', (meshMetric(u.mesh).integral(u) - total).toExponential(2))
  view.render()
}
view.onClick(surface, hit => {
  const { face } = surface.readHit(hit)
  const H = connectivity(u.mesh)
  const edit = flip(H, H.first[face]!)
  u = edit[policy](u)
  const { x } = u.mesh.geometry()
  const [c, d] = edit.added.map(v => x.subarray(3 * v, 3 * v + 3))
  mark.place([...c!], [...d!])
  mark.visible = true
  show()
})
choose('Transfer', ['interpolate', 'conserve'] as const, policy, choice => { policy = choice })
choose('Mesh', ['reset'], '', () => { u = settled; mark.visible = false; show() })
show()
