import { build, type System } from './model.ts'

self.onmessage = (event: MessageEvent<System>) => {
  const data = build(event.data)
  const buffers = [data.positions, data.normals, data.uv, data.indices, data.shift].map(
    a => a.buffer,
  )
  postMessage(data, { transfer: buffers })
}
