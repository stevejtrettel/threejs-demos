import * as T from 'three-study/webgpu'
import { uv, fract, min, fwidth, smoothstep, color, mix, uniform, positionLocal } from 'three-study/tsl'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import { quartic } from './quartic.ts'
import { sampled, survey } from './implicit.ts'
import { lift, image, path } from './maps.ts'
import { reconstruct } from './links.ts'
import type { V, Surface } from '../intersection/trace.ts'
import type { Face } from '../atlas/mesh.ts'

function grid(tint: string) {
  const mat = new T.MeshStandardNodeMaterial({ side: T.DoubleSide, roughness: 0.45 })
  const coord = uv().mul(12)
  const d = fract(coord.add(0.5)).sub(0.5).abs().div(fwidth(coord).max(0.00001))
  mat.colorNode = mix(color('#154061'), color(tint), smoothstep(0.04, 0.92, min(d.x, d.y)))
  return mat
}
function geometry(points: V[], faces: Face[], analytic = false) {
  const g = new T.BufferGeometry().setFromPoints(points.map((p) => new T.Vector3(...p)))
  g.setIndex(faces.flat())
  if (analytic) {
    // A cone has no single normal at the apex. Split only the shading
    // vertices there and use the limiting direction in each incident face.
    const normals = points.map((p) => new T.Vector3(...quartic(p)[1]).normalize())
    const pos = g.getAttribute('position')
    const index = g.getIndex()!
    const extra: number[] = []
    for (let i = 0; i < index.count; i++) {
      const j = index.getX(i)
      if (normals[j]!.lengthSq() !== 0) continue
      const first = i - (i % 3)
      const mid = new T.Vector3()
      for (let k = first; k < first + 3; k++)
        mid.add(new T.Vector3().fromBufferAttribute(pos, index.getX(k)))
      mid.divideScalar(3)
      index.setX(i, normals.length)
      normals.push(new T.Vector3(...quartic([mid.x, mid.y, mid.z])[1]).normalize())
      extra.push(...points[j]!)
    }
    if (extra.length)
      g.setAttribute('position', new T.Float32BufferAttribute([...pos.array, ...extra], 3))
    g.setAttribute(
      'normal',
      new T.Float32BufferAttribute(
        normals.flatMap((n) => n.toArray()),
        3,
      ),
    )
  } else g.computeVertexNormals()
  return g
}
export async function scene(canvas: HTMLCanvasElement, invalidate: () => void) {
  const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
  await renderer.init()
  renderer.setClearColor(0, 0)
  const world = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 60)
  camera.up.set(0, 0, 1)
  camera.position.set(4, -7, 4)
  const controls = new OrbitControls(
    camera as unknown as ConstructorParameters<typeof OrbitControls>[0],
    canvas,
  )
  controls.enablePan = false
  controls.minZoom = 0.6
  controls.maxZoom = 5
  ;(controls as unknown as T.EventDispatcher<{ change: {} }>).addEventListener('change', invalidate)
  const key = new T.DirectionalLight(0xfff3d7, 2.5),
    rim = new T.DirectionalLight(0xbbefff, 2.1)
  key.position.set(3, -4, 6)
  rim.position.set(-4, 3, 1)
  const left = new T.Group(),
    right = new T.Group()
  world.add(key, rim, new T.HemisphereLight(0xf0ffff, 0xababef, 1.15), left, right)
  const cut = uniform(3)
  const skin = new T.MeshStandardNodeMaterial({ side: T.DoubleSide, roughness: 0.36 })
  const gap = cut.sub(positionLocal.z)
  skin.maskNode = gap.greaterThanEqual(0)
  const base = mix(color('#306caa'), color('#56e4c4'), positionLocal.z.mul(0.26).add(0.5))
  skin.colorNode = mix(color('#ffbb53'), base, smoothstep(0.002, 0.035, gap))
  const gold = new T.MeshStandardMaterial({ color: 0xffb338, emissive: 0x9f4804, roughness: 0.31 })
  const rose = new T.MeshStandardMaterial({ color: 0xff6593, emissive: 0x9c203e })
  const white = new T.MeshStandardMaterial({ color: 0xfff7dd, emissive: 0x888070 })
  const patch = new T.MeshStandardMaterial({ color: 0x32bfb7, side: T.DoubleSide, roughness: 0.49 })
  const wire = new T.LineBasicMaterial({ color: 0x072837, transparent: true, opacity: 0.36 })
  const glass = new T.MeshPhysicalMaterial({
    color: 0x9fc8ff,
    transparent: true,
    opacity: 0.14,
    roughness: 0.27,
    depthWrite: false,
  })
  const grids = [grid('#64d2ee'), grid('#51e1c0')]
  const sphere = new T.SphereGeometry(1, 28, 18)
  function dot(group: T.Group, p: V, r: number, mat: T.Material) {
    const ball = new T.Mesh(sphere, mat)
    ball.position.set(...p)
    ball.scale.setScalar(r)
    group.add(ball)
    return ball
  }
  function line(group: T.Group, pts: V[], radius: number, mat: T.Material, closed = false) {
    const curve = new T.CatmullRomCurve3(
      pts.map((p) => new T.Vector3(...p)),
      closed,
    )
    group.add(
      new T.Mesh(new T.TubeGeometry(curve, Math.max(64, pts.length * 2), radius, 9, closed), mat),
    )
  }
  let mode = -1,
    span = 1
  function clear(next: number) {
    if (mode !== next) {
      camera.zoom = 1
      mode = next
    }
    for (const group of [left, right]) {
      for (const obj of group.children)
        if ((obj instanceof T.Mesh || obj instanceof T.Line) && obj.geometry !== sphere)
          obj.geometry.dispose()
      group.clear()
    }
  }
  const level = sampled(quartic, 2, 32)
  const roots = survey(quartic, 2)
  let lastLevel = -1
  function morse(a: number, slice: number, markers: boolean) {
    cut.value = slice === 0 ? 3 : 1.75 - 3.5 * slice
    if (mode !== 0 || lastLevel !== a) {
      clear(0)
      lastLevel = a
      span = 2.93
      const { points, faces } = level(a)
      if (faces.length) left.add(new T.Mesh(geometry(points, faces, true), skin))
      for (const { p, value } of roots) if (Math.abs(value - a) < 1e-8) dot(left, p, 0.079, gold)
    }
    for (const obj of left.children)
      if (obj instanceof T.Mesh && obj.geometry === sphere)
        obj.visible = obj.position.z <= cut.value && (markers || a === 0 || a === 3)
  }
  let moving: T.Mesh[] = [],
    lastExample = -1
  function displayImage(umbrella: boolean, t: number, s: number) {
    const p = image(umbrella, t, s)
    if (umbrella) p[2] -= 0.5
    return p
  }
  function resolve(umbrella: boolean, phase: number) {
    if (mode !== 1 || lastExample !== +umbrella) {
      clear(1)
      span = 1.58
      lastExample = +umbrella
      moving = []
      for (const [i, group] of [left, right].entries()) {
        const map = i === 0 ? lift : displayImage
        const at = (u: number, v: number) =>
          map(umbrella, umbrella ? 2 * u - 1 : u * 2 * Math.PI, 2 * v - 1)
        const g = new T.PlaneGeometry(1, 1, 96, 48)
        const { position, uv } = g.attributes
        for (let j = 0; j < position!.count; j++) position!.setXYZ(j, ...at(uv!.getX(j), uv!.getY(j)))
        position!.needsUpdate = true
        g.computeVertexNormals()
        group.add(new T.Mesh(g, grids[i]!))
        if (i === 0)
          line(
            group,
            Array.from({ length: 64 }, (_, k) => at(k / (umbrella ? 63 : 64), 0.5)),
            0.022,
            gold,
            !umbrella,
          )
        else if (umbrella) {
          line(
            group,
            [
              [0, 0, -0.5],
              [0, 0, 0.5],
            ],
            0.025,
            gold,
          )
          line(
            group,
            [
              [0, 0, -1.2],
              [0, 0, -0.5],
            ],
            0.018,
            rose,
          )
        } else dot(group, [0, 0, 0], 0.068, gold)
        line(
          group,
          Array.from({ length: 144 }, (_, k) => map(umbrella, ...path(umbrella, k / 144))),
          0.011,
          white,
          true,
        )
        moving.push(dot(group, [0, 0, 0], 0.08, rose))
      }
    }
    const [t, s] = path(umbrella, phase)
    moving[0]!.position.set(...lift(umbrella, t, s))
    moving[1]!.position.set(...displayImage(umbrella, t, s))
  }
  function links(
    field: Surface,
    center: V,
    r: number,
    fill: boolean,
    showSphere: boolean,
    mesh: boolean,
  ) {
    clear(2)
    span = 0.74
    const { points, faces, loops, failures, stopped } = reconstruct(field, center, r, fill)
    if (faces.length) {
      const g = geometry(points, faces)
      left.add(new T.Mesh(g, patch))
      if (mesh) left.add(new T.LineSegments(new T.WireframeGeometry(g), wire))
    }
    loops.forEach((loop, i) => line(left, loop, 0.009, i ? rose : gold, true))
    if (showSphere) dot(left, [0, 0, 0], r, glass)
    if (fill || !loops.length) dot(left, [0, 0, 0], 0.025, white)
    return { count: loops.length, faces: faces.length, failures, stopped }
  }
  function draw() {
    const ratio = Math.min(2, devicePixelRatio)
    const w = Math.max(1, Math.round(canvas.clientWidth * ratio)),
      h = Math.max(1, Math.round(canvas.clientHeight * ratio))
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false)
    const half = mode === 1 ? 2 : 1
    camera.top = span * Math.max(1, (half * h) / w)
    camera.right = (camera.top * w) / h
    camera.bottom = -camera.top
    camera.left = -camera.right
    camera.updateProjectionMatrix()
    controls.update()
    const offset = mode === 1 ? camera.right / (2 * camera.zoom) : 0
    right.position.set(offset, 0, 0).applyQuaternion(camera.quaternion)
    left.position.copy(right.position).negate()
    renderer.render(world, camera)
  }
  return { morse, resolve, links, draw, roots }
}
