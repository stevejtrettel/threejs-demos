import { MeshPhysicalNodeMaterial } from 'three-study/webgpu'
import { triangleMesh } from 'kit/mesh-fields'
import { prepare, requireComplete, solve } from 'kit/math/problems'
import { heatStops, scale } from '../common/color.ts'
import { sphere } from '../common/shapes.ts'
import { backwardEulerHeat, connectivity, flip, meshMetric, sample } from './index.ts'
import { meshDrawing } from './drawing.ts'

// Let heat spread on a sphere.
const mesh = triangleMesh(sphere(3))
const g = meshMetric(mesh)
const heat = prepare(g, backwardEulerHeat({ dt: 0.025 }))
const u = requireComplete(solve({ initial: sample(mesh, x => 1 + x), steps: 16 }, heat))

// Flip an edge and carry the heat across.
const edit = flip(connectivity(mesh), 0)
const v = edit.conserve(u)

// The total has not changed.
export const before = g.integral(u)
export const after = meshMetric(edit.after).integral(v)

// Draw it with your own material.
const material = new MeshPhysicalNodeMaterial({ roughness: 0.4 })
material.colorNode = scale('temperature', [0, 2], heatStops)
export const surface = meshDrawing(edit.after, { material, fields: { temperature: v }, edges: 'black' })
