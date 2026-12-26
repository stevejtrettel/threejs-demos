import * as T from 'three-study/webgpu'
import {
  cameraFar,
  cameraNear,
  color,
  step,
  float,
  instancedBufferAttribute,
  max,
  mix,
  normalView,
  positionGeometry,
  texture,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  viewZToOrthographicDepth,
} from 'three-study/tsl'
import { capacity, sampler, weights, type Shape } from './model.ts'
import { trailDrawing, type TrailSource } from 'kit/three'
import type { Palette } from '../_shared/studies/palettes.ts'

export type Mode = 'Spheres' | 'Points' | 'Density'

export async function renderStudy(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: true })
  await renderer.init()
  const samples = new T.InstancedBufferAttribute(new Float32Array(4 * capacity), 4)
  const particle = instancedBufferAttribute(samples) as T.Node<'vec4'>
  const art = particleRenderer(renderer, canvas, particle)
  let previous: Shape | undefined,
    fill = sampler('Knot'),
    populated = 0
  function load(shape: Shape, count: number) {
    if (previous !== shape) {
      previous = shape
      fill = sampler(shape)
      populated = 0
    }
    if (count > populated) {
      fill(samples.array as Float32Array, count)
      samples.clearUpdateRanges()
      samples.addUpdateRange(0, 4 * count)
      samples.needsUpdate = true
      populated = count
    }
    art.setCount(count)
  }
  return { ...art, load }
}

