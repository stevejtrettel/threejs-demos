import * as T from 'three-study/webgpu'
import { attribute, color, mix, uniform } from 'three-study/tsl'
import { gridInk } from 'kit/three'
import type { Vector } from 'kit/math/discrete'
import { requireComplete } from 'kit/math/problems'
import { page } from '../../common/page.ts'
import { hemisphere } from '../../common/shapes.ts'
import { dot, stage } from '../../common/stage.ts'
import { cotangentWeights, edgeLengths, extendHarmonically, halfedges, laplacian, onBoundary } from '../index.ts'
import { edgeInk, meshDrawing } from '../drawing.ts'

const { canvas, choose, toggle, read } = page('A harmonic chart · B',
  'Two harmonic functions u and v map the hemisphere to the unit disk. The lines are u and v held constant.')
const view = await stage(canvas)

/** Place the rim on the unit circle at the angle θ + w sin θ, then extend
 * both coordinates to harmonic functions. */
function chart(rings: number, warp: number) {
  const mesh = hemisphere(rings)
  const { x, faces } = mesh
  const H = halfedges(x.length / 3, faces)
  const K = laplacian(H, cotangentWeights(H, edgeLengths(H, x)).weights)
  const angles = Float64Array.from({ length: H.vertices }, (_, i) => {
    const angle = Math.atan2(x[3 * i + 1]!, x[3 * i]!)
    return angle + warp * Math.sin(angle)
  })
  const extend = (rim: Vector) => requireComplete(extendHarmonically(K, i => onBoundary(H, i), rim))
  const u = extend(angles.map(Math.cos))
  const v = extend(angles.map(Math.sin))
  const energy = (dirichlet(K, u) + dirichlet(K, v)) / 2
  const uv = Float64Array.from({ length: 2 * H.vertices }, (_, k) => (k % 2 ? v : u)[k >> 1]!)
  return { mesh, uv, energy }
}

function dirichlet({ stiffness }: ReturnType<typeof laplacian>, u: Vector) {
  const flow = new Float64Array(u.length)
  stiffness(u, flow)
  return flow.reduce((sum, f, i) => sum + f * u[i]!, 0)
}

const edges = uniform(0)
const material = new T.MeshPhysicalNodeMaterial({ roughness: 0.35, clearcoat: 0.4, side: T.DoubleSide })
const grid = mix(color('#2ba59a'), color('#fff1c9'), gridInk(attribute('uv', 'vec2').mul(8), 2))
material.colorNode = mix(grid, color(0x123440), edgeInk().mul(edges))

let map = chart(32, 0)
const surface = meshDrawing(map.mesh, { material, vertex: { uv: map.uv } })
const pin = dot(0.022, 0xe0245e)
view.scene.add(surface, pin)

let rings = 32
let warp = 0
function show() {
  map = chart(rings, warp)
  surface.show(map.mesh, { vertex: { uv: map.uv } })
  pin.visible = false
  read('Dirichlet energy', map.energy.toFixed(6))
  const { x } = map.mesh
  let gap = 0
  for (let i = 0; i < x.length / 3; i++) {
    const height = 1 + x[3 * i + 2]!
    gap = Math.max(gap, Math.hypot(map.uv[2 * i]! - x[3 * i]! / height, map.uv[2 * i + 1]! - x[3 * i + 1]! / height))
  }
  read('Distance from stereographic projection', warp ? '—' : gap.toExponential(2))
  view.render()
}
view.onClick(surface, hit => {
  const { face, weights } = surface.readHit(hit)
  const { x, faces } = map.mesh
  const corners = [0, 1, 2].map(k => faces[3 * face + k]!)
  const at = (values: Vector, size: number, k: number) =>
    corners.reduce((sum, i, j) => sum + weights[j]! * values[size * i + k]!, 0)
  pin.place([at(x, 3, 0), at(x, 3, 1), at(x, 3, 2)])
  read('(u, v) at the dot', '(' + at(map.uv, 2, 0).toFixed(4) + ', ' + at(map.uv, 2, 1).toFixed(4) + ')')
  view.render()
})
choose('Rings', [8, 16, 32, 64], rings, n => { rings = n; show() })
choose('Warp', [0, 0.4, 0.8], warp, w => { warp = w; show() })
toggle('Edges', false, on => { edges.value = Number(on); view.render() })
show()
