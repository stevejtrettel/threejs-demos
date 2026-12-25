import { example } from './examples.ts'
import { periods } from './periods.ts'
function calculate(id: number, n: number) {
  const { mesh, reference } = example(id, n)
  return { mesh: mesh.geometry(), reference, ...periods(mesh) }
}
export type Result = ReturnType<typeof calculate>
self.onmessage = ({ data: { id, n } }: MessageEvent<{ id: number; n: number }>) => {
  try {
    self.postMessage(calculate(id, n))
  } catch (e) {
    self.postMessage(String(e))
  }
}
