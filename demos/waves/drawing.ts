import * as T from 'three-study/webgpu'
import {
  color,
  mix,
  positionGeometry,
  smoothstep,
  uniform,
  varying,
  uint,
  vec3,
  vertexIndex,
} from 'three-study/tsl'
import type { waveGPU } from './gpu.ts'
import { width as stride, viewWidth as width, viewHeight as height, pad } from './model.ts'

export function drawing(renderer: T.WebGPURenderer, gpu: ReturnType<typeof waveGPU>) {
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000)
  camera.position.z = 800
  const world = new T.Scene()
  const material = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  const relief = uniform(0),
    power = uniform(0)
  const site = vertexIndex
    .add(vertexIndex.div(uint(width)).mul(uint(2 * pad)))
    .add(uint(pad * stride + pad))
  const row = gpu.field.element(site)
  material.positionNode = vec3(positionGeometry.xy, row.x.mul(relief))
  const u = varying(row.x),
    mean = varying(row.z),
    barrier = varying(gpu.walls.element(site).x.oneMinus())
  // Saturate gradually so faint diffracted waves remain visible alongside
  // the much stronger incident and reflected waves.
  const strength = u.abs().mul(-6).exp().oneMinus()
  const sign = mix(color('#ff8255'), color('#43e6dc'), smoothstep(-0.02, 0.02, u))
  const dark = color('#091329')
  const wave = mix(mix(dark, sign, strength.pow(1.4)), color('#fff6e2'), strength.pow(9).mul(0.84))
  const level = mean.max(0).sqrt().mul(-7).exp().oneMinus()
  const low = mix(dark, color('#156ba5'), smoothstep(0.02, 0.45, level))
  const high = mix(low, color('#61e8ce'), smoothstep(0.4, 0.73, level))
  const glow = mix(high, color('#ffe7a7'), smoothstep(0.7, 1, level))
  material.colorNode = mix(
    mix(wave, glow, power),
    color('#e5dcc7'),
    smoothstep(0.25, 0.75, barrier),
  )
  const mesh = new T.Mesh(
    new T.PlaneGeometry(width - 1, height - 1, width - 1, height - 1),
    material,
  )
  world.add(mesh)
  renderer.setClearColor(0, 0)
  let scale = 1
  return {
    draw(view: string, angle: number) {
      const canvas = renderer.domElement,
        w = canvas.clientWidth,
        h = canvas.clientHeight
      if (!w || !h) return
      const dpr = Math.min(devicePixelRatio, 2)
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr))
        renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false)
      const raised = view === 'Surface'
      scale = raised ? Math.min(w / 405, h / 296) : Math.min(w / (width - 1), h / (height - 1))
      camera.left = -(camera.right = w / (2 * scale))
      camera.bottom = -(camera.top = h / (2 * scale))
      camera.updateProjectionMatrix()
      mesh.rotation.set(raised ? -0.92 : 0, 0, raised ? angle : 0)
      relief.value = raised ? 29 : 0
      power.value = Number(view === 'Intensity')
      renderer.render(world, camera)
    },
    point(x: number, y: number) {
      const box = renderer.domElement.getBoundingClientRect()
      return {
        x: pad + (width - 1) / 2 + (x - box.left - box.width / 2) / scale,
        y: pad + (height - 1) / 2 + (y - box.top - box.height / 2) / scale,
      }
    },
  }
}
