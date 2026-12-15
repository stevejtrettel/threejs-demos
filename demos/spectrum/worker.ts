import { spectrum, type Options } from './model.ts'
self.onmessage = (e: MessageEvent<Options>) => {
  const t = performance.now()
  const result = spectrum(e.data, (step) => self.postMessage({ step }))
  self.postMessage(
    { result, ms: performance.now() - t },
    { transfer: result.modes.map((m) => m.field.buffer) },
  )
}
