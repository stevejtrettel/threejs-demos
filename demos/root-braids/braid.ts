import * as T from 'three-study/webgpu'
import type { cover } from '../../experiments/math/monodromy/cover.ts'

export const colors = ['#df5336', '#087d79', '#3a62bc', '#a14494', '#b57904']
export type Route = ReturnType<ReturnType<typeof cover>['route']>

// The third dimension is progress along the parameter loop. Rotate the
// complex plane around that axis to resolve apparent crossings.
export async function braid(stage: HTMLElement) {
  const canvas = stage.querySelector('canvas')!
  const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
  await renderer.init()
  renderer.setClearColor(0, 0)
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 5000)
  camera.position.z = 2000
  const group = new T.Group()
  scene.add(group, new T.HemisphereLight(0xfffcf5, 0xc4d8ff, 1.9))
  for (const [x, y, z, brightness] of [
    [-2, 4, 3, 2.1],
    [1, -1, 1, 0.65],
    [2, 3, -3, 2],
  ]) {
    const sun = new T.DirectionalLight(0xffffff, brightness)
    sun.position.set(x!, y!, z)
    scene.add(sun)
  }
  const paints = colors.map(
    color => new T.MeshStandardMaterial({ color, metalness: 0.19, roughness: 0.32 }),
  )
  const unit = new T.SphereGeometry(1, 32, 20)
  const beads = paints.map(m => new T.Mesh(unit, m))
  const labels = stage.querySelector<HTMLElement>('.labels')!
  const cursor = stage.querySelector<HTMLElement>('.cursor')!
  let route: Route,
    angle = 0.41,
    t = 0,
    w = 0,
    h = 0
  const pos = (u: number, z: Float64Array) =>
    new T.Vector3((u - 0.5) * (w - 80), z[0]! * h * 0.21, z[1]! * h * 0.21)
  function draw() {
    if (!route || !w || !h) return
    group.rotation.x = angle
    const u = route.length ? t / route.length : 0
    const { points } = route.at(t)
    points.forEach((z, i) => beads[i]!.position.copy(pos(u, z)))
    cursor.style.left = 40 + u * (w - 80) + 'px'
    const roots = route.at(0).points
    labels.querySelectorAll<HTMLElement>('b').forEach((b, j) => {
      const z = roots[j % roots.length]!
      b.style.top = h * (0.5 - 0.21 * (Math.cos(angle) * z[0]! - Math.sin(angle) * z[1]!)) + 'px'
    })
    renderer.render(scene, camera)
  }
  function build() {
    if (!route) return
    w = canvas.clientWidth
    h = canvas.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    Object.assign(camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 })
    camera.updateProjectionMatrix()
    for (const child of group.children)
      if (child instanceof T.Mesh && child.geometry !== unit) child.geometry.dispose()
    group.clear()
    const count = Math.max(1, route.length * 96)
    const paths = route.permutation.map(() => [] as T.Vector3[])
    for (let j = 0; j <= count; j++) {
      const u = j / count
      route.at(u * route.length).points.forEach((z, i) => paths[i]!.push(pos(u, z)))
    }
    const radius = Math.min(6, h * 0.015, (w - 80) / (Math.max(1, route.length) * 26))
    paths.forEach((p, i) => {
      const curve = new T.CatmullRomCurve3(p)
      const tube = new T.TubeGeometry(curve, Math.max(2, count * 2), radius, 16, false)
      group.add(new T.Mesh(tube, paints[i]))
      for (const point of [p[0], p.at(-1)!]) {
        const cap = new T.Mesh(unit, paints[i])
        cap.position.copy(point!)
        cap.scale.setScalar(radius * 1.28)
        group.add(cap)
      }
      beads[i]!.scale.setScalar(Math.max(radius * 2.25, 7))
      group.add(beads[i]!)
    })
    const n = paths.length
    labels.innerHTML = Array.from({ length: n * 2 }, (_, j) => {
      const i = j % n,
        source = j < n ? i : route.permutation.indexOf(i)
      return `<b style="color:${colors[source]};${j < n ? 'left' : 'right'}:4px">${'ABCDE'[i]}</b>`
    }).join('')
    draw()
  }
  new ResizeObserver(build).observe(canvas)
  let origin = 0
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId)
    origin = angle - e.clientY * 0.012
  }
  canvas.onpointermove = e => {
    if (canvas.hasPointerCapture(e.pointerId)) {
      angle = origin + e.clientY * 0.012
      draw()
    }
  }
  return {
    set(path: Route) {
      route = path
      t = 0
      build()
    },
    seek(time: number) {
      t = time
      draw()
    },
    reset() {
      angle = 0.41
      draw()
    },
  }
}
