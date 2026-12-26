import * as T from 'three-study/webgpu'
import {
  attribute,
  fwidth,
  max,
  mix,
  positionLocal,
  smoothstep,
  uniform,
  uv,
  vec2,
} from 'three-study/tsl'
import { HDRLoader } from 'three-study/addons/loaders/HDRLoader.js'
import studio from '../../assets/hdri/studio.hdr?url'
import { cartoon, gridInk } from 'kit/three'
import type { Palette } from '../_shared/studies/palettes.ts'
import { radius, steps, systems, type MeshData } from './model.ts'

export async function scene(canvas: HTMLCanvasElement, invalidate: () => void) {
  const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
  const [, hdr] = await Promise.all([renderer.init(), new HDRLoader().loadAsync(studio)])
  canvas.dataset.backend = 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2'
  hdr.mapping = T.EquirectangularReflectionMapping
  const world = new T.Scene()
  world.environmentRotation.set(Math.PI / 2, 0, 0.35)
  const key = new T.DirectionalLight(0xffedce, 2.8)
  key.position.set(-6, -4, 8)
  const back = new T.DirectionalLight(0xbceaff, 2.2)
  back.position.set(1, 6, 3)
  world.add(key, back, new T.HemisphereLight(0xefffff, 0xc2b8da, 0.45))

  const lo = uniform(new T.Color()),
    mid = uniform(new T.Color()),
    hi = uniform(new T.Color())
  const edge = uniform(new T.Color()),
    end = uniform(1),
    ink = uniform(0.36)
  const shift = attribute('shift', 'float')
  const wash = mix(mix(lo, mid, smoothstep(-0.48, 0.05, shift)), hi, smoothstep(0.05, 0.86, shift))
  const grid = gridInk(uv().mul(vec2(48, 16)), 1.12)
  const pigment = wash.mul(grid.mul(ink).oneMinus())
  const distance = end.sub(uv().y).div(max(fwidth(uv().y), 0.000001))
  const rim = smoothstep(2.3, 3.6, distance).oneMinus()
  const satin = new T.MeshPhysicalNodeMaterial({
    side: T.DoubleSide,
    roughness: 0.36,
    metalness: 0.2,
    clearcoat: 0.22,
    clearcoatRoughness: 0.36,
  })
  satin.colorNode = mix(pigment, edge, rim)
  satin.emissiveNode = edge.mul(rim.mul(0.77))
  const drawing = cartoon(0xffffff)
  drawing.side = T.DoubleSide
  drawing.colorNode = mix(drawing.colorNode.mul(pigment), edge, rim)
  const cone = new T.Mesh<T.BufferGeometry, T.Material>(new T.BufferGeometry(), satin)
  const marker = new T.MeshBasicNodeMaterial({ toneMapped: false })
  const source = new T.Mesh(new T.SphereGeometry(0.145, 32, 16), marker)
  const axisMat = new T.MeshPhysicalNodeMaterial({
    color: 0x171925,
    roughness: 0.32,
    metalness: 0.38,
  })
  const axisInk = cartoon(0x293647)
  const cylinder = new T.CylinderGeometry(radius, radius, 1, 48)
  cylinder.rotateX(Math.PI / 2)
  const collar = new T.TorusGeometry(radius + 0.005, 0.024, 8, 48)
  const poles = Array.from({ length: 2 }, () => {
    const pole = new T.Mesh<T.BufferGeometry, T.Material>(cylinder, axisMat)
    const ring = new T.Mesh(collar, marker)
    world.add(pole, ring)
    return { pole, ring }
  })
  const paper = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const floorInk = gridInk(positionLocal.xy, 1.1)
  paper.opacityNode = floorInk
    .mul(0.24)
    .mul(smoothstep(2, 8.5, positionLocal.xy.length()).oneMinus())
  const floor = new T.Mesh(new T.PlaneGeometry(18, 18), paper)
  world.add(cone, source, floor)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 160)
  camera.up.set(0, 0, 1)
  const target = new T.Vector3()
  let azimuth = 0,
    elevation = 0,
    zoom = 1,
    span = 16
  let data: MeshData | undefined
  function reset() {
    azimuth = -0.91
    elevation = 0.53
    zoom = 1
    invalidate()
  }
  function install(next: MeshData) {
    data = next
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(data.positions, 3))
    geo.setAttribute('normal', new T.BufferAttribute(data.normals, 3))
    geo.setAttribute('uv', new T.BufferAttribute(data.uv, 2))
    geo.setAttribute('shift', new T.BufferAttribute(data.shift, 1))
    geo.setIndex(new T.BufferAttribute(data.indices, 1))
    geo.computeBoundingBox()
    geo.computeBoundingSphere()
    cone.geometry.dispose()
    cone.geometry = geo
    const { holes, height } = systems[data.system]
    poles.forEach(({ pole, ring }, i) => {
      const h = holes[i]
      pole.visible = ring.visible = !!h
      if (!h) return
      pole.scale.z = height + 0.85
      pole.position.set(h.center[0], h.center[1], height / 2 + 0.15)
      ring.position.copy(pole.position)
    })
    geo.boundingBox!.getCenter(target)
    target.z += data.system === 'Binary' ? 1.3 : 1
    span = data.system === 'Flat' ? 14 : data.system === 'Single' ? 18 : 16
    invalidate()
  }
  function paint(palette: Palette, dark: boolean, illustrated: boolean, strength: number) {
    lo.value.set(palette.stops[0])
    mid.value.set(palette.stops[1])
    hi.value.set(palette.stops[2])
    edge.value.set(palette.curve)
    marker.color.copy(edge.value)
    paper.color.set(dark ? 0x9ec7dc : 0x375360)
    ink.value = strength
    cone.material = illustrated ? drawing : satin
    for (const { pole } of poles) pole.material = illustrated ? axisInk : axisMat
    world.environment = illustrated ? null : hdr
    world.environmentIntensity = dark ? 0.43 : 0.55
    renderer.toneMapping = illustrated ? T.NoToneMapping : T.ACESFilmicToneMapping
    renderer.toneMappingExposure = dark ? 0.89 : 0.99
    invalidate()
  }
  let w = 1,
    h = 1
  function resize() {
    w = Math.max(canvas.clientWidth, 1)
    h = Math.max(canvas.clientHeight, 1)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(4400000 / (w * h))))
    renderer.setSize(w, h, false)
    invalidate()
  }
  function draw(row: number, clean: boolean) {
    if (!data) return
    end.value = row / steps
    cone.geometry.setDrawRange(0, Math.max(0, 2 * row - 1) * data.rays * 3)
    for (const { ring } of poles) ring.position.z = end.value * systems[data.system].height
    const short = h < 500,
      compact = w < 820 || w / h <= 1.12
    const x = clean ? 0.5 : short ? 0.61 : compact ? 0.5 : 0.643
    const y = clean ? 0.5 : short ? 0.43 : compact ? 0.5 - (h < 710 ? 15 : 33) / h : 0.445
    const size = clean
      ? Math.min(w, h) * 0.88
      : short
        ? Math.min(w * 0.6, h * 0.65)
        : compact
          ? Math.min(w * 0.91, h - (h < 710 ? 305 : 365))
          : Math.min(w * 0.59, h * 0.74)
    const unit = span / (size * zoom)
    camera.left = -x * w * unit
    camera.right = (1 - x) * w * unit
    camera.top = y * h * unit
    camera.bottom = (y - 1) * h * unit
    camera.position
      .setFromSphericalCoords(60, Math.PI / 2 - elevation, azimuth)
      .applyAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2)
      .add(target)
    camera.lookAt(target)
    camera.updateProjectionMatrix()
    renderer.render(world, camera)
  }
  function orbit(dx: number, dy: number) {
    azimuth -= dx * 0.008
    elevation = T.MathUtils.clamp(elevation + dy * 0.008, -1.54, 1.54)
    invalidate()
  }
  function scale(v: number) {
    zoom = T.MathUtils.clamp(zoom * v, 0.45, 4)
    invalidate()
  }
  const touch = new Map<number, T.Vector2>()
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId)
    touch.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
  }
  canvas.onpointermove = e => {
    const p = touch.get(e.pointerId)
    if (!p) return
    const q = new T.Vector2(e.clientX, e.clientY)
    const other = [...touch.values()].find(t => t !== p)
    if (other) scale(q.distanceTo(other) / Math.max(1, p.distanceTo(other)))
    else orbit(q.x - p.x, q.y - p.y)
    p.copy(q)
  }
  canvas.onlostpointercapture = e => touch.delete(e.pointerId)
  canvas.onwheel = e => {
    e.preventDefault()
    scale(Math.exp(-0.001 * e.deltaY))
  }
  canvas.onkeydown = e => {
    if (e.key.startsWith('Arrow')) {
      e.preventDefault()
      orbit(
        12 * (Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')),
        12 * (Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')),
      )
    }
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  reset()
  resize()
  return {
    install,
    paint,
    draw,
    reset,
    dispose() {
      observer.disconnect()
      for (const item of [
        cone.geometry,
        cylinder,
        collar,
        source.geometry,
        floor.geometry,
        satin,
        drawing,
        marker,
        axisMat,
        axisInk,
        paper,
        hdr,
      ])
        item.dispose()
      renderer.dispose()
    },
  }
}
