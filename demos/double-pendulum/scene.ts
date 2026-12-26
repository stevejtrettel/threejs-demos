import * as T from 'three-study/webgpu'
import {
  color,
  hash,
  instanceIndex,
  mix,
  positionGeometry,
  storage,
  uniform,
  uint,
  vec2,
  vec3,
  vertexIndex,
  varying,
} from 'three-study/tsl'
import { phaseView } from './phase.ts'
import { capacity, history, pendulums, rod } from './flow.ts'

export async function scene(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
  await renderer.init()
  if (!('isWebGPUBackend' in renderer.backend)) throw new Error('This study requires WebGPU.')
  renderer.setClearColor(0, 0)
  const world = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 4000)
  camera.position.z = 2000
  const sim = pendulums(renderer)
  const state = storage(sim.state.value, 'vec4', capacity).toReadOnly()
  const chosen = uniform(0, 'uint')
  const scale = uniform(1),
    size = uniform(0.01),
    alpha = uniform(0.1)
  const left = new T.Group(),
    right = new T.Group()
  world.add(left, right)
  const phase = phaseView(left)
  const path = new T.BufferGeometry()
  path.setAttribute('position', new T.BufferAttribute(new Float32Array(9), 3))
  const disk = new T.CircleGeometry(1, 12)
  const batch: { count: number }[] = []
  const materials: T.Material[] = []
  const selectedColor = color('#ffb34d')
  const cool = uniform(new T.Color('#40e5da')),
    violet = uniform(new T.Color('#808aff'))
  // Two passes. The selected mechanism and its phase point are drawn last
  // in gold, using the exact same state index in both projections.
  for (const single of [false, true]) {
    const id = single ? chosen : instanceIndex
    const p = state.element(id)
    const tint = single ? selectedColor : varying(mix(cool, violet, hash(id)))
    const first = rod(p.x),
      second = first.add(rod(p.y))
    const mark = phase.project(p)
    function material(opacity: T.Node<'float'> | number) {
      const m = new T.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
      })
      m.colorNode = tint
      if (typeof opacity === 'number') m.opacity = opacity
      else m.opacityNode = opacity
      materials.push(m)
      return m
    }
    function add(group: T.Group, obj: T.Object3D, order: number) {
      obj.renderOrder = (single ? 10 : 0) + order
      obj.frustumCulled = false
      if (!single) batch.push(Object.assign(obj, { count: 1 }))
      group.add(obj)
    }
    const line = new T.LineBasicNodeMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
    })
    line.colorNode = tint
    line.opacityNode = single ? uniform(1) : alpha
    line.positionNode = vec3(
      vertexIndex.equal(0).select(vec2(0), vertexIndex.equal(1).select(first, second)).mul(0.5),
      0,
    )
    materials.push(line)
    add(right, new T.Line(path, line), 1)
    for (const [group, pos] of [
      [left, mark],
      [right, vec3(first.mul(0.5), 0)],
      [right, vec3(second.mul(0.5), 0)],
    ] as const) {
      const m = material(single ? 1 : alpha.mul(4).clamp(0.45, 0.92))
      if (group === left && !single)
        m.opacityNode = varying(alpha.mul(5).clamp(0.65, 1).mul(mark.z.mul(0.47).add(0.78).clamp()))
      m.positionNode = pos.add(positionGeometry.mul(single ? scale.mul(5) : size))
      add(group, new T.Mesh(disk, m), 2)
    }
  }
  const trailGeometry = new T.BufferGeometry()
  trailGeometry.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * history), 3))
  const trailInk = new T.LineBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
  })
  trailInk.positionNode = sim.past(vertexIndex).mul(0.5)
  trailInk.colorNode = varying(mix(cool, violet, hash(instanceIndex)))
  trailInk.opacityNode = varying(
    vertexIndex.toFloat().div(history).oneMinus().mul(alpha.mul(2).min(0.65)),
  )
  const trail = Object.assign(new T.Line(trailGeometry, trailInk), { count: 1 })
  trail.frustumCulled = false
  right.add(trail)
  // Reproject the selected state history, including while paused. Draw
  // separate segments so a cut in the flat chart never bridges ±π.
  const goldPath = new T.BufferGeometry()
  goldPath.setAttribute('position', new T.BufferAttribute(new Float32Array(6 * (history - 1)), 3))
  const goldInk = new T.LineBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    color: 0xffb34d,
  })
  const k = vertexIndex.div(uint(2)).toUint()
  const a = phase.project(sim.pastState(chosen, k)),
    b = phase.project(sim.pastState(chosen, k.add(1)))
  goldInk.positionNode = vertexIndex.mod(2).equal(0).select(a, b)
  goldInk.opacityNode = varying(
    a.sub(b).length().lessThan(1).select(k.toFloat().div(history).oneMinus(), 0),
  )
  const gold = new T.LineSegments(goldPath, goldInk)
  gold.frustumCulled = false
  gold.renderOrder = 5
  left.add(gold)
  function resize(panels: HTMLElement[]) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    camera.left = 0
    camera.right = w
    camera.top = h
    camera.bottom = 0
    camera.updateProjectionMatrix()
    for (const [i, g] of [left, right].entries()) {
      const rect = panels[i]!.getBoundingClientRect()
      g.position.set(rect.x + rect.width / 2, h - rect.y - rect.height / 2, 0)
      g.scale.setScalar(rect.width / 2)
      scale.value = 2 / rect.width
    }
  }
  return {
    sim,
    resize,
    chosen,
    phase,
    trail,
    gold,
    draw(count: number, dark: boolean) {
      phase.paint(dark)
      cool.value.set(dark ? '#43f1d2' : '#00796f')
      violet.value.set(dark ? '#969aff' : '#483995')
      alpha.value = Math.min(0.72, 1.1 / Math.sqrt(count))
      size.value = scale.value * (count > 512 ? 1.65 : 2.4)
      for (const obj of batch) obj.count = count
      trail.count = count
      renderer.render(world, camera)
    },
    dispose() {
      phase.dispose()
      goldPath.dispose()
      goldInk.dispose()
      sim.dispose()
      for (const item of [path, disk, ...materials, trailInk, trailGeometry]) item.dispose()
      renderer.dispose()
    },
  }
}
