import * as T from 'three-study/webgpu'
import { mix, smoothstep, color } from 'three-study/tsl'
import { surface } from 'kit/math'
import { insideBall, cut, sections, triangulate, type MeshPoint } from 'kit/geometry'
import { samplePath } from 'kit/paths'
import { gridInk } from 'kit/three'
import { pathTubes } from 'kit/three/path'
import { page } from './page.ts'
import { view3d } from './view.ts'
import { meshSheet, fieldValue, chartUV } from './mesh.ts'

// The mathematics
const I = [-1.25, 1.25] as const, level = -0.3
const X = surface(I, I, (u, v) => [u, v, u*v])
const K = (u: number, v: number) => -1 / (1 + u*u + v*v)**2
const circle = Math.sqrt(1/Math.sqrt(-level) - 1)          // exact contour in the chart

function sampled(n: number) {
  const patch = triangulate(X, { samples: [n, n] })
  return { patch, curvature: patch.sampleField(K), u: patch.sampleField(u => u), v: patch.sampleField((_, v) => v) }
}
function cutAt({ patch, curvature, u, v }: ReturnType<typeof sampled>, R: number) {
  const piece = cut(patch.mesh, insideBall(R))
  const field = piece.restrict(curvature)
  const uv = (p: MeshPoint) => patch.coordinates(piece.source(p))
  return { patch, piece, field, uv, chart: [piece.restrict(u), piece.restrict(v)] as const, rim: piece.rim, contour: sections(field, [level])[0]!.lines }
}

// The demo
const p = page({ title: 'When does the contour <i>break?</i>',
  about: 'The saddle z = xy inside a ball. The orange curve has Gaussian curvature −0.3. Shrink the ball and watch it split into four arcs.' })
const R = p.slider('Radius', { min: 0.88, max: 1.06, value: 0.96, step: 0.001 })
const n = p.choice('Grid', [9, 17, 33, 65, 129], 65)
const grid = p.step('sample', [n], sampled)
const answer = p.step('cut', [grid, R], cutAt)

const space = await view3d(p, { up: 'z', radius: 1.05, floor: -0.62, caption: 'Drag to orbit' })
const chart = p.plane(I, I, 'The same curves in the chart')

const glaze = new T.MeshPhysicalNodeMaterial({ side: T.DoubleSide, roughness: .42, clearcoat: .45, clearcoatRoughness: .35 })
const shade = mix(color('#143882'), color('#8ae4c5'), smoothstep(-1, -.2, fieldValue))
glaze.colorNode = mix(shade, color('#022e41'), gridInk(chartUV.mul(8), 1.2).mul(.45))
const cord = new T.MeshPhysicalNodeMaterial({ color: '#ff5116', roughness: .3, clearcoat: .5 })
const trim = new T.MeshPhysicalNodeMaterial({ color: '#0e4656', roughness: .35, metalness: .3 })

space.draw([answer], a => [
  meshSheet(a.piece.mesh, { material: glaze, field: a.field, chart: a.chart }),
  ...a.rim.map(l => pathTubes(l.path, { radius: .009, material: trim })),
  ...a.contour.map(l => pathTubes(l.path, { radius: .016, material: cord })),
])
chart.draw([answer], a => ({
  fill: a.rim.map(l => l.inChart(a.patch.coordinates)),
  exact: samplePath([0, 2*Math.PI], t => [circle*Math.cos(t), circle*Math.sin(t)], { closed: true }),
  contour: a.contour.map(l => l.inChart(a.uv)),
}))
p.readout('Pieces', [answer], a => a.contour.length + (a.contour.every(l => l.path.closed) ? ' loop' : ' arcs'))
Object.assign(window, { p, R, n, space, answer, T, meshSheet, glaze, pathTubes, cutAt, grid })
if (import.meta.hot) import.meta.hot.dispose(() => p.dispose())
