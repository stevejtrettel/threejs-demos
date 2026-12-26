import * as T from 'three-study/webgpu'
import { mountReplay } from './replay.ts'

document.title = 'Heat on a sphere · Saved fields'
const renderer = new T.WebGPURenderer({ antialias: true, alpha: true })
const replay = mountReplay(document.body, renderer)
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    replay.dispose()
    void renderer.dispose()
  })
