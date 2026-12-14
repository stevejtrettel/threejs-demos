import * as T from 'three-study/webgpu'
import { color, mix, smoothstep } from 'three-study/tsl'
export async function webgpu(canvas: HTMLCanvasElement, status: HTMLElement) {
  const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
  await renderer.init()
  if (!('isWebGPUBackend' in renderer.backend)) {
    status.textContent = 'This study requires WebGPU.'
    throw Error(status.textContent)
  }
  renderer.setClearColor(0, 0)
  return renderer
}
export function resize(renderer: T.WebGPURenderer) {
  const c = renderer.domElement,
    w = Math.max(1, Math.round(c.clientWidth * Math.min(devicePixelRatio, 2)))
  if (c.width !== w || c.height !== w) renderer.setSize(w, w, false)
}
export function ocean(x: T.Node<'float'>) {
  const deep = mix(color('#071227'), color('#114c81'), smoothstep(0.015, 0.28, x))
  const mid = mix(deep, color('#14b3b4'), smoothstep(0.23, 0.56, x))
  const bright = mix(mid, color('#b4efd5'), smoothstep(0.49, 0.8, x))
  return mix(bright, color('#ffbd72'), smoothstep(0.76, 1, x))
}
