/**
 * art-linkages — ℳ⁴_L, the configuration space of a closed chain of four unit
 * rods pinned L apart, as a path-traced object.
 *
 * Same surface as demos/linkage-config-space (joint work with Edmund Harriss,
 * Aaron Abrams and Dave Bachmann): a pose is the directions θ₁, θ₂, θ₃ of the
 * first three rods, and the chain closes exactly when
 *     |L − e^{iθ₁} − e^{iθ₂} − e^{iθ₃}| = 1,
 * a surface in the cube [−π, π]³ with opposite faces glued (the 3-torus):
 * genus 4 for L < 2, pinched at L = 2, a sphere for 2 < L < 4, a point at 4.
 * The demo ray-marches it; here it is meshed (math-art kit, marching
 * tetrahedra) so the path tracer sees a real surface. Colour as in the demo:
 * the height of the middle hinge above the base, Im p₂ = sin θ₁ + sin θ₂ —
 * rose above, teal below, cream on the line.
 *
 * Extra for art: the cube as a thin frame, and periodic copies (the surface
 * lives in a 3-torus, so it tiles space).
 */
import * as THREE from 'three'

import { createArtPage } from 'math-art-kit/art3d'
import { type LCH, colorControls, gradientTexture, oklchHex } from 'math-art-kit/color'
import { implicitMesh } from 'math-art-kit/implicit'
import { foldLast } from 'math-art-kit/render-panel'

const state = {
  L: 2.2,
  n: 128,
  copies: 1,
  frame: true,
  frameWidth: 0.012,
  above: [0.6, 0.16, 355] as LCH,
  below: [0.6, 0.13, 205] as LCH,
  line: [0.92, 0.04, 80] as LCH,
  finish: { roughness: 0.35, clearcoat: 0.4, glass: 0 },
  frameColor: [0.3, 0.02, 260] as LCH,
}

const page = createArtPage({
  title: 'Linkage configuration surfaces',
  fileName: () => `linkage-L${state.L.toFixed(2).replace('.', '_')}${state.copies > 1 ? `-x${state.copies}` : ''}`,
})
const content = new THREE.Group()
page.stage.add(content)

const surfaceMat = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide })
const frameMat = new THREE.MeshPhysicalMaterial({ roughness: 0.4 })

/** The cube [−π, π]³ drawn as [−1, 1]³. */
const final = () => page.quality() === 'final'

const field = (x: number, y: number, z: number) => {
  const a = Math.PI * x, b = Math.PI * y, c = Math.PI * z
  const re = state.L - Math.cos(a) - Math.cos(b) - Math.cos(c)
  const im = -Math.sin(a) - Math.sin(b) - Math.sin(c)
  return re * re + im * im - 1
}

let surface: THREE.BufferGeometry | null = null

/** u carries the middle hinge's height Im p₂ = sin θ₁ + sin θ₂ ∈ [−2, 2] for the gradient texture. */
const heightUV = (x: number, y: number): [number, number] => [(Math.sin(Math.PI * x) + Math.sin(Math.PI * y) + 2) / 4, 0.5]

/** below (teal) → on the line (cream) → above (rose), easing as the demo's ink. */
function ramp(): THREE.CanvasTexture {
  const stops: [number, LCH][] = []
  for (let k = 0; k <= 16; k++) {
    const u = k / 16
    const t = Math.max(-1, Math.min(1, (4 * u - 2) / 1.1))
    const w = Math.abs(t) ** 0.8
    const end = t >= 0 ? state.above : state.below
    stops.push([u, [state.line[0] + w * (end[0] - state.line[0]), state.line[1] + w * (end[1] - state.line[1]), end[2]]])
  }
  return gradientTexture(stops)
}

function remesh(): void {
  surface?.dispose()
  surface = implicitMesh(field, { min: [-1, -1, -1], max: [1, 1, 1], n: final() ? state.n : Math.min(state.n, 56), uv: heightUV })
  layout()
}

