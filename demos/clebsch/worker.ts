import { solve } from './model.ts'
export type Frame = ReturnType<typeof solve>
self.onmessage = ({ data: [method, res] }: MessageEvent<[number, number]>) => {
  try {
    self.postMessage(solve(method, res))
  } catch (e) {
    self.postMessage(String(e))
  }
}
