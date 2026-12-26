import { latestRequest } from 'kit/interactive'
import type { Preview } from './compute.ts'
import type { Point } from './map.ts'

// One generator per worker. Coalesce hover requests, but resume a pinned
// orbit only on the worker that produced its last successful preview.
export function orbitClient(
  create: () => Worker,
  receive: (result: Preview) => void,
  failed: () => void,
) {
  let worker: Worker | undefined
  let latest: Point | undefined
  const previews = latestRequest()
  let active: { id: number; finish: () => boolean } | undefined
  let serial = 0,
    disposed = false,
    resumable = false

  function failure() {
    const job = active
    const old = worker
    worker = undefined
    active = undefined
    old?.terminate()
    if (!job || disposed) return
    if (!job.finish()) send()
    else failed()
  }

  function open() {
    const current = create()
    current.onerror = current.onmessageerror = () => {
      if (worker === current) failure()
    }
    current.onmessage = ({ data }: MessageEvent<Preview & { id: number }>) => {
      if (worker !== current || !active || data.id !== active.id) return
      const job = active
      active = undefined
      if (!job.finish()) return send()
      resumable = data.reason === 'limit'
      receive(data)
    }
    return current
  }

  function send() {
    if (disposed || active || !latest) return
    const id = ++serial
    active = { id, finish: previews.start() }
    try {
      const resume = resumable && worker !== undefined
      worker ??= open()
      worker.postMessage(resume ? { id } : { id, start: latest })
    } catch {
      failure()
    }
  }

  return {
    start({ u, v }: Point) {
      if (disposed) return
      previews.cancel()
      latest = { u, v }
      resumable = false
      send()
    },
    extend() {
      if (resumable) send()
    },
    dispose() {
      previews.dispose()
      disposed = true
      active = latest = undefined
      const old = worker
      worker = undefined
      old?.terminate()
    },
  }
}
