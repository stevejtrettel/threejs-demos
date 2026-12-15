import * as T from 'three-study/webgpu'
import { OrbitControls } from 'three-study/examples/jsm/controls/OrbitControls.js'
import type { platformLoop } from '../../experiments/math/linkages/platform.ts'

type Loop = ReturnType<typeof platformLoop>

// World Z is height. Reorient only at the Three.js boundary.
export async function scene(canvas: HTMLCanvasElement, loop: Loop, secondLeg?: number) {
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: true })
  await renderer.init()
  renderer.setClearColor(0, 0)
  const world = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 80)
  const orbit = new OrbitControls(camera, canvas)
  orbit.enablePan = false
  orbit.minZoom = 0.5
  orbit.maxZoom = 4
  const root = new T.Group()
  root.rotation.x = -Math.PI / 2
  root.position.y = -1.18
  world.add(root, new T.HemisphereLight(0xfffcf7, 0xc0d3e5, 1.65))
  for (const [x, y, z, i] of [
    [5, 7, 4, 2.4],
    [-4, 1, -5, 1.8],
    [-4, 3, 5, 0.45],
  ]) {
    const light = new T.DirectionalLight(0xfff8e9, i)
    light.position.set(x, y, z)
    world.add(light)
  }
  const metal = (color: string) => new T.MeshStandardMaterial({ color, metalness: 0.25, roughness: 0.32 })
  const sky = metal('#367f9b'),
    teal = metal('#037870'),
    navy = metal('#163448'),
    brass = metal('#bc8738'),
    red = metal('#df5034')
  const shell = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0.23,
    depthWrite: false,
    color: '#47758c',
  })
  const sphere = new T.SphereGeometry(1, 32, 24),
    bar = new T.CylinderGeometry(1, 1, 1, 24)
  const base = new T.Mesh(new T.CylinderGeometry(2.21, 2.25, 0.055, 100), metal('#e0e5dc'))
  base.rotation.x = Math.PI / 2
  base.position.z = -0.085
  root.add(base)
  for (const radius of [0.7, 1.4, 2.1]) {
    const ring = new T.Mesh(
      new T.RingGeometry(radius - 0.004, radius + 0.004, 128),
      new T.MeshBasicMaterial({ color: '#a7b9b3' }),
    )
    ring.position.z = -0.056
    root.add(ring)
  }
  const axis = new T.Vector3(0, 1, 0)
  function joint(group: T.Group, r: number, paint: T.Material) {
    const mesh = new T.Mesh(sphere, paint)
    mesh.scale.setScalar(r)
    group.add(mesh)
    return mesh
  }
  function rod(group: T.Group, r: number, paint: T.Material) {
    const mesh = new T.Mesh(bar, paint)
    group.add(mesh)
    return (a: T.Vector3, b: T.Vector3) => {
      const delta = b.clone().sub(a)
      mesh.position.lerpVectors(a, b, 0.5)
      mesh.scale.set(r, delta.length(), r)
      mesh.quaternion.setFromUnitVectors(axis, delta.normalize())
    }
  }
  const vector = (a: readonly number[]) => new T.Vector3(a[0], a[1], a[2])
  const { legs, leg, graph, model } = loop
  const feet = graph.points.slice(6).map(vector)
  const color = (i: number, normal: T.Material) => (i === leg ? red : i === secondLeg ? teal : normal)
  feet.forEach((p, i) => joint(root, 0.095, color(i, brass)).position.copy(p))
  const lower = legs.map((_, i) => rod(root, 0.045, color(i, brass)))
  const upper = legs.map((_, i) => rod(root, 0.025, color(i, navy)))
  function frame(ghost: boolean) {
    const group = new T.Group()
    root.add(group)
    const joints = legs.map((_, i) =>
      joint(group, i === 2 ? 0.108 : 0.081, ghost ? shell : i === 2 ? red : navy),
    )
    const edges = graph.bars.map(([a, b]) =>
      rod(group, ghost ? 0.017 : 0.032, ghost ? shell : a === 2 || b === 2 ? teal : sky),
    )
    return (xyz: T.Vector3[], visible = true) => {
      group.visible = visible
      joints.forEach((p, i) => p.position.copy(xyz[i]))
      edges.forEach((draw, i) => {
        const [a, b] = graph.bars[i]
        draw(xyz[a], xyz[b])
      })
    }
  }
  const pose = frame(false),
    reference = frame(true)
  const seed = graph.points.map(vector)
  const render = () => renderer.render(world, camera)
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    const ratio = w / h
    const size = Math.max(2.33, 2.42 / ratio)
    camera.top = size
    camera.bottom = -size
    camera.left = -size * ratio
    camera.right = size * ratio
    camera.updateProjectionMatrix()
    render()
  }
  function reset() {
    camera.position.set(4.5, 3.6, 8)
    camera.zoom = 1
    orbit.update()
    resize()
  }
  orbit.addEventListener('change', render)
  new ResizeObserver(resize).observe(canvas)
  reset()
  return {
    reset,
    draw(x: Float64Array, ghost: boolean, start?: Float64Array) {
      const points = model.unpack(x).map(vector)
      pose(points)
      reference(start ? model.unpack(start).map(vector) : seed, ghost)
      feet.forEach((p, i) => {
        const end = points[i]
        const sleeve = p.clone().lerp(end, Math.min(0.85, 1.15 / p.distanceTo(end)))
        lower[i](p, sleeve)
        upper[i](sleeve, end)
      })
      render()
    },
  }
}
