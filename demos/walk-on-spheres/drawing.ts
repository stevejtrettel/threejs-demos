import * as T from 'three-study/webgpu'
import {
  color,
  fract,
  fwidth,
  mix,
  smoothstep,
  uniform,
  uv,
  varying,
  vec2,
  vertexIndex,
} from 'three-study/tsl'
import { q, type Region } from './model.ts'
import { size, type walks } from './gpu.ts'

export function drawing(renderer: T.WebGPURenderer, field: ReturnType<typeof walks>['field']) {
  const material = new T.MeshBasicNodeMaterial({ transparent: true })
  const count = uniform(1),
    a = uniform(0),
    mode = uniform(0)
  const p = uv().mul(2).sub(1)
  const ratio = p
    .sub(vec2(a, 0))
    .length()
    .div(vec2(p.x.mul(a).oneMinus(), p.y.mul(a)).length())
  const truth = ratio.max(q).log().div(Math.log(q)).clamp()
  const estimate = varying(field.element(vertexIndex)).div(count)
  const u = mix(estimate, truth, mode.equal(1).select(1, 0).toFloat())
  const low = mix(color('#142e68'), color('#0798ac'), smoothstep(0, 0.38, u))
  const middle = mix(low, color('#94e8c2'), smoothstep(0.3, 0.66, u))
  const tint = mix(middle, color('#ff9145'), smoothstep(0.6, 1, u))
  const error = mix(color('#11233a'), color('#ffb240'), estimate.sub(truth).abs().mul(12).clamp())
  const level = truth.mul(10)
  const dist = fract(level.add(0.5)).sub(0.5).abs().div(fwidth(level).max(0.0001))
  const lines = smoothstep(0, 0.9, dist).oneMinus().mul(mode.equal(1).select(0.58, 0).toFloat())
  material.colorNode = mode.equal(2).select(error, mix(tint, color('#fafbef'), lines))
  material.opacityNode = smoothstep(0, 0.005, p.length().oneMinus()).mul(
    smoothstep(0, 0.005, ratio.sub(q)),
  )
  const world = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 5)
  camera.position.z = 2
  world.add(new T.Mesh(new T.PlaneGeometry(2, 2, size - 1, size - 1), material))
  renderer.setClearColor(0, 0)
  return (domain: Region, samples: number, view: number) => {
    const w = Math.max(
      1,
      Math.round(renderer.domElement.clientWidth * Math.min(devicePixelRatio, 2)),
    )
    if (renderer.domElement.width !== w) renderer.setSize(w, w, false)
    a.value = domain.a
    count.value = samples
    mode.value = view
    renderer.render(world, camera)
  }
}
