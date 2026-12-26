/**
 * The area of the stable norm ball over the space of punctured tori.
 * stable-norm-graph, rebuilt on kit/subjects/stable-norm and computed as it loads.
 *
 * The area does not depend on the marking, so the landscape repeats. Its wells
 * are the hexagonal torus and its passes are the square torus. One fundamental
 * domain is outlined.
 */
import './style.css'
import { curve, type Pair } from 'kit/math'
import { markedTorus } from 'kit/subjects/stable-norm'
import { sheet, tube } from 'kit/three'
import * as T from 'three-study/webgpu'
import { color, fract, fwidth, mix, positionLocal, smoothstep } from 'three-study/tsl'
import { OrbitControls } from 'three-study/addons/controls/OrbitControls.js'
import { copies, domainEdges } from '../norm-ball-bracket/moduli.ts'
import {
  cutoff,
  height,
  highest,
  landscape,
  lift,
  lowest,
  radius,
  relief,
  widest,
} from './model.ts'

document.title = 'Area of the stable norm ball'
const root = document.createElement('main')
root.innerHTML = `
<canvas></canvas>
<header>
  <h1>Area of the stable norm ball</h1>
  <p>Over the hyperbolic punctured tori <i>x² + y² + z² = xyz</i>, from
  ${lowest.toFixed(4)} at the hexagonal torus to ${highest.toFixed(4)} on the rim.</p>
  <ul><li class="hexagonal">hexagonal torus</li><li class="square">square torus</li></ul>
  <p class="note">Inner polygons at cutoff ${cutoff}. On the rim the outer polygon
  has area ${widest.toFixed(4)} more, and at the center far less.</p>
</header>`
document.body.append(root)
const canvas = root.querySelector('canvas')!

const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: true })
await renderer.init()
renderer.setClearColor(0, 0)
const camera = new T.PerspectiveCamera(35, 1, 0.1, 100)
camera.position.set(5, 7.2, 8)
// Three's types for these controls predate the camera's and omit their events.
type Camera = ConstructorParameters<typeof OrbitControls>[0]
type Events = { addEventListener(type: 'change', listener: () => void): void }
const controls = new OrbitControls(camera as unknown as Camera, canvas) as OrbitControls & Events
controls.target.set(0, 0.5, 0)
controls.enablePan = false
const world = new T.Scene()
const key = new T.DirectionalLight(0xfff4e4, 2.4)
key.position.set(-3, 6, 2)
world.add(key, new T.HemisphereLight(0xffffff, 0xd8cfc0, 1.7))

function terrain() {
  // Recover the area from the height, so colors and contours are drawn per pixel.
  const level = positionLocal.y
    .div(height)
    .clamp(0, 1)
    .pow(1 / relief)
  const shade = level
    .mul((highest - lowest) / 0.028)
    .clamp(0, 1)
    .pow(0.32)
  const basin = mix(color('#0e2a63'), color('#d9a93e'), smoothstep(0, 0.5, shade))
  const slopes = mix(basin, color('#cb4f4a'), smoothstep(0.5, 1, shade))
  const contour = level.pow(1 / 2.2).mul(41)
  const pixels = fract(contour.add(0.5)).sub(0.5).abs().div(fwidth(contour).max(1e-5))
  const ink = smoothstep(0.3, 1.2, pixels).oneMinus().mul(0.5)
  const material = new T.MeshStandardNodeMaterial({ side: T.DoubleSide, roughness: 0.75 })
  material.colorNode = mix(slopes, color('#1d1d1d'), ink)
  return material
}

function above(point: Pair, lifted: number) {
  const [x, y, z] = lift(point)
  return [x, y + lifted, z] as const
}

/** The last parameter for which an edge running to the cusp is still on the disk. */
function exit(edge: (t: number) => Pair) {
  let inside = 0,
    outside = 1
  for (let i = 0; i < 40; i++) {
    const middle = (inside + outside) / 2
    if (Math.hypot(...edge(middle)) < radius) inside = middle
    else outside = middle
  }
  return inside
}

function addOutline() {
  const { hexToSquare, squareToCusp, hexToCusp } = domainEdges(0.02)
  const options = { radius: 0.016, segments: 90, sides: 8, color: 0x2c2c2c }
  for (const edge of [hexToSquare, squareToCusp, hexToCusp]) {
    const end = edge === hexToSquare ? 1 : exit(edge)
    world.add(
      tube(
        curve([0, end], t => above(edge(t), 0.005)),
        options,
      ),
    )
  }
  const rim = curve([0, 2 * Math.PI], t => above([radius * Math.cos(t), radius * Math.sin(t)], 0))
  world.add(tube(rim, { radius: 0.025, segments: 360, sides: 10, closed: true, color: 0x9e998f }))
}

function addMarkers(points: Pair[], ink: string) {
  const ball = new T.SphereGeometry(0.045, 24, 16)
  const material = new T.MeshStandardNodeMaterial({ color: ink, roughness: 0.4 })
  for (const point of points) {
    const marker = new T.Mesh(ball, material)
    marker.position.set(...above(point, 0.03))
    world.add(marker)
  }
}

function draw() {
  renderer.render(world, camera)
}

function resize() {
  const { clientWidth: width, clientHeight: tall } = canvas
  renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  renderer.setSize(width, tall, false)
  camera.aspect = width / tall
  // Keep the whole disk in view in a narrow window.
  camera.zoom = Math.min(1, camera.aspect / 1.15)
  // Leave room for the text, beside the surface or above it.
  const [right, down] = camera.aspect > 1 ? [0.1, 0.04] : [0, 0.1]
  camera.setViewOffset(width, tall, -right * width, -down * tall, width, tall)
  draw()
}

world.add(sheet(landscape, { samples: [81, 241], material: terrain() }))
addOutline()
addMarkers(copies(markedTorus([3, 3, 3]), radius), '#2c2c2c')
addMarkers(copies(markedTorus([2 * Math.SQRT2, 2 * Math.SQRT2, 4]), radius), '#3e938f')
controls.addEventListener('change', draw)
addEventListener('resize', resize)
controls.update()
resize()
