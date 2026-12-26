import * as T from 'three-study/webgpu'
import {
  color,
  float,
  instanceIndex,
  mix,
  positionGeometry,
  smoothstep,
  texture,
  uniform,
  uv,
  vec3,
  vec4,
} from 'three-study/tsl'

/** A screen-space reconstruction. RGB carries weighted pigment and A carries
 * coverage. The physical pressure grid plays no part in the drawing. */
export function tank(
  renderer: T.WebGPURenderer,
  state: T.Node<'vec4'>,
  count: number,
  width: number,
  height: number,
  pitch: number,
) {
  const camera = new T.OrthographicCamera(0, width, height, 0, 0.1, 4)
  camera.position.z = 2
  const world = new T.Scene()
  const diameter = uniform(1),
    speed = uniform(0),
    dots = uniform(0)
  const splat = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: T.AdditiveBlending,
    premultipliedAlpha: true,
  })
  splat.positionNode = vec3(state.xy.add(positionGeometry.xy.mul(diameter)), 0)
  const label = float(instanceIndex).div(count)
  const colors = ['#285bd6', '#158fe4', '#12bfce', '#60e6c0', '#f8e4a0', '#ff906d']
  let dye: T.Node<'vec3'> = color(colors[0]!).rgb
  for (let i = 1; i < colors.length; i++)
    dye = mix(dye, color(colors[i]!), smoothstep(i / 6 - 0.009, i / 6 + 0.009, label))
  const heat = mix(color('#17479f'), color('#3ae9db'), state.zw.length().mul(4).clamp())
  const pigment = mix(
    dye,
    mix(heat, color('#ffdc94'), smoothstep(0.24, 0.43, state.zw.length())),
    speed,
  )
  const kernel = uv().mul(2).sub(1).length().pow2().oneMinus().max(0).pow2()
  splat.colorNode = vec4(pigment, kernel)
  const particles = new T.Mesh(new T.PlaneGeometry(), splat)
  particles.count = count
  particles.frustumCulled = false
  world.add(particles)
  const sum = new T.RenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false })
  const composite = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
  })
  const sample = texture(sum.texture, uv())
  const density = sample.a.div(diameter.mul(diameter).mul(Math.PI / 12 / (pitch * pitch)))
  const rim = smoothstep(0.45, 1.1, density).oneMinus().mul(0.28).mul(dots.oneMinus())
  const alpha = mix(smoothstep(0.24, 0.65, density), smoothstep(0.015, 0.36, sample.a), dots)
  composite.colorNode = vec4(sample.rgb.div(sample.a.max(0.0001)).add(rim), alpha)
  const quad = new T.QuadMesh(composite)
  renderer.setClearColor(0, 0)
  return {
    resize(w: number, h: number) {
      renderer.setSize(w, h, false)
      sum.setSize(w, h)
    },
    draw(view: string) {
      speed.value = Number(view === 'Speed')
      dots.value = Number(view === 'Points')
      diameter.value = dots.value ? Math.max(1.15 * pitch, (1.6 * width) / sum.width) : 2.6
      renderer.setRenderTarget(sum)
      renderer.render(world, camera)
      renderer.setRenderTarget(null)
      quad.render(renderer)
    },
    dispose() {
      particles.geometry.dispose()
      splat.dispose()
      sum.dispose()
      composite.dispose()
    },
  }
}
