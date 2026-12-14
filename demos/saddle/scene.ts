import * as T from 'three-study/webgpu'
import { abs, materialEmissive, mix, positionLocal, smoothstep, uniform } from 'three-study/tsl'
import { HDRLoader } from 'three-study/addons/loaders/HDRLoader.js'
import studioUrl from '../../assets/hdri/studio.hdr?url'
import { gridInk, sheet, tube } from 'kit/three'
import type { Palette } from '../_shared/studies/palettes.ts'
import { disk, radius, rim, section } from './model.ts'
import { floorShadow } from './shadow.ts'
import { reflections } from './reflections.ts'

export async function createScene(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: true })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.setClearColor(0, 0)
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(26, 1, .1, 50)
  camera.up.set(0, 0, 1)
  const [_, studio] = await Promise.all([renderer.init(), new HDRLoader().loadAsync(studioUrl)])
  studio.mapping = T.EquirectangularReflectionMapping
  scene.environment = studio
  scene.environmentRotation.set(Math.PI/2, 0, .4)
  canvas.dataset.backend = 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2'

  const key = new T.DirectionalLight(0xfff1d9, 2.6)
  key.position.set(-3, -2, 6)
  key.castShadow = true
  key.shadow.mapSize.setScalar(1536)
  Object.assign(key.shadow.camera, { left:-1.9, right:1.9, top:1.9, bottom:-1.9, near:3, far:10 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.intensity = 0.7
  key.shadow.normalBias = 0.004
  key.shadow.bias = -0.00015
  key.shadow.radius = 4
  const rimLight = new T.DirectionalLight(0xc5ecff, 1.6)
  rimLight.position.set(1, 3, 1)
  const fill = new T.HemisphereLight(0xe3faff, 0xffe4bd, 0.65)
  fill.position.set(0,0,1)
  const bounce = new T.DirectionalLight(0xc1eaff, .78)
  bounce.position.set(1, 0, -3)
  const floor = floorShadow()
  scene.add(key, rimLight, fill, bounce, floor)

  const low = uniform(new T.Color()), mid = uniform(new T.Color()), high = uniform(new T.Color())
  const ink = uniform(new T.Color()), opacity = uniform(0.6)
  const direction = uniform(new T.Vector2())
  const porcelain = new T.MeshPhysicalNodeMaterial({
    side: T.DoubleSide, metalness: .12,
    clearcoat: .45, clearcoatRoughness: .4,
  })
  const p = positionLocal
  const h = p.z.mul(0.46).add(0.5).clamp()
  const glaze = mix(mix(low, mid, smoothstep(0, .62, h)), high, smoothstep(.5, 1, h))
  const lines = gridInk(p.xy.mul(6/radius), 1.4)
  const fine = gridInk(p.xy.mul(24/radius), .8)
  const lineWeight = lines.max(fine.mul(.29)).mul(opacity)
  // A narrow contact shadow follows the exact lifted line, including at grazing angles.
  const distance = abs(p.xy.dot(direction))
  const contact = smoothstep(.014, .065, distance)
  porcelain.colorNode = mix(glaze, ink, lineWeight).mul(contact.mul(.45).add(.55))
  // Spread the direct highlights across the glaze. The ink stays more matte.
  porcelain.roughnessNode = lines.mul(opacity).mul(.15).add(.43)
  const patch = sheet(disk, { samples: [129, 129], material: porcelain })
  const xyz = patch.geometry.getAttribute('position')
  const normal = patch.geometry.getAttribute('normal')
  const N = new T.Vector3()
  for (let i = 0; i < xyz.count; ++i) {
    N.set(-xyz.getY(i), -xyz.getX(i), 1).normalize()
    normal.setXYZ(i, N.x, N.y, N.z)
  }
  patch.castShadow = patch.receiveShadow = true

  const trim = new T.MeshPhysicalNodeMaterial({ roughness: .33, metalness: .25 })
  const border = tube(rim, { radius: .012, segments: 320, closed: true, material: trim })
  const enamel = new T.MeshPhysicalNodeMaterial({
    roughness: .23, metalness: .12, clearcoat: .6, clearcoatRoughness: .16,
  })
  const cards = reflections()
  porcelain.emissiveNode = materialEmissive.add(cards.reflection.mul(lineWeight.mul(.8).oneMinus()))
  enamel.emissiveNode = materialEmissive.add(cards.reflection.mul(1.4))
  trim.emissiveNode = materialEmissive.add(cards.reflection.mul(.55))
  const strand = tube(section(0), { radius: .03, segments: 160, sides: 24, material: enamel })
  const bead = new T.SphereGeometry(.058, 32, 24)
  const a = new T.Mesh(bead, enamel), b = new T.Mesh(bead, enamel)
  for (const mesh of [strand, a, b]) mesh.castShadow = true
  scene.add(patch, border, strand, a, b)

  function setAngle(angle: number) {
    const c = section(angle)
    strand.update(c)
    direction.value.set(-Math.sin(angle), Math.cos(angle))
    const left = c.evaluate(-radius), right = c.evaluate(radius)
    a.position.set(left.x, left.y, left.z)
    b.position.set(right.x, right.y, right.z)
  }

  function setReflections(value: number) {
    cards.strength.value = 5 * value
  }

  function style(palette: Palette, dark: boolean, showGrid: boolean) {
    low.value.set(palette.stops[0])
    mid.value.set(palette.stops[1])
    high.value.set(palette.stops[2])
    ink.value.set(palette.ink)
    opacity.value = showGrid ? (dark ? .49 : .83) : 0
    enamel.color.set(palette.curve)
    enamel.emissive.copy(enamel.color).multiplyScalar(.1)
    trim.color.set(palette.edge)
    floor.material.opacity = dark ? .86 : .58
    floor.material.color.set(dark ? 0x00040b : 0x23313c)
    scene.environmentIntensity = dark ? .22 : .29
    fill.intensity = dark ? .12 : .35
    renderer.toneMappingExposure = dark ? .67 : .73
  }

  let w = 1, hgt = 1
  function resize() {
    w = Math.max(1,canvas.clientWidth)
    hgt = Math.max(1,canvas.clientHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(4200000/(w*hgt))))
    renderer.setSize(w, hgt, false)
  }
  function draw(azimuth: number, elevation: number, zoom: number, clean: boolean) {
    const compact = w < 800 || w/hgt < 1.12
    const landscape = hgt < 490
    const span = clean ? Math.min(w*.79,hgt*.76)
      : landscape ? Math.min(w*.58,hgt*.55)
      : compact ? Math.min(w*.79,hgt - (hgt <= 690 ? 318 : 410))
      : Math.min(w*.56, hgt*.66)
    const x = clean || compact || landscape ? .5 : .625
    const y = clean ? .48 : landscape ? .4 : compact ? .5 - 34/hgt : .42
    const r = 8
    camera.position.set(Math.cos(azimuth)*Math.cos(elevation), Math.sin(azimuth)*Math.cos(elevation),
      Math.sin(elevation)).multiplyScalar(r)
    camera.lookAt(0,0,0)
    camera.zoom = zoom * r*Math.tan(camera.fov*Math.PI/360) * span / (radius*hgt)
    camera.setViewOffset(w,hgt,(.5-x)*w,(.5-y)*hgt,w,hgt)
    renderer.render(scene, camera)
  }

  function dispose() {
    for (const item of [patch, border, strand, enamel, trim, porcelain, bead, key.shadow,
      floor.material.map, floor.material, floor.geometry, studio, cards.map]) item?.dispose()
    renderer.dispose()
  }
  return { setAngle, setReflections, style, resize, draw, dispose }
}
