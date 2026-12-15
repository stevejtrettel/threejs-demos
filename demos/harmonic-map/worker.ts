import { disk, harmonic, distortion, type Shape } from './model.ts'
export type Settings = { shape: Shape; n: number; uniform: boolean; warp: number }
export function solve({ shape, n, uniform, warp }: Settings) {
  const mesh = disk(shape, n),
    chart = harmonic(mesh, uniform, warp)
  const metrics = distortion(mesh, chart)
  let error: number | null = null
  if ((shape === 'cap' || shape === 'plane') && !warp) {
    error = 0
    for (let i = 0; i < chart.u.length; i++) {
      const d = 1 + mesh.x[3 * i + 2]!
      error = Math.max(
        error,
        Math.hypot(chart.u[i]! - mesh.x[3 * i]! / d, chart.v[i]! - mesh.x[3 * i + 1]! / d),
      )
    }
  }
  return { mesh, chart, metrics, error }
}
export type Result = ReturnType<typeof solve>
self.onmessage = ({ data }: MessageEvent<Settings>) => {
  try {
    self.postMessage(solve(data))
  } catch (e) {
    self.postMessage(String(e))
  }
}
