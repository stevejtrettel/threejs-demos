import * as T from 'three-study/webgpu'
import { radius } from './model.ts'

// Approximate the shadow of the fixed disk under a broad overhead light.
// Project each small area onto the floor. Its penumbra grows with clearance.
// Shared by all camera angles, with a narrower lobe at the two low points.
export function floorShadow() {
  const n = 192,
    width = 7,
    scale = n / width
  const density = new Float32Array(n * n)
  const step = radius / 48
  for (let i = -48; i <= 48; ++i) {
    for (let j = -48; j <= 48; ++j) {
      if (i * i + j * j > 48 * 48) continue
      const x = i * step,
        y = j * step
      const h = 0.055 + (radius * radius) / 2 + x * y
      const cx = n / 2 + (x + h * 0.17) * scale
      const cy = n / 2 + (y + h * 0.09) * scale
      const sigma = (0.028 + h * 0.47) * scale
      const d = 2.8 * sigma
      const energy = (step * scale) ** 2 / (2 * Math.PI * sigma * sigma * (1 + 1.2 * h))
      for (let row = Math.max(0, Math.floor(cy - d)); row <= Math.min(n - 1, cy + d); row++) {
        const k = energy * Math.exp(-0.5 * ((row - cy) / sigma) ** 2)
        for (let col = Math.max(0, Math.floor(cx - d)); col <= Math.min(n - 1, cx + d); col++) {
          const idx = row * n + col
          density[idx] = density[idx]! + k * Math.exp(-0.5 * ((col - cx) / sigma) ** 2)
        }
      }
    }
  }
  const bytes = new Uint8Array(n * n * 4)
  density.forEach((v, i) => {
    bytes[4 * i] = bytes[4 * i + 1] = bytes[4 * i + 2] = 255
    bytes[4 * i + 3] = 255 * (1 - Math.exp(-2.2 * v))
  })
  const map = new T.DataTexture(bytes, n, n)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  const material = new T.MeshBasicNodeMaterial({
    color: 0x152d35,
    map,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  })
  const floor = new T.Mesh(new T.PlaneGeometry(width, width), material)
  floor.position.z = (-radius * radius) / 2 - 0.055
  return floor
}