/** Place the copies (and frames) of the fundamental cube. */
function layout(): void {
  content.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh && m.geometry !== surface) m.geometry.dispose()
  })
  content.clear()
  if (!surface) return
  const k = state.copies
  for (let i = 0; i < k; i++)
    for (let j = 0; j < k; j++)
      for (let l = 0; l < k; l++) {
        const offset = new THREE.Vector3(2 * i - (k - 1), 2 * j - (k - 1), 2 * l - (k - 1))
        const m = new THREE.Mesh(surface, surfaceMat)
        m.position.copy(offset)
        m.castShadow = m.receiveShadow = true
        content.add(m)
        if (state.frame) {
          const f = cubeFrame(state.frameWidth)
          f.position.copy(offset)
          content.add(f)
        }
      }
  page.changed()
}

/** The twelve edges of [−1, 1]³ as tubes. */
function cubeFrame(r: number): THREE.Group {
  const g = new THREE.Group()
  const corners = [-1, 1]
  const add = (a: THREE.Vector3, b: THREE.Vector3) => {
    const len = a.distanceTo(b)
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), frameMat)
    m.position.copy(a).add(b).multiplyScalar(0.5)
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    m.castShadow = true
    g.add(m)
  }
  for (const y of corners) for (const z of corners) add(new THREE.Vector3(-1, y, z), new THREE.Vector3(1, y, z))
  for (const x of corners) for (const z of corners) add(new THREE.Vector3(x, -1, z), new THREE.Vector3(x, 1, z))
  for (const x of corners) for (const y of corners) add(new THREE.Vector3(x, y, -1), new THREE.Vector3(x, y, 1))
  return g
}

function restyle(): void {
  surfaceMat.map?.dispose()
  surfaceMat.map = ramp()
  surfaceMat.roughness = state.finish.roughness
  surfaceMat.clearcoat = state.finish.clearcoat
  surfaceMat.transmission = state.finish.glass
  surfaceMat.ior = 1.5
  surfaceMat.needsUpdate = true
  frameMat.color.set(oklchHex(state.frameColor))
  frameMat.needsUpdate = true
  page.changed()
}

// ── controls ────────────────────────────────────────────────────────────────
let timer: number | undefined
const later = (fn: () => void, ms = 150) => () => {
  if (page.busy()) return
  clearTimeout(timer)
  timer = window.setTimeout(fn, ms)
}
const remeshLater = later(remesh, 200)
const relayout = later(layout)
const relook = later(restyle)

const t = page.panel.tab('Linkage')
t.section('Linkage')
const shape = t.label('', '')
const describe = () =>
  shape.set(state.L < 2 ? 'genus 4' : state.L === 2 ? 'pinched (L = 2)' : state.L < 4 ? 'a sphere' : state.L === 4 ? 'a single point' : 'empty')
t.slider('Distance between the pins (L)', { min: 1.2, max: 4.2, step: 0.005, value: state.L }, (v) => ((state.L = v), describe(), remeshLater()))
t.section('Space')
t.slider('Copies of the cube per side', { min: 1, max: 3, step: 1, value: state.copies }, (v) => ((state.copies = v), relayout()))
t.toggle('Cube frame', state.frame, (v) => ((state.frame = v), relayout()))
t.slider('Frame thickness', { min: 0.002, max: 0.05, step: 0.001, value: state.frameWidth }, (v) => ((state.frameWidth = v), relayout()))
t.section('More')
t.slider('Mesh resolution', { min: 32, max: 320, step: 8, value: state.n }, (v) => ((state.n = v), remeshLater()))
foldLast(t)
describe()

const look = page.panel.tab('Look')
look.section('Surface')
look.slider('Roughness', { min: 0, max: 1, step: 0.01, value: state.finish.roughness }, (v) => ((state.finish.roughness = v), relook()))
look.slider('Clearcoat', { min: 0, max: 1, step: 0.01, value: state.finish.clearcoat }, (v) => ((state.finish.clearcoat = v), relook()))
look.slider('Glass', { min: 0, max: 1, step: 0.01, value: state.finish.glass }, (v) => ((state.finish.glass = v), relook()))
colorControls(look, 'Middle hinge above the base', state.above, relook)
colorControls(look, 'Middle hinge below the base', state.below, relook)
colorControls(look, 'Middle hinge on the base line', state.line, relook)
colorControls(look, 'Frame colour', state.frameColor, relook)

page.onQuality(() => remesh())
remesh()
restyle()
page.finish()

export {}
