import * as T from 'three-study/webgpu'
import { attribute, mix, uniform, vec3 } from 'three-study/tsl'
import type { Palette } from '../_shared/studies/palettes'

// Each fiber is a round circle. Rotate (cos t, (sin t + b)/a, b cos t/a)
// about z by phi, a² + b² = 1. These are stereographic images of the
// Hopf circles on a Clifford torus. The circle angle is not the S³ angle.
export function fibers() {
  const material = new T.MeshPhysicalNodeMaterial({
    clearcoat: 0.56,
    clearcoatRoughness: 0.18,
    ior: 1.52,
  })
  const color = () => uniform(new T.Color())
  const stops = [color(), color(), color()] as const
  const band = attribute('band', 'vec2')
  const gradient = mix(
    mix(stops[0], stops[1], band.x.mul(2).saturate()),
    stops[2],
    band.x.mul(2).sub(1).saturate(),
  )
  // Use the same strand coordinate for the pigment, alloy and polish.
  material.colorNode = mix(gradient, vec3(1, 0.56, 0.19), band.y)
  material.metalnessNode = mix(0.46, 0.97, band.y)
  material.roughnessNode = mix(0.255, 0.16, band.y)
  const count = 42,
    segments = 192,
    sides = 16,
    tau = Math.PI * 2
  const size = count * segments * sides
  const geo = new T.BufferGeometry()
  const xyz = new T.BufferAttribute(new Float32Array(3 * size), 3)
  const bands = new T.BufferAttribute(new Float32Array(2 * size), 2)
  const indices = new Uint32Array(size * 6)
  geo.setAttribute('position', xyz)
  geo.setAttribute('band', bands)
  const center = new T.Vector3(),
    offset = new T.Vector3(),
    axis = new T.Vector3(0, 0, 1)
  const { sin, cos } = Math
  function shape(eta: number) {
    const a = cos(eta),
      b = sin(eta)
    for (let i = 0; i < count; i++) {
      const phi = (tau * i) / count
      for (let j = 0; j < segments; j++) {
        const t = (tau * j) / segments
        center.set(cos(t), (sin(t) + b) / a, (b * cos(t)) / a)
        // Perpendicular separation of neighboring fibers is b*rho*dphi.
        const width = (((0.36 * b * (1 + b * sin(t))) / a) * tau) / count
        for (let k = 0; k < sides; k++) {
          const h = (tau * k) / sides
          const idx = (i * segments + j) * sides + k
          offset.set(
            a * cos(t) * cos(h) - b * sin(h),
            sin(t) * cos(h),
            b * cos(t) * cos(h) + a * sin(h),
          )
          offset
            .multiplyScalar(width)
            .add(center)
            .applyAxisAngle(axis, phi)
            .multiplyScalar((2.4 * a) / (1 + b))
          xyz.setXYZ(idx, offset.x, offset.y, offset.z)
          const u = 0.5 + 0.35 * sin(phi + 0.5) + 0.15 * cos(t)
          bands.setXY(idx, u, i % 14 === 0 || i % 14 === 1 ? 1 : 0)
          const v = (i * segments + ((j + 1) % segments)) * sides + k
          const step = ((k + 1) % sides) - k
          indices.set([idx, v, idx + step, v, v + step, idx + step], idx * 6)
        }
      }
    }
    xyz.needsUpdate = bands.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }
  geo.setIndex(new T.BufferAttribute(indices, 1))
  shape(0.78)
  const mesh = new T.Mesh(geo, material)
  mesh.castShadow = mesh.receiveShadow = true
  return {
    mesh,
    shape,
    paint(p: Palette) {
      stops.forEach((s, i) => s.value.set(p.stops[i]!))
    },
  }
}