// The attribute may come from a CPU sampler or directly from a compute pass.
export function particleRenderer(
  renderer: T.WebGPURenderer,
  canvas: HTMLCanvasElement,
  particle: T.Node<'vec4'>,
  history?: TrailSource,
) {
  renderer.setClearColor(0, 0)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 12)
  camera.position.z = 5
  const world = new T.Scene()
  const rotation = uniform(new T.Matrix3())
  const trails = history ? trailDrawing(history, rotation) : null
  if (trails) world.add(trails.group)
  const center = rotation.mul(particle.xyz)
  const radius = uniform(0.01)
  const low = uniform(new T.Color()),
    mid = uniform(new T.Color()),
    high = uniform(new T.Color())
  const pigment = varying(
    mix(
      mix(low, mid, particle.w.mul(2).clamp()),
      mix(mid, high, particle.w.mul(2).sub(1).clamp()),
      step(0.5, particle.w),
    ),
  )
  // Both sphere paths use the same camera-space studio lights.
  function glaze(n: T.Node<'vec3'>) {
    const key = n.dot(vec3(-0.45, 0.72, 0.53)).max(0)
    const rim = n.dot(vec3(0.82, 0.55, -0.14)).max(0)
    const shine = n
      .dot(vec3(-0.26, 0.41, 0.874))
      .clamp()
      .pow(45)
    return pigment
      .mul(key.mul(0.95).add(0.19).add(rim.mul(0.38)))
      .add(color('#e9faff').mul(shine.mul(0.86).add(rim.pow(6).mul(0.58))))
  }
  const bead = new T.MeshBasicNodeMaterial()
  bead.positionNode = center.add(positionGeometry.mul(radius.mul(2)))
  const disk = uv().mul(2).sub(1)
  const z2 = disk.dot(disk).oneMinus()
  const z = max(0, z2).sqrt()
  bead.opacityNode = step(0, z2)
  bead.alphaTest = 0.5
  bead.colorNode = glaze(vec3(disk, z))
  // Orthographic camera looking down -Z. Depth is the front hemisphere,
  // including when two particles have intersecting silhouettes.
  bead.depthNode = viewZToOrthographicDepth(
    varying(center.z).sub(camera.position.z).add(z.mul(radius)),
    cameraNear,
    cameraFar,
  )
  const solid = new T.MeshBasicNodeMaterial()
  solid.positionNode = center.add(positionGeometry.mul(radius))
  solid.colorNode = glaze(normalView)
  const plane = new T.PlaneGeometry()
  const ico = new T.IcosahedronGeometry(1, 1)
  const spheres = new T.Mesh(plane, bead)
  const mesh = new T.Mesh(ico, solid)

  // Additive tent splats. A two-bin-wide footprint deposits unit mass
  // among the four nearest bin centers, even at subpixel positions.
  const width = uniform(new T.Vector2())
  const splat = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  splat.positionNode = center.add(positionGeometry.mul(vec3(width, 1)))
  const tent = disk.abs().oneMinus()
  splat.colorNode = vec3(tent.x.mul(tent.y))
  const points = new T.Mesh(plane, splat)
  for (const object of [points, spheres, mesh]) {
    object.frustumCulled = false
    world.add(object)
  }
  const target = () => new T.RenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false })
  const bins = target(),
    temp = target()
  const pixel = uniform(new T.Vector2())
  function blur(src: T.RenderTarget, vertical: boolean) {
    const step = vertical ? vec2(0, pixel.y) : vec2(pixel.x, 0)
    return weights.reduce<T.Node<'float'>>(
      (sum, w, i) => sum.add(texture(src.texture, uv().add(step.mul(i - 6))).r.mul(w)),
      float(0),
    )
  }
  const pass = new T.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false })
  pass.colorNode = vec3(blur(bins, false))
  const horizontal = new T.QuadMesh(pass)
  const gain = uniform(1),
    paper = uniform(new T.Color())
  function composite(field: T.Node<'float'>) {
    const material = new T.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false })
    const t = field.mul(gain).negate().exp().oneMinus()
    const a = mix(paper, low, t.mul(4).clamp())
    const b = mix(a, mid, t.sub(0.25).mul(2.5).clamp())
    material.colorNode = mix(b, high, t.sub(0.65).div(0.35).clamp())
    return new T.QuadMesh(material)
  }
  const smooth = composite(blur(temp, true)),
    dots = composite(texture(bins.texture).r)
  function setCount(count: number) {
    spheres.count = mesh.count = points.count = count
  }
  let w = 1,
    h = 1,
    dpr = 1,
    span = 1,
    x = 0.5,
    y = 0.5
  function resize(clean: boolean) {
    w = canvas.clientWidth
    h = canvas.clientHeight
    dpr = Math.min(2, devicePixelRatio)
    renderer.setPixelRatio(dpr)
    renderer.setSize(w, h, false)
    const small = w < 820 || w / h <= 1.12,
      short = h < 500
    x = clean ? 0.5 : short ? 0.62 : small ? 0.5 : 0.637
    y = clean ? 0.5 : short ? 0.433 : small ? 0.5 - 36 / h : 0.455
    span = clean
      ? Math.min(w, h) * 0.9
      : short
        ? Math.min(w * 0.6, h * 0.72)
        : small
          ? Math.min(w * 0.89, Math.max(100, h - 385))
          : Math.min(w * 0.63, h * 0.75)
  }
  const matrix = new T.Matrix4()
  function draw(
    mode: Mode | 'Trails',
    geometry: boolean,
    size: number,
    exposure: number,
    pose: T.Quaternion,
    zoom: number,
  ) {
    rotation.value.setFromMatrix4(matrix.makeRotationFromQuaternion(pose))
    const units = 2 / (span * zoom)
    camera.left = -x * w * units
    camera.right = (1 - x) * w * units
    camera.top = y * h * units
    camera.bottom = -(1 - y) * h * units
    camera.updateProjectionMatrix()
    spheres.visible = mode === 'Spheres' && !geometry
    mesh.visible = mode === 'Spheres' && geometry
    if (trails) trails.group.visible = mode === 'Trails'
    points.visible = mode === 'Points' || mode === 'Density'
    if (!points.visible) {
      radius.value = size / 1000
      renderer.render(world, camera)
      return
    }
    const density = mode === 'Density'
    const pitch = density ? size / 2 : 1 / dpr
    const nx = Math.max(1, Math.round(w / pitch)),
      ny = Math.max(1, Math.round(h / pitch))
    bins.setSize(nx, ny)
    const dx = w / nx,
      dy = h / ny
    if (density) width.value.set(2 * dx * units, 2 * dy * units)
    else width.value.setScalar(size * units)
    gain.value = exposure * (density ? 1 / (dx * dy * units ** 2 * points.count) : 1)
    renderer.setRenderTarget(bins)
    renderer.render(world, camera)
    if (density) {
      temp.setSize(nx, ny)
      pixel.value.set(1 / nx, 1 / ny)
      renderer.setRenderTarget(temp)
      horizontal.render(renderer)
    }
    renderer.setRenderTarget(null)
    const output = density ? smooth : dots
    output.render(renderer)
  }
  return {
    setCount,
    resize,
    draw,
    trails,
    world,
    backend: 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2',
    paint(p: Palette, dark: boolean) {
      trails?.paint(p.stops, dark)
      low.value.set(p.stops[0])
      mid.value.set(p.stops[1])
      high.value.set(p.stops[2])
      paper.value.set(dark ? '#081321' : '#f5f3eb')
    },
    dispose() {
      for (const item of [
        plane,
        ico,
        bead,
        solid,
        splat,
        bins,
        temp,
        pass,
        smooth.material as T.Material,
        dots.material as T.Material,
      ])
        item.dispose()
      trails?.dispose()
      renderer.dispose()
    },
  }
}
