import * as T from 'three-study/webgpu'
import {
  color,
  cos,
  fract,
  fwidth,
  length,
  max,
  mix,
  smoothstep,
  uniform,
  uv,
  vec2,
} from 'three-study/tsl'
import { gridInk } from 'kit/three'
import { project, type model } from './model.ts'
import type { Palette } from '../_shared/studies/palettes.ts'

const N = 160,
  M = 320
type Model = ReturnType<typeof model>

function porcelain() {
  const modulus = uniform(new T.Vector2()),
    divisions = uniform(24)
  const fibers = uniform(0),
    circles = uniform(0),
    cursor = uniform(0),
    highlight = uniform(0)
  const low = uniform(new T.Color()),
    high = uniform(new T.Color()),
    ink = uniform(new T.Color())
  const p = uv()
  const rows = max(modulus.y.mul(divisions).round(), 1)
  const cells = p.mul(vec2(divisions, rows))
  // Center each motif in its cell, measuring radii with the flat Gram metric.
  const local = fract(cells).sub(0.5)
  const y = local.y.div(rows).mul(divisions)
  const radius = length(vec2(local.x.add(y.mul(modulus.x)), y.mul(modulus.y)))
  const edge = max(fwidth(radius), 0.0001)
  const ring = smoothstep(edge.mul(-0.5).add(0.26), edge.mul(0.5).add(0.26), radius)
    .oneMinus()
    .mul(smoothstep(0.15, 0.3, edge).oneMinus())
  const grid = gridInk(cells, 1.15)
  const stripes = gridInk(vec2(cells.y.mul(2)), 1.6)
  const pattern = mix(mix(grid, ring, circles), stripes, fibers)
  const band = cos(p.y.sub(0.13).mul(6.2831853)).mul(0.5).add(0.5)
  const glaze = mix(low, high, band)
  const line = gridInk(vec2(p.y.sub(cursor)), 4).mul(highlight)
  const material = new T.MeshPhysicalNodeMaterial({
    side: T.DoubleSide,
    roughness: 0.31,
    clearcoat: 0.32,
  })
  material.colorNode = mix(mix(glaze, ink, pattern.mul(0.86)), new T.Color('#ffae39'), line)
  material.emissiveNode = color('#b9580d').mul(line)
  return {
    material,
    modulus,
    divisions,
    cursor,
    highlight,
    paint(palette: Palette, mode: string) {
      low.value.set(palette.stops[0])
      high.value.set(palette.stops[2])
      ink.value.set('#04192b')
      fibers.value = Number(mode === 'Fibers')
      circles.value = Number(mode === 'Disks')
    },
  }
}

export async function scene(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGPURenderer({ canvas, alpha: true, antialias: true })
  await renderer.init()
  renderer.setClearColor(0, 0)
  renderer.toneMapping = T.ACESFilmicToneMapping
  const world = new T.Scene(),
    camera = new T.PerspectiveCamera(30, 1, 0.01, 100)
  const shader = porcelain()
  const geometry = new T.PlaneGeometry(1, 1, N, M)
  const mesh = new T.Mesh(geometry, shader.material)
  const key = new T.DirectionalLight(0xfff3da, 3.2),
    rim = new T.DirectionalLight(0xbceaff, 3.7)
  key.position.set(-3, 6, 4)
  rim.position.set(2, 3, -4)
  const stand = new T.Group()
  stand.add(mesh)
  world.add(stand, key, rim, new T.HemisphereLight(0xf2faff, 0x99b4db, 1.28))
  let frame = 0
  function draw() {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        renderer.render(world, camera)
      })
  }
  function reset() {
    camera.position.set(0, 0, 4.7)
    stand.rotation.set(1.18, -0.38, -0.18)
    draw()
  }
  function resize(clean: boolean) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    renderer.setSize(w, h, false)
    const small = w < 820 || w / h <= 1.12,
      short = h < 500
    const x = clean ? 0.5 : short ? 0.61 : small ? 0.5 : 0.636
    const y = clean ? 0.5 : short ? 0.43 : small ? 0.5 - 48 / h : 0.455
    const span = clean
      ? Math.min(w, h)
      : short
        ? Math.min(w * 0.68, h * 0.8)
        : small
          ? Math.min(w, h - 300)
          : Math.min(w * 0.68, h * 0.88)
    camera.zoom = Math.max(100, span) / h
    camera.setViewOffset(w, h, w * (0.5 - x), h * (0.5 - y), w, h)
    draw()
  }
  canvas.onpointerdown = e => canvas.setPointerCapture(e.pointerId)
  canvas.onpointermove = e => {
    if (!canvas.hasPointerCapture(e.pointerId)) return
    stand.quaternion.premultiply(
      new T.Quaternion().setFromEuler(new T.Euler(0.008 * e.movementY, 0.008 * e.movementX, 0)),
    )
    draw()
  }
  canvas.onwheel = e => {
    e.preventDefault()
    camera.position.z = T.MathUtils.clamp(camera.position.z * Math.exp(e.deltaY * 0.001), 1.3, 12)
    draw()
  }
  reset()
  let cached: Model | undefined
  let rows: ReturnType<Model['fiber']>[] = []
  function shape(torus: Model, angle: number) {
    if (cached !== torus) {
      cached = torus
      rows = Array.from({ length: M }, (_, j) => torus.fiber(j / M))
      shader.modulus.value.set(...torus.modulus)
    }
    const position = geometry.getAttribute('position')
    for (let j = 0; j <= M; j++) {
      const row = rows[(M - j) % M]!
      for (let i = 0; i <= N; i++)
        position.setXYZ(j * (N + 1) + i, ...project(row.lift((4 * Math.PI * (i % N)) / N), angle))
    }
    position.needsUpdate = true
    geometry.computeVertexNormals()
    const normals = geometry.getAttribute('normal')
    function join(i: number, j: number) {
      const n = new T.Vector3()
        .fromBufferAttribute(normals, i)
        .add(new T.Vector3().fromBufferAttribute(normals, j))
        .normalize()
      normals.setXYZ(i, n.x, n.y, n.z)
      normals.setXYZ(j, n.x, n.y, n.z)
    }
    for (let j = 0; j <= M; j++) join(j * (N + 1), j * (N + 1) + N)
    for (let i = 0; i <= N; i++) join(i, M * (N + 1) + i)
    geometry.computeBoundingSphere()
    const sphere = geometry.boundingSphere!
    mesh.scale.setScalar(1 / sphere.radius)
    mesh.position.copy(sphere.center).multiplyScalar(-1 / sphere.radius)
    draw()
  }
  return {
    draw,
    reset,
    resize,
    shape,
    shader,
    dispose() {
      cancelAnimationFrame(frame)
      canvas.onwheel = canvas.onpointerdown = canvas.onpointermove = null
      geometry.dispose()
      shader.material.dispose()
      renderer.dispose()
    },
  }
}
