import { modes } from './model.ts'
self.onmessage = (e: MessageEvent<Uint8Array>) => self.postMessage(modes(e.data))
