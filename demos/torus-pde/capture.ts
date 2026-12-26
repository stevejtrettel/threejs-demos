import { latestRequest } from 'kit/interactive'

export type TorusStep = { step: number; kind: number; flat: boolean }

/** Only the chart owns this request. The caller must enqueue an independent
 * copy synchronously, before the next advance can reuse the field. */
export function chartCapture(copy: () => Promise<Float32Array>) {
  const request = latestRequest()
  async function take(state: TorusStep) {
    const finish = request.start()
    const selected = { ...state }
    const start = performance.now()
    try {
      const data = await copy()
      const elapsed = performance.now() - start
      if (finish()) return { ...selected, data, elapsed }
    } catch (error) {
      if (finish()) throw error
    }
    return undefined
  }
  return {
    take,
    cancel: request.cancel,
    get pending() {
      return request.pending
    },
  }
}
