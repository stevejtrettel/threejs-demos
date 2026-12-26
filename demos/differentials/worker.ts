import { surface, compute } from '../genus-two/model.ts'
import { uniformize, develop } from './hyperbolic.ts'
function solve(h: number, bend: number) {
  const mesh = surface(h, bend)
  const metric = uniformize(mesh)
  const disk = develop(mesh, metric)
  return {
    mesh: mesh.geometry(),
    ...compute(mesh, bend),
    disk,
    u: metric.u,
    norm: metric.norm,
    steps: metric.steps,
  }
}
export type Study = ReturnType<typeof solve>
self.onmessage = ({ data: { h, bend } }: MessageEvent<{ h: number; bend: number }>) => {
  try {
    self.postMessage(solve(h, bend))
  } catch (e) {
    self.postMessage(String(e))
  }
}
