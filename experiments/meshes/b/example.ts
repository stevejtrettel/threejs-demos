import { MeshPhysicalNodeMaterial } from 'three-study/webgpu'
import { color, mix } from 'three-study/tsl'
import { backwardEulerHeat, closedSurface } from 'kit/math/discrete'
import { prepare, requireComplete, solve } from 'kit/math/problems'
import { heatStops, scale } from '../common/color.ts'
import { sphere } from '../common/shapes.ts'
import { conserve, flip, halfedges, triangles } from './index.ts'
import { edgeInk, meshDrawing } from './drawing.ts'

// Let heat spread on a sphere.
const { x, faces } = sphere(3)
const S = closedSurface({ x, faces })
const heat = prepare(S, backwardEulerHeat({ dt: 0.025 }))
const u = requireComplete(solve({ initial: S.sample(x => 1 + x), steps: 16 }, heat))

// Flip an edge and carry the heat across.
const H = halfedges(S.vertices, faces)
const values = u.coefficients()
conserve(flip(H, 0), x, values)

// The total has not changed.
const mesh = { x, faces: triangles(H) }
const T = closedSurface(mesh)
export const before = S.integral(u)
export const after = T.integral(T.field(values))

// Draw it with your own material.
const material = new MeshPhysicalNodeMaterial({ roughness: 0.4 })
material.colorNode = mix(scale('temperature', [0, 2], heatStops), color('black'), edgeInk())
export const surface = meshDrawing(mesh, { material, vertex: { temperature: values } })
