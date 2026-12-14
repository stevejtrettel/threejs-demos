import * as T from 'three-study/webgpu'
import { color, uniform, uv, mix, smoothstep, vec2, float, dFdx, dFdy } from 'three-study/tsl'
import { compile, type Expr, type Box } from './field.ts'
import { resize } from '../_shared/studies/field.ts'

export function graph(renderer: T.WebGPURenderer) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 5)
  camera.position.z = 2
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicNodeMaterial())
  scene.add(mesh)
  const a = uniform(1),
    origin = uniform(vec2(0, 0)),
    radius = uniform(2),
    pixelRatio = uniform(1),
    opacity = uniform(1)
  const p = uv().mul(2).sub(1).mul(radius).add(origin)
  function equation(expr: Expr) {
    const f = compile<T.Node<'float'>>(expr, {
      x: p.x,
      y: p.y,
      a,
      num: (n) => float(n),
      sin: (x) => x.sin(),
      cos: (x) => x.cos(),
      sq: (x) => x.mul(x),
      '+': (x, y) => x.add(y),
      '-': (x, y) => x.sub(y),
      '*': (x, y) => x.mul(y),
    })
    const grad = vec2(dFdx(f), dFdy(f)).length()
    const d = f.abs().div(grad.max(1e-25)).div(pixelRatio)
    const base = mix(color('#071427'), color('#102f40'), f.lessThan(0).select(1, 0))
    const halo = mix(base, color('#158597'), d.mul(-0.17).exp().mul(0.23).mul(opacity))
    const stroke = smoothstep(0.45, 1.65, d)
      .oneMinus()
      .mul(opacity)
      .mul(grad.greaterThan(1e-25).select(1, 0))
    mesh.material.dispose()
    mesh.material = new T.MeshBasicNodeMaterial()
    mesh.material.colorNode = mix(halo, color('#8aece5'), stroke)
  }
  function draw(view: Box, param: number, alpha: number) {
    resize(renderer)
    origin.value.set(view.x, view.y)
    radius.value = view.h
    a.value = param
    pixelRatio.value = renderer.domElement.width / renderer.domElement.clientWidth
    opacity.value = alpha
    renderer.render(scene, camera)
  }
  return { equation, draw }
}
