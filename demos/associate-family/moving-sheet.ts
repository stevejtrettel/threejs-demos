import * as T from 'three-study/webgpu'
import { sample, surface, type Chart, type Pair } from 'kit/math'
import { sheet } from 'kit/three'
import { blend, extent, limit, normal, point } from './model.ts'

// The two endpoint surfaces form a basis. Keep a single cut mesh, including
// separate copies of the meridian at ±π, even when the two copies coincide.
export function movingSheet(chart: Chart, material: T.Material, samples: Pair) {
  let evaluations = 0
  const family = (angle: number) =>
    surface(chart, (u, v) => {
      evaluations++
      return point(u, v, angle)
    })
  const patch = sheet(family(0), { material, samples })
  const positions = patch.geometry.getAttribute('position') as T.BufferAttribute
  // DynamicDrawUsage forces an upload even on frames with no bend in r187.
  const c = (positions.array as Float32Array).slice()
  const d = new Float32Array(sample(family(limit), patch.plan).values)
  const normals = patch.geometry.getAttribute('normal')
  patch.plan.forEach((u, v, k) => normals.setXYZ(k, ...normal(u, v)))
  // |xy| ≤ cosh(extent), |z| ≤ hypot(π,extent) throughout the deformation.
  patch.geometry.boundingSphere = new T.Sphere(
    new T.Vector3(),
    Math.hypot(Math.cosh(extent), Math.PI, extent),
  )
  function update(theta: number) {
    blend(positions.array as Float32Array, c, d, theta)
    positions.needsUpdate = true
    // Raycasting consults this optional cache if a host has populated it.
    if (patch.geometry.boundingBox) patch.geometry.computeBoundingBox()
  }
  return {
    patch,
    update,
    get evaluations() {
      return evaluations
    },
  }
}
