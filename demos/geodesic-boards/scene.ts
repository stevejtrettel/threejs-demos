import * as T from 'three-study/webgpu'
import { fract, fwidth, max, mix, positionLocal, smoothstep, uniform } from 'three-study/tsl'
import { HDRLoader } from 'three-study/addons/loaders/HDRLoader.js'
import studioUrl from '../../assets/hdri/studio.hdr?url'
import { cartoon, sheet, tube } from 'kit/three'
import { curve, surface, type Pair } from 'kit/math'
import { extent, middle, type Board, type Rays } from './model.ts'
import type { Palette } from '../_shared/studies/palettes.ts'

export async function scene(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: true })
  const [, studio] = await Promise.all([renderer.init(), new HDRLoader().loadAsync(studioUrl)])
  studio.mapping = T.EquirectangularReflectionMapping
  renderer.setClearColor(0, 0)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.86
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const world = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 80)
  camera.up.set(0, 0, 1)
  world.environment = studio
  world.environmentIntensity = 0.23
  world.environmentRotation.set(Math.PI / 2, 0, 0.6)
  const key = new T.DirectionalLight(0xffefd8, 2.3)
  key.position.set(-6, 1, 8)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 2, far: 20 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.setScalar(2048)
  key.shadow.normalBias = 0.008
  key.shadow.bias = -0.00016
  key.shadow.radius = 3
  const rim = new T.DirectionalLight(0xccefff, 1.12)
  rim.position.set(3, 5, 2)
  world.add(key, rim, new T.HemisphereLight(0xfffffd, 0x9aaacb, 0.31))

  const colors = [uniform(new T.Color()), uniform(new T.Color()), uniform(new T.Color())] as const
  const contour = uniform(0.33),
    ink = uniform(new T.Color())
  const z = positionLocal.z,
    h = smoothstep(-0.8, 1.84, z)
  const pigment = mix(
    mix(colors[0], colors[1], smoothstep(0, 0.54, h)),
    colors[2],
    smoothstep(0.38, 1, h),
  )
  const level = z.mul(8).add(0.5),
    width = max(fwidth(level), 1e-5)
  const isoline = smoothstep(0.12, 1, fract(level).sub(0.5).abs().div(width))
    .oneMinus()
    .mul(smoothstep(0.28, 0.65, width).oneMinus())
  const ceramic = new T.MeshPhysicalNodeMaterial({
    roughness: 0.47,
    clearcoat: 0.32,
    clearcoatRoughness: 0.33,
  })
  ceramic.colorNode = mix(pigment, ink, isoline.mul(contour))
  const edge = new T.MeshPhysicalNodeMaterial({ roughness: 0.36, metalness: 0.24 })
  const edgeColor = uniform(new T.Color()),
    bottomLevel = uniform(0)
  const rise = z.sub(bottomLevel)
  const band = smoothstep(0.01, 0.019, rise.sub(0.055).abs()).oneMinus()
  edge.colorNode = mix(
    edgeColor.mul(smoothstep(-0.08, 0.55, rise).mul(0.65).add(0.35)),
    new T.Color(0xe5ad61),
    band,
  )
  const brass = new T.MeshPhysicalNodeMaterial({ color: 0xffcf76, roughness: 0.32, metalness: 0.5 })
  const sphere = new T.SphereGeometry(1, 24, 16)
  const grip = new T.Mesh(sphere, brass)
  grip.scale.setScalar(0.117)
  grip.castShadow = true
  world.add(grip)
  const halo = new T.Mesh(new T.TorusGeometry(0.168, 0.018, 8, 48), brass)
  world.add(halo)
  const matte = cartoon()
  const glow = new T.MeshBasicNodeMaterial({ color: 0xfff2b1 })
  const material = [0, 1, 2].map(
    () => new T.MeshPhysicalNodeMaterial({ roughness: 0.33, clearcoat: 0.42 }),
  )
  // Fine threads are only a few pixels across. A silhouette pass here
  // would cover most of the strand on a phone.
  const flat = material.map(() => new T.MeshBasicNodeMaterial({ toneMapped: false }))
  const top = new T.Group()
  world.add(top)
  let patch: T.Mesh,
    base = -0.8
  let clearSurface = () => {}
  let illustrated = false
  function build(board: Board) {
    clearSurface()
    base = -0.28
    // Keep the underside below the full relief, including interior valleys.
    for (let i = 0; i <= 36; i++)
      for (let j = 0; j <= 26; j++)
        base = Math.min(base, board.xyz((i * 7.4) / 36 - 3.7, j * 0.2 - 2.6)[2] - 0.12)
    bottomLevel.value = base
    const face = sheet(board.patch, {
      samples: [187, 131],
      material: illustrated ? matte : ceramic,
    })
    patch = face
    face.castShadow = face.receiveShadow = true
    const walls = [
      (t: number) => [t, -2.6],
      (t: number) => [3.7, t],
      (t: number) => [-t, 2.6],
      (t: number) => [-3.7, -t],
    ]
      .map((p, i) => {
        const range = i % 2 ? extent.v : extent.u
        const at = (t: number) => {
          const [x, y] = p(t)
          return board.xyz(x!, y!)
        }
        const side = sheet(
          surface(range, [0, 1], (t, s) => {
            const [x, y, z] = at(t)
            return [x, y, base + s * (z - base)]
          }),
          { samples: [i % 2 ? 131 : 187, 2], material: edge },
        )
        const wire = tube(curve(range, at), {
          segments: 168,
          sides: 8,
          radius: 0.012,
          material: brass,
        })
        return [side, wire]
      })
      .flat()
    const bottom = new T.Mesh(new T.BoxGeometry(7.4, 5.2, 0.064), edge)
    bottom.position.z = base - 0.032
    top.add(face, bottom, ...walls)
    shadow.position.z = base - 0.08
    clearSurface = () => {
      top.clear()
      for (const mesh of [face, ...walls]) mesh.dispose()
      bottom.geometry.dispose()
    }
  }
  // Soft contact shadow under the solid plinth.
  const texture = document.createElement('canvas')
  texture.width = 600
  texture.height = 480
  const ctx = texture.getContext('2d')!
  ctx.fillStyle = '#fff'
  for (const [blur, opacity] of [
    [30, 0.44],
    [6, 0.56],
  ] as const) {
    ctx.filter = 'blur(' + blur + 'px)'
    ctx.globalAlpha = opacity
    ctx.fillRect(115, 110, 370, 260)
  }
  const shadowMap = new T.CanvasTexture(texture)
  const shadow = new T.Mesh(
    new T.PlaneGeometry(12, 9.6),
    new T.MeshBasicNodeMaterial({
      map: shadowMap,
      color: 0x041521,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  world.add(shadow)

  const segments = 256,
    sides = 8
  const strands: Array<{
    wire: ReturnType<typeof tube>
    end: T.Mesh
    focus: T.Mesh
    color: number
  }> = []
  let family: Rays = []
  function setRays(rays: Rays) {
    family = rays
    rays.forEach((r, i) => {
      const center = i === middle
      const color = center ? 2 : i < middle ? 0 : 1
      if (!strands[i]) {
        const mat = (illustrated ? flat : material)[color]!
        const wire = tube(r.path, {
          segments,
          sides,
          radius: () => (center ? 0.037 : 0.021) * Math.min(2.6, Math.max(1, 735 / w)),
          material: mat,
        })
        const end = new T.Mesh(sphere, mat),
          focus = new T.Mesh(sphere, glow)
        wire.castShadow = end.castShadow = true
        end.scale.setScalar(center ? 0.069 : 0.043)
        focus.scale.setScalar(0.061)
        world.add(wire, end, focus)
        strands.push({ wire, end, focus, color })
      } else strands[i]!.wire.update(r.path)
      const { focus } = strands[i]!
      if (r.foci.length) {
        const p = r.path.evaluate(r.foci[0]!)
        focus.position.set(p.x, p.y, p.z)
      }
    })
    const start = rays[middle]!.path.evaluate(0)
    grip.position.set(start.x, start.y, start.z + 0.035)
    halo.position.copy(grip.position)
  }
  function reveal(distance: number, foci: boolean) {
    strands.forEach(({ wire, end, focus }, i) => {
      const r = family[i]!,
        s = Math.min(distance, r.length)
      wire.geometry.setDrawRange(0, Math.round((s / r.length) * segments) * sides * 6)
      const p = r.path.evaluate(s)
      end.position.set(p.x, p.y, p.z)
      focus.visible = foci && !!r.foci.length && r.foci[0]! <= s
    })
  }
  function style(p: Palette, dark: boolean, toon: boolean, lines: boolean) {
    illustrated = toon
    colors.forEach((c, i) =>
      c.value.set(p.stops[i]!).multiplyScalar(dark ? (i === 2 ? 0.31 : 0.46) : 0.68),
    )
    ink.value.set(p.ink)
    contour.value = lines ? (dark ? 0.13 : 0.32) : 0
    matte.color.set(p.stops[1])
    edgeColor.value.set(p.edge).multiplyScalar(dark ? 0.115 : 0.48)
    patch.material = toon ? matte : ceramic
    for (const [i, m] of material.entries()) {
      m.color.set(i === 2 ? 0xfff8dc : p.curve)
      if (i === 1) m.color.lerp(new T.Color(0xffda81), 0.44)
      m.emissive.copy(m.color).multiplyScalar(0.35)
      flat[i]!.color.copy(m.color)
    }
    for (const s of strands) s.wire.material = s.end.material = (toon ? flat : material)[s.color]!
    shadow.material.opacity = dark ? 0.86 : 0.51
  }
  let w = 1,
    hgt = 1
  function resize() {
    w = canvas.clientWidth
    hgt = canvas.clientHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, hgt, false)
  }
  function draw(az: number, el: number, zoom: number, clean: boolean) {
    const small = w < 820 || w / hgt < 1.12
    const span = clean
      ? Math.min(w * 0.96, hgt * 1.12)
      : small
        ? Math.min(w * 0.93, (hgt - (hgt < 710 ? 245 : 325)) * 1.22)
        : Math.min(w * 0.681, hgt * 1.04)
    const scale = (Math.max(95, span) * zoom) / 9

    const x = clean || small ? 0.5 : 0.634,
      y = clean ? 0.5 : small ? 0.465 : 0.448
    camera.left = (-w * x) / scale
    camera.right = (w * (1 - x)) / scale
    camera.top = (hgt * y) / scale
    camera.bottom = (-hgt * (1 - y)) / scale
    camera.position
      .set(Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el))
      .multiplyScalar(16)
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    halo.quaternion.copy(camera.quaternion)
    renderer.render(world, camera)
  }
  const picker = new T.Raycaster()
  function pick(x: number, y: number): Pair | undefined {
    picker.setFromCamera(new T.Vector2((x * 2) / w - 1, 1 - (y * 2) / hgt), camera)
    const hit = picker.intersectObject(patch)[0]
    if (hit) return [hit.point.x, hit.point.y]
  }
  // The mathematical guide lies on the silhouette. A drag just outside
  // the mesh still moves along it, even when the board has been rotated.
  function alongEdge(board: Board, x: number, y: number) {
    const p = new T.Vector3()
    let best = Infinity,
      v = 0
    for (let i = 0; i <= 512; i++) {
      const y0 = extent.v.a + (5.2 * i) / 512
      p.set(...board.xyz(extent.u.a, y0)).project(camera)
      const d = Math.hypot(((p.x + 1) * w) / 2 - x, ((1 - p.y) * hgt) / 2 - y)
      if (d < best) {
        best = d
        v = y0
      }
    }
    return v
  }
  function nearGrip(x: number, y: number) {
    const p = grip.position.clone().project(camera)
    return Math.hypot(((p.x + 1) * w) / 2 - x, ((1 - p.y) * hgt) / 2 - y) < 24
  }
  return {
    renderer,
    world,
    source(x: number, y: number, z: number) {
      grip.position.set(x, y, z)
      halo.position.copy(grip.position)
      grip.scale.setScalar(0.067)
      halo.scale.setScalar(0.64)
    },
    build,
    setRays,
    reveal,
    style,
    resize,
    draw,
    pick,
    alongEdge,
    nearGrip,
    dispose() {
      clearSurface()
      for (const s of strands) s.wire.dispose()
      for (const item of [
        ...material,
        ...flat,
        matte,
        ceramic,
        brass,
        edge,
        glow,
        studio,
        key.shadow,
        halo.geometry,
        sphere,
        shadowMap,
        shadow.geometry,
        shadow.material,
      ])
        item.dispose()
      renderer.dispose()
    },
  }
}
