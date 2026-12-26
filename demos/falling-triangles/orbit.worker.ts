import { integrate } from './compute.ts'
import type { Point } from './map.ts'

let orbit: ReturnType<typeof integrate>
self.onmessage = ({ data }: MessageEvent<{ id: number; start?: Point }>) => {
  if (data.start) orbit = integrate(data.start)
  const result = orbit.next().value
  postMessage(
    { ...result, id: data.id },
    { transfer: [result.rows.buffer, result.differences.buffer] },
  )
}
