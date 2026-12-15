import { Adaptive } from './model.ts'
export type Frame = ReturnType<Adaptive['snapshot']>
self.onmessage = ({
  data: { ring, smooth, contrast },
}: MessageEvent<{ ring: boolean; smooth: boolean; contrast: number }>) => {
  const a = new Adaptive(ring)
  const frames: Frame[] = []
  for (let i = 0; i <= 36; i++)
    frames.push(a.adapt((i * 2 * Math.PI) / 36 - 1, contrast, i ? 3 : 6, smooth))
  self.postMessage(frames)
}
