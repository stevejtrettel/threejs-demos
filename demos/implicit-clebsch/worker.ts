import { clebsch } from './model.ts'

self.onmessage = ({ data: spacing }: MessageEvent<number>) => {
  try {
    self.postMessage(clebsch(spacing))
  } catch (error) {
    self.postMessage(String(error))
  }
}
