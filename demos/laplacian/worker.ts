import { compare, type Request } from './compare.ts'
self.onmessage = (event: MessageEvent<Request>) => {
  for (const row of compare(event.data)) self.postMessage(row, { transfer: [row.x.buffer] })
  self.postMessage(null)
}
