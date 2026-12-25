import { barth } from './model.ts'

self.onmessage = ({ data: spacing }: MessageEvent<number>) => {
  try {
    self.postMessage(barth(spacing))
  } catch (error) {
    self.postMessage(String(error))
  }
}
