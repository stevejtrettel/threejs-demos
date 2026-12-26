import * as T from 'three-study/webgpu'
import { tau, type Fiber } from './model.ts'

// Project short pieces of the strands onto the table. The shadow broadens
// with height, leaving darker patches under strands that nearly touch it.
export function tableShadow() {
  const stamp = document.createElement('canvas')
  stamp.width = stamp.height = 64
  const brush = stamp.getContext('2d')!
  const fade = brush.createRadialGradient(32, 32, 0, 32, 32, 32)
  for (const [r, a] of [
    [0, 1],
    [0.22, 0.82],
    [0.52, 0.31],
    [0.79, 0.065],
    [1, 0],
  ] as const) {
    fade.addColorStop(r, 'rgba(255,255,255,' + a + ')')
  }
  brush.fillStyle = fade
  brush.fillRect(0, 0, 64, 64)
  const map = document.createElement('canvas')
  const size = (map.width = map.height = 256)
  const ctx = map.getContext('2d')!
  const texture = new T.CanvasTexture(map)
  texture.generateMipmaps = false
  texture.minFilter = T.LinearFilter
  const material = new T.MeshBasicNodeMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  })
  const plane = new T.Mesh(new T.PlaneGeometry(12, 12), material)
  // Cache the centerlines in chart coordinates. A turn then only needs
  // one transform per stamp, independent of the number of mesh vertices.
  const samples: { local: T.Vector3; world: T.Vector3; radius: number }[] = []
  let weight = 0
  function sample(fibers: Fiber[]) {
    const steps = fibers.length < 8 ? 96 : 48
    weight = 72 / steps / Math.max(fibers.length, 6)
    let index = 0
    for (const f of fibers)
      for (let i = 0; i < steps; ++i) {
        const u = (tau * i) / steps
        const p = f.circle.evaluate(u)
        const s = (samples[index++] ??= {
          local: new T.Vector3(),
          world: new T.Vector3(),
          radius: 0,
        })
        s.local.set(p.x, p.y, p.z)
        s.radius = f.radiusAt(u)
      }
    samples.length = index
  }
  function update(group: T.Group) {
    group.updateWorldMatrix(true, false)
    let bottom = Infinity
    for (const s of samples) {
      s.world.copy(s.local).applyMatrix4(group.matrixWorld)
      bottom = Math.min(bottom, s.world.z - s.radius * group.scale.x - 0.02)
    }
    plane.position.z = bottom
    ctx.clearRect(0, 0, size, size)
    const scale = size / 12
    for (const { world: p, radius } of samples) {
      const width = radius * group.scale.x
      const h = Math.max(0, p.z - bottom - width)
      const r = (0.22 + width * 1.6 + 0.72 * h) * scale
      ctx.globalAlpha = Math.min(0.5, weight / (0.24 + h * h))
      ctx.drawImage(
        stamp,
        (p.x + 0.21 * h) * scale + size / 2 - r,
        size / 2 - (p.y + 0.1 * h) * scale - r,
        2 * r,
        2 * r,
      )
    }
    texture.needsUpdate = true
  }
  return {
    plane,
    sample,
    update,
    dispose() {
      material.dispose()
      plane.geometry.dispose()
      texture.dispose()
    },
  }
}
