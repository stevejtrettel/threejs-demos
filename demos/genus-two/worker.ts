import { surface, compute } from './model.ts'
function solve(h: number, bend: number) {
  const mesh = surface(h, bend)
  return { mesh: mesh.geometry(), ...compute(mesh, bend) }
}
export type Result = ReturnType<typeof solve>
self.onmessage = ({ data: { h, bend } }: MessageEvent<{ h: number; bend: number }>) => {
  try {
    self.postMessage(solve(h, bend))
  } catch (e) {
    self.postMessage(String(e))
  }
}
