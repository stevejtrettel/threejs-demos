import { seed, flowStep, normalizedStep, willmoreStep, bending } from './surface.ts'

export type Frame = {
  x: Float64Array
  mean: Float64Array
  energy: number
  area: number
  time: number
}
export type Result = { frames: Frame[]; faces: Uint32Array }
self.onmessage = ({
  data: { ring, mode, fine, ripple },
}: MessageEvent<{ ring: boolean; mode: string; fine: boolean; ripple: boolean }>) => {
  let s = seed(ring, fine ? 4 : 3, ripple ? 0.18 : 0)
  const dt = mode === 'Willmore' ? 0.005 : ring ? 0.00125 : mode === 'Normalized' ? 0.009 : 0.004
  const frames: Frame[] = []
  let time = 0
  for (let i = 0; i <= 36; i++) {
    const { energy, density } = bending(s)
    frames.push({
      x: s.mesh.geometry().x,
      mean: density.map(Math.sqrt),
      energy,
      area: s.area,
      time,
    })
    if (i === 36) break
    if (mode === 'Willmore') {
      const next = willmoreStep(s, dt)
      s = next.surface
      time += next.fraction * dt
    } else {
      s = mode === 'Normalized' ? normalizedStep(s, dt) : flowStep(s, dt)
      time += dt
    }
  }
  self.postMessage({ frames, faces: s.mesh.geometry().faces })
}
