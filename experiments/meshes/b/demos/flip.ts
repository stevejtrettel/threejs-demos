import * as T from 'three-study/webgpu'
import { color, mix } from 'three-study/tsl'
import { backwardEulerHeat, closedSurface } from 'kit/math/discrete'
import { prepare, requireComplete, solve } from 'kit/math/problems'
import { heatStops, scale } from '../../common/color.ts'
import { page } from '../../common/page.ts'
import { sphere } from '../../common/shapes.ts'
import { rod, stage } from '../../common/stage.ts'
import { conserve, flip, halfedges, triangles } from '../index.ts'
import { edgeInk, meshDrawing } from '../drawing.ts'

const { canvas, choose, read } = page('One edge flip · B',
  'Heat has spread for a while. Click a triangle to flip its first edge and carry the temperature across.')
const view = await stage(canvas)

const { x, faces } = sphere(2)
const start = closedSurface({ x, faces })
const heat = prepare(start, backwardEulerHeat({ dt: 0.025 }))
const settled = requireComplete(solve({ initial: start.sample(x => 1 + x), steps: 16 }, heat))
const total = start.integral(settled)

let H = halfedges(start.vertices, faces)
let u = settled.coefficients()
let policy: 'interpolate' | 'conserve' = 'conserve'
const material = new T.MeshPhysicalNodeMaterial({ roughness: 0.45, flatShading: true })
material.colorNode = mix(scale('temperature', [0.4, 1.6], heatStops), color(0x14283c), edgeInk())
const surface = meshDrawing({ x, faces }, { material, vertex: { temperature: u } })
const mark = rod(0.012, 0x111827)
mark.visible = false
view.scene.add(surface, mark)

function show() {
  const mesh = { x, faces: triangles(H) }
  surface.show(mesh, { vertex: { temperature: u } })
  const S = closedSurface(mesh)
  read('Total heat', S.integral(S.field(u)).toFixed(6))
  read('Change since the start', (S.integral(S.field(u)) - total).toExponential(2))
  view.render()
}
view.onClick(surface, hit => {
  const { face } = surface.readHit(hit)
  const change = flip(H, H.first[face]!)
  if (policy === 'conserve') conserve(change, x, u)
  const [c, d] = change.added.map(v => x.subarray(3 * v, 3 * v + 3))
  mark.place([...c!], [...d!])
  mark.visible = true
  show()
})
choose('Transfer', ['interpolate', 'conserve'] as const, policy, choice => { policy = choice })
choose('Mesh', ['reset'], '', () => {
  H = halfedges(start.vertices, faces)
  u = settled.coefficients()
  mark.visible = false
  show()
})
show()
