/**
 * art-linkage-pair — a four-bar closed chain and its configuration surface, side by side.
 *
 * The surface (as in demos/art-linkages): poses of four unit rods pinned L apart are the
 * directions θ₁, θ₂, θ₃ of the first three rods with |L − e^{iθ₁} − e^{iθ₂} − e^{iθ₃}| = 1,
 * a surface in the cube [−π, π]³ (drawn as [−1, 1]³), here inside a thin glass box. Beside it
 * the linkage itself, mounted on a wall: two pins, four rods, hinges. A light from the front
 * throws both shadows on the wall.
 *
 * The marker on the surface IS the pose: drag it over the surface (or click the surface to
 * jump) and the linkage follows exactly (the fourth rod is fixed by the other three).
 * Changing L reshapes the surface and moves the pins together.
 *
 * Joint work with Edmund Harriss, Aaron Abrams and Dave Bachmann (the linkage project).
 * Page shell from the math-art kit.
 */
import * as THREE from 'three'
import { PhysicalSpotLight } from 'three-gpu-pathtracer'

import { createArtPage } from 'math-art-kit/art3d'
import { type LCH, colorControls, gradientTexture, oklchHex } from 'math-art-kit/color'
import { implicitMesh, twoSided } from 'math-art-kit/implicit'
import { chips, foldLast } from 'math-art-kit/render-panel'
import { type StudioSpec, bright, dark, paperWhite } from 'math-art-kit/studio'

/**
 * A wall studio: one fairly small key light, front left and a little high, so the surface and
 * the linkage each throw a clear shadow on the wall; a dimmer world so the shadows read.
 */
const wallStudio: StudioSpec = {
  ...paperWhite,
  name: 'wall',
  environment: { kind: 'gradient', top: 0xffffff, bottom: 0xe6e9ef, exponent: 2, intensity: 0.4, background: 'same' },
  lights: [
    { kind: 'spot', role: 'key', color: 0xfff0dc, intensity: 9, position: [-1.1, 0.8, 1.7], radius: 0.07 },
    { kind: 'area', role: 'fill', color: 0xdfe8ff, intensity: 0.6, position: [1.8, 0.6, 1.4], width: 1.4, height: 1.4 },
    { kind: 'directional', role: 'preview key', intensity: 1.2, position: [-1.1, 0.8, 1.7], previewOnly: true },
    { kind: 'ambient', role: 'preview ambient', intensity: 0.3, previewOnly: true },
  ],
}

const state = {
  L: 1.7,
  n: 128,
  /** The pose: rod directions θ₁, θ₂, θ₃ as fractions of π (a point of the cube [−1, 1]³). */
  pose: new THREE.Vector3(0.35, -0.15, 0.6),
  box: true,
  /** A small lamp in front of the cube, aimed down the opening on the front face. */
  lamp: true,
  lampPower: 4,
  lampColor: 0xffd9a8,
  wall: true,
  /** Space between the cube and the linkage. */
  gap: 0.6,
  /** Length of one rod, in units of the cube's half-width. */
  rod: 1,
  /**
   * 'behind': the object and its diagram — the cube in front, the linkage larger on the wall
   * behind and above it, seen straight on. 'side': the linkage on the wall beside the cube.
   */
  arrange: 'behind' as 'behind' | 'side',
  /** Behind: height of the pin line above the cube's top, in rods. */
  lift: 0.9,
  rodWidth: 0.035,
  markerSize: 0.055,
  /** The wall: how far behind the cube's back face. */
  wallGap: 0.5,
  /** What the surface's colour shows: the signed area the chain encloses, or the middle hinge's height. */
  colorBy: 'height' as 'area' | 'height',
  /** Signed area: counter-clockwise, clockwise, and the line where it is zero (folded flat or crossed). */
  ccw: [0.62, 0.19, 32] as LCH,
  cw: [0.52, 0.16, 252] as LCH,
  zero: [0.24, 0.03, 260] as LCH,
  /** Width of the zero line, as a fraction of the colour scale. */
  zeroWidth: 0.012,
  /** Height colouring: a smooth three-colour blend, or a thin painted band on the zero line (plaster). */
  band: false,
  bandColor: [0.42, 0.12, 28] as LCH,
  rodMetal: 0.6,
  rodRough: 0.3,
  /** The ball and the rods take the colour of the current pose. */
  matchLinkage: false,
  above: [0.6, 0.16, 355] as LCH,
  below: [0.6, 0.13, 205] as LCH,
  line: [0.92, 0.04, 80] as LCH,
  finish: { roughness: 0.35, clearcoat: 0.4, glass: 0 },
  rods: [0.32, 0.02, 260] as LCH,
  hinges: [0.8, 0.11, 80] as LCH,
  marker: [0.8, 0.11, 80] as LCH,
  wallColor: [0.96, 0.008, 85] as LCH,
}

/** Looks: every colour and finish at once. Each sets state; the Look tab's controls then fine-tune it. */
type Theme = 'pastel' | 'museum' | 'plaster'
const THEMES: Record<Theme, { label: string; apply: () => void }> = {
  pastel: {
    label: 'Pastel',
    apply: () => Object.assign(state, {
      band: false, above: [0.6, 0.16, 355], below: [0.6, 0.13, 205], line: [0.92, 0.04, 80],
      finish: { roughness: 0.35, clearcoat: 0.4, glass: 0 },
      rods: [0.32, 0.02, 260], rodMetal: 0.6, rodRough: 0.3, hinges: [0.8, 0.11, 80], marker: [0.8, 0.11, 80], wallColor: [0.96, 0.008, 85],
    }),
  },
  // a 19th-century teaching model under one lamp: oxblood → copper → ochre gold, blued steel and brass, plaster wall
  museum: {
    label: 'Museum',
    apply: () => Object.assign(state, {
      band: false, above: [0.7, 0.14, 76], below: [0.38, 0.13, 22], line: [0.54, 0.13, 46], // through copper, not white
      finish: { roughness: 0.45, clearcoat: 0.5, glass: 0 },
      rods: [0.34, 0.05, 255], rodMetal: 0.85, rodRough: 0.28, hinges: [0.78, 0.11, 84], marker: [0.78, 0.11, 84], wallColor: [0.9, 0.022, 78],
    }),
  },
  // a plaster model: ivory with the faintest tint either side and a painted band where the middle hinge crosses the line
  plaster: {
    label: 'Plaster',
    apply: () => Object.assign(state, {
      band: true, zeroWidth: 0.008, above: [0.93, 0.035, 70], below: [0.9, 0.03, 235], line: [0.95, 0.014, 90], bandColor: [0.42, 0.12, 28],
      finish: { roughness: 0.85, clearcoat: 0, glass: 0 },
      rods: [0.74, 0.11, 82], rodMetal: 1, rodRough: 0.3, hinges: [0.66, 0.1, 78], marker: [0.42, 0.12, 28], wallColor: [0.88, 0.012, 90],
    }),
  },
}
let theme: Theme = 'pastel'

const page = createArtPage({
  title: 'A linkage and its surface',
  fileName: () => `linkage-pair-L${state.L.toFixed(2).replace('.', '_')}`,
  studio: wallStudio,
  studios: [wallStudio, paperWhite, bright, dark],
})
const content = new THREE.Group()
page.stage.add(content)
const final = () => page.quality() === 'final'

// ── the surface ───────────────────────────────────────────────────────────────

const field = (x: number, y: number, z: number) => {
  const a = Math.PI * x, b = Math.PI * y, c = Math.PI * z
  const re = state.L - Math.cos(a) - Math.cos(b) - Math.cos(c)
  const im = -Math.sin(a) - Math.sin(b) - Math.sin(c)
  return re * re + im * im - 1
}
/**
 * Signed area enclosed by the closed chain 0 → p₁ → p₂ → p₃ → L → 0 (shoelace), for the pose
 * (x, y, z) = (θ₁, θ₂, θ₃)/π: positive counter-clockwise, zero where it folds flat or crosses.
 */
function areaOf(x: number, y: number, z: number): number {
  let px = 0, py = 0, A = 0
  for (const t of [x, y, z]) {
    const qx = px + Math.cos(Math.PI * t), qy = py + Math.sin(Math.PI * t)
    A += px * qy - qx * py
    px = qx; py = qy
  }
  A += px * 0 - state.L * py // p₃ → (L, 0); (L, 0) → 0 adds nothing
  return A / 2
}
const heightOf = (x: number, y: number) => Math.sin(Math.PI * x) + Math.sin(Math.PI * y)
/** Largest |area| over the current surface (set when it is meshed): the colour scale. */
let areaScale = 1
/** Colour coordinate in [0, 1] for a pose: 0.5 is the zero line. */
function colourCoord(x: number, y: number, z: number): number {
  if (state.colorBy === 'height') return (heightOf(x, y) + 2) / 4
  return Math.max(0, Math.min(1, 0.5 + areaOf(x, y, z) / (2 * areaScale)))
}
const colourUV = (x: number, y: number, z: number): [number, number] => [colourCoord(x, y, z), 0.5]

function stops(): [number, LCH][] {
  const out: [number, LCH][] = []
  if (state.colorBy === 'height' && state.band) {
    const w = state.zeroWidth
    out.push([0, state.below], [0.5 - w * 1.8, state.line], [0.5 - w, state.bandColor], [0.5 + w, state.bandColor], [0.5 + w * 1.8, state.line], [1, state.above])
    return out
  }
  if (state.colorBy === 'height') {
    for (let k = 0; k <= 16; k++) {
      const u = k / 16
      const t = Math.max(-1, Math.min(1, (4 * u - 2) / 1.1))
      const w = Math.abs(t) ** 0.8
      const end = t >= 0 ? state.above : state.below
      out.push([u, [state.line[0] + w * (end[0] - state.line[0]), state.line[1] + w * (end[1] - state.line[1]), end[2]]])
    }
    return out
  }
  // two saturated colours, a little lighter near zero, split by a thin dark line
  const w = state.zeroWidth
  const lift = (c: LCH, by: number): LCH => [Math.min(0.95, c[0] + by), c[1], c[2]]
  out.push([0, state.cw], [0.5 - w * 1.6, lift(state.cw, 0.1)], [0.5 - w, state.zero], [0.5 + w, state.zero], [0.5 + w * 1.6, lift(state.ccw, 0.1)], [1, state.ccw])
  return out
}
const ramp = () => gradientTexture(stops())
/** The ramp's colour at u (to paint the ball and rods like the surface under the ball). */
function colourAt(u: number): LCH {
  const st = stops()
  for (let k = 1; k < st.length; k++) {
    const [u0, c0] = st[k - 1]!, [u1, c1] = st[k]!
    if (u <= u1 || k === st.length - 1) {
      const t = u1 > u0 ? Math.max(0, Math.min(1, (u - u0) / (u1 - u0))) : 0
      return [c0[0] + t * (c1[0] - c0[0]), c0[1] + t * (c1[1] - c0[1]), c0[2] + t * (c1[2] - c0[2])]
    }
  }
  return st[0]![1]
}

const wrap = (t: number) => ((((t + 1) % 2) + 2) % 2) - 1

/** Newton onto the surface along the gradient; keeps the point on the closing chain exactly. */
function project(p: THREE.Vector3): boolean {
  const h = 1e-5
  for (let k = 0; k < 30; k++) {
    const f = field(p.x, p.y, p.z)
    if (Math.abs(f) < 1e-12) break
    const g = new THREE.Vector3(
      (field(p.x + h, p.y, p.z) - field(p.x - h, p.y, p.z)) / (2 * h),
      (field(p.x, p.y + h, p.z) - field(p.x, p.y - h, p.z)) / (2 * h),
      (field(p.x, p.y, p.z + h) - field(p.x, p.y, p.z - h)) / (2 * h),
    )
    const g2 = g.lengthSq()
    if (g2 < 1e-14) return false
    p.addScaledVector(g, -Math.max(-0.2, Math.min(0.2, f / g2)) * 1)
  }
  p.set(wrap(p.x), wrap(p.y), wrap(p.z))
  return Math.abs(field(p.x, p.y, p.z)) < 1e-8
}

/** Keep θ₁, θ₂ and close the chain with the θ₃ nearest the old one (else anything nearby). */
function settle(): void {
  const p = state.pose.clone()
  if (project(p)) return void state.pose.copy(p)
  // the old pose fell off the surface (L changed a lot): look around for the nearest closing pose
  let best: THREE.Vector3 | null = null
  for (let k = 0; k < 400; k++) {
    const q = state.pose.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.2 + k / 100))
    if (project(q) && (!best || q.distanceTo(state.pose) < best.distanceTo(state.pose))) best = q
    if (best && k > 60) break
  }
  if (best) state.pose.copy(best)
}

// ── scene ───────────────────────────────────────────────────────────────────

const surfaceMat = new THREE.MeshPhysicalMaterial() // two real sheets (twoSided): no back faces for the tracer
const boxMat = new THREE.MeshPhysicalMaterial({ transmission: 1, roughness: 0.03, ior: 1.5, thickness: 0, color: 0xf4f8ff, side: THREE.DoubleSide })
const rodMat = new THREE.MeshPhysicalMaterial({ metalness: 0.6, roughness: 0.3 })
const hingeMat = new THREE.MeshPhysicalMaterial({ metalness: 1, roughness: 0.25 })
const markerMat = new THREE.MeshPhysicalMaterial({ metalness: 1, roughness: 0.2 })
const wallMat = new THREE.MeshPhysicalMaterial({ roughness: 0.9 })

/** How far the linkage stands off the wall. */
const STANDOFF = 0.15

const cubeGroup = new THREE.Group() // the surface, its box and the marker: [−1, 1]³ at the origin
const linkGroup = new THREE.Group() // the linkage, in its own plane, parallel to the wall
content.add(cubeGroup, linkGroup)
let surfaceMesh: THREE.Mesh | null = null
const marker = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), markerMat)
marker.castShadow = true
let wall: THREE.Mesh | null = null

function remesh(): void {
  if (surfaceMesh) { surfaceMesh.geometry.dispose(); cubeGroup.remove(surfaceMesh) }
  // the colour scale: the largest |area| over the surface (sampled on a coarse mesh)
  const probe = implicitMesh(field, { min: [-1, -1, -1], max: [1, 1, 1], n: 40 })
  const pa = probe.getAttribute('position')
  areaScale = 1e-6
  for (let i = 0; i < pa.count; i++) areaScale = Math.max(areaScale, Math.abs(areaOf(pa.getX(i), pa.getY(i), pa.getZ(i))))
  probe.dispose()
  const one = implicitMesh(field, { min: [-1, -1, -1], max: [1, 1, 1], n: final() ? state.n : Math.min(state.n, 64), uv: colourUV })
  const geo = twoSided(one, 0.004)
  one.dispose()
  surfaceMesh = new THREE.Mesh(geo, surfaceMat)
  surfaceMesh.castShadow = surfaceMesh.receiveShadow = true
  cubeGroup.add(surfaceMesh)
  settle()
  layout()
}

function layout(): void {
  // the box
  for (const o of [...cubeGroup.children]) if (o !== surfaceMesh) { (o as THREE.Mesh).geometry?.dispose(); cubeGroup.remove(o) }
  if (state.box) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.02, 2.02, 2.02), boxMat)
    b.castShadow = true
    cubeGroup.add(b)
  }
  cubeGroup.add(marker)
  if (state.lamp) aimLamp()
  pose()
}

/**
 * The little lamp: a narrow, soft spot a short way in front of the cube, aimed into the
 * opening where the surface meets the front face (the centre of its vertices there), so the
 * inside of that tube catches some light instead of reading as a black hole.
 */
const lamp = new PhysicalSpotLight(0xffffff)
lamp.angle = 0.35
lamp.penumbra = 0.9
lamp.radius = 0.04
lamp.decay = 0
lamp.castShadow = true
function aimLamp(): void {
  if (!surfaceMesh) return
  const pa = surfaceMesh.geometry.getAttribute('position')
  const c = new THREE.Vector3()
  let n = 0
  for (let i = 0; i < pa.count; i++) if (pa.getZ(i) > 0.985) { c.x += pa.getX(i); c.y += pa.getY(i); n++ }
  if (!n) return
  c.set(c.x / n, c.y / n, 1)
  lamp.color.set(state.lampColor)
  lamp.intensity = state.lampPower
  lamp.position.set(c.x + 0.15, c.y + 0.35, 2.3) // in front, a little up and right: light rakes into the tube
  lamp.target.position.set(c.x, c.y, 0.2)
  cubeGroup.add(lamp, lamp.target)
}

/** Hinge positions of the chain for the current pose, in rod units: p₀ = 0 … p₄ = L. */
function hinges(): THREE.Vector2[] {
  const t = state.pose.clone().multiplyScalar(Math.PI)
  const p: THREE.Vector2[] = [new THREE.Vector2(0, 0)]
  for (const a of [t.x, t.y, t.z]) p.push(p[p.length - 1]!.clone().add(new THREE.Vector2(Math.cos(a), Math.sin(a))))
  p.push(new THREE.Vector2(state.L, 0))
  return p
}

/** Rebuild the linkage and the marker for the current pose (cheap: done while dragging). */
function pose(): void {
  if (state.matchLinkage) {
    const c = oklchHex(colourAt(colourCoord(state.pose.x, state.pose.y, state.pose.z)))
    rodMat.color.set(c)
    markerMat.color.set(c)
  }
  marker.position.copy(state.pose)
  marker.scale.setScalar(state.markerSize)
  linkGroup.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
  linkGroup.clear()
  const s = state.rod, r = state.rodWidth
  const p = hinges()
  const at = (v: THREE.Vector2, layer: number) => new THREE.Vector3(s * v.x, s * v.y, layer * 2.6 * r)
  const radial = final() ? 32 : 12
  // rods, each in its own layer so they pass over one another
  for (let i = 0; i < 4; i++) {
    const a = at(p[i]!, i + 1), b = at(p[i + 1]!, i + 1)
    const len = a.distanceTo(b)
    const rod = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(1e-4, len), 8, radial), rodMat)
    rod.position.copy(a).add(b).multiplyScalar(0.5)
    rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    rod.castShadow = rod.receiveShadow = true
    linkGroup.add(rod)
  }
  // hinge pins through the layers that meet there; the two fixed pins run back to the wall
  for (let i = 0; i <= 4; i++) {
    const fixed = i === 0 || i === 4
    const z0 = fixed ? -STANDOFF : i * 2.6 * r - 1.6 * r // the fixed pins run back to the wall
    const z1 = (fixed ? (i === 0 ? 1 : 4) : i + 1) * 2.6 * r + 1.4 * r
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.55 * r, 0.55 * r, z1 - z0, radial), hingeMat)
    pin.rotation.x = Math.PI / 2
    pin.position.set(s * p[i]!.x, s * p[i]!.y, (z0 + z1) / 2)
    pin.castShadow = pin.receiveShadow = true
    linkGroup.add(pin)
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.8 * r, radial, radial / 2), hingeMat)
    cap.position.set(s * p[i]!.x, s * p[i]!.y, z1)
    cap.castShadow = true
    linkGroup.add(cap)
  }
  place()
}

/** Cube on the left, linkage on the right (its pin line at the cube's centre height), wall behind. */
function place(): void {
  // first pin a rod's length in from the gap (the chain can swing that far left of it)
  const wz = -1 - state.wallGap // the wall, wallGap behind the cube's back face
  if (state.arrange === 'behind') {
    // centred over the cube: the pins at ±L/2, the pin line above the cube's top
    linkGroup.position.set((-state.L * state.rod) / 2, 1 + state.lift * state.rod, wz + STANDOFF)
  } else linkGroup.position.set(1 + state.gap + state.rod, 0, wz + STANDOFF)
  if (wall) { wall.geometry.dispose(); page.app.scene.remove(wall) }
  if (state.wall) {
    const floorY = page.studio().floor?.position.y ?? -1.05
    const H = 12, W = 30
    wall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wallMat)
    wall.position.set(0.5, floorY + H / 2, wz)
    wall.receiveShadow = true
    page.app.scene.add(wall) // outside the stage: framing ignores it
  } else wall = null
  page.changed()
}

function restyle(): void {
  surfaceMat.map?.dispose()
  surfaceMat.map = ramp()
  surfaceMat.roughness = state.finish.roughness
  surfaceMat.clearcoat = state.finish.clearcoat
  surfaceMat.transmission = state.finish.glass
  surfaceMat.ior = 1.5
  hingeMat.color.set(oklchHex(state.hinges))
  rodMat.metalness = state.rodMetal
  rodMat.roughness = state.rodRough
  if (!state.matchLinkage) {
    rodMat.color.set(oklchHex(state.rods))
    markerMat.color.set(oklchHex(state.marker))
  } else pose()
  wallMat.color.set(oklchHex(state.wallColor))
  for (const m of [surfaceMat, rodMat, hingeMat, markerMat, wallMat]) m.needsUpdate = true
  page.changed()
}

// ── dragging the pose ───────────────────────────────────────────────────────

const ray = new THREE.Raycaster()
const ndc = new THREE.Vector2()
function hitSurface(e: PointerEvent): THREE.Vector3 | null {
  if (!surfaceMesh) return null
  const r = page.app.renderer.domElement.getBoundingClientRect()
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  ray.setFromCamera(ndc, page.app.camera)
  const hit = ray.intersectObject(surfaceMesh, false)[0]
  return hit ? cubeGroup.worldToLocal(hit.point.clone()) : null
}
function hitMarker(e: PointerEvent): boolean {
  const r = page.app.renderer.domElement.getBoundingClientRect()
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  ray.setFromCamera(ndc, page.app.camera)
  const big = new THREE.Sphere(marker.getWorldPosition(new THREE.Vector3()), 2.2 * state.markerSize)
  return ray.ray.intersectsSphere(big)
}
function moveTo(p: THREE.Vector3): void {
  if (!project(p)) return
  state.pose.copy(p)
  pose()
}
let dragging = false
let downAt: { x: number; y: number } | null = null
const canvas = page.app.renderer.domElement
canvas.addEventListener(
  'pointerdown',
  (e) => {
    if (page.busy() || e.button !== 0) return
    downAt = { x: e.clientX, y: e.clientY }
    if (!hitMarker(e)) return
    dragging = true
    page.app.controls.enabled = false
    canvas.setPointerCapture(e.pointerId)
    e.stopImmediatePropagation()
  },
  { capture: true },
)
canvas.addEventListener('pointermove', (e) => {
  canvas.style.cursor = dragging ? 'grabbing' : hitMarker(e) ? 'grab' : ''
  if (!dragging) return
  const p = hitSurface(e)
  if (p) moveTo(p)
})
canvas.addEventListener('pointerup', (e) => {
  if (dragging) {
    dragging = false
    page.app.controls.enabled = true
    return
  }
  // a click (no drag) on the surface: jump there
  if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 4) {
    const p = hitSurface(e)
    if (p) moveTo(p)
  }
  downAt = null
})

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
t.label('', 'Drag the ball on the surface to move the linkage, or click the surface to jump there.')
const shape = t.label('', '')
const describe = () => shape.set(state.L < 2 ? 'The surface has genus 4.' : state.L === 2 ? 'The surface is pinched (L = 2).' : 'The surface is a sphere.')
t.slider('Distance between the pins (L)', { min: 1.2, max: 3.9, step: 0.005, value: state.L }, (v) => ((state.L = v), describe(), remeshLater()))
t.section('Arrangement')
chips(t, '', [{ label: 'Linkage behind, like a diagram', value: 'behind' as const }, { label: 'Linkage beside', value: 'side' as const }], state.arrange, (v) => {
  state.arrange = v
  relayout()
  setTimeout(() => page.camera().view(v === 'behind' ? 0 : 0.22, v === 'behind' ? 0.06 : 0.12), 300)
})
t.slider('Linkage height above the cube (behind)', { min: -1, max: 3, step: 0.01, value: state.lift }, (v) => ((state.lift = v), relayout()))
t.toggle('Glass box around the surface', state.box, (v) => ((state.box = v), relayout()))
t.toggle('Little lamp into the front opening', state.lamp, (v) => ((state.lamp = v), relayout()))
t.slider('Lamp brightness', { min: 0, max: 20, step: 0.1, value: state.lampPower }, (v) => ((state.lampPower = v), relayout()))
t.toggle('Wall behind', state.wall, (v) => ((state.wall = v), relayout()))
t.slider('Space between them', { min: 0, max: 3, step: 0.01, value: state.gap }, (v) => ((state.gap = v), relayout()))
t.slider('Wall distance', { min: 0.1, max: 3, step: 0.01, value: state.wallGap }, (v) => ((state.wallGap = v), relayout()))
t.slider('Linkage size (one rod)', { min: 0.2, max: 1.2, step: 0.01, value: state.rod }, (v) => ((state.rod = v), relayout()))
t.slider('Rod thickness', { min: 0.01, max: 0.1, step: 0.001, value: state.rodWidth }, (v) => ((state.rodWidth = v), relayout()))
t.slider('Ball size', { min: 0.02, max: 0.15, step: 0.001, value: state.markerSize }, (v) => ((state.markerSize = v), relayout()))
t.section('More')
t.slider('Mesh resolution', { min: 32, max: 320, step: 8, value: state.n }, (v) => ((state.n = v), remeshLater()))
foldLast(t)
describe()

const look = page.panel.tab('Look')
function buildLook(): void {
  look.page.replaceChildren()
  look.section('Theme')
  chips(look, '', (Object.keys(THEMES) as Theme[]).map((k) => ({ label: THEMES[k].label, value: k })), theme, (k) => {
    theme = k
    THEMES[k].apply()
    restyle()
    buildLook() // show the theme's values in the controls below
  })
  look.section('Surface')
  look.slider('Roughness', { min: 0, max: 1, step: 0.01, value: state.finish.roughness }, (v) => ((state.finish.roughness = v), relook()))
  look.slider('Clearcoat', { min: 0, max: 1, step: 0.01, value: state.finish.clearcoat }, (v) => ((state.finish.clearcoat = v), relook()))
  look.slider('Glass', { min: 0, max: 1, step: 0.01, value: state.finish.glass }, (v) => ((state.finish.glass = v), relook()))
  look.section('Colour shows')
  chips(look, '', [{ label: 'Area the chain encloses', value: 'area' as const }, { label: 'Height of the middle hinge', value: 'height' as const }], state.colorBy, (v) => {
    state.colorBy = v
    remeshLater()
    relook()
  })
  look.slider('Width of the zero line', { min: 0, max: 0.05, step: 0.001, value: state.zeroWidth }, (v) => ((state.zeroWidth = v), relook()))
  colorControls(look, 'Counter-clockwise', state.ccw, relook)
  colorControls(look, 'Clockwise', state.cw, relook)
  colorControls(look, 'Zero line (folded flat or crossed)', state.zero, relook)
  colorControls(look, 'Middle hinge above the base', state.above, relook)
  colorControls(look, 'Middle hinge below the base', state.below, relook)
  colorControls(look, 'Middle hinge on the base line', state.line, relook)
  look.toggle('Height colours as a painted band on the line', state.band, (v) => ((state.band = v), relook()))
  colorControls(look, 'Painted band', state.bandColor, relook)
  look.section('Linkage')
  look.toggle('Ball and rods take the colour of the pose', state.matchLinkage, (v) => ((state.matchLinkage = v), relook()))
  colorControls(look, 'Rods', state.rods, relook)
  look.slider('Rod metal', { min: 0, max: 1, step: 0.01, value: state.rodMetal }, (v) => ((state.rodMetal = v), relook()))
  colorControls(look, 'Hinges and pins', state.hinges, relook)
  colorControls(look, 'Ball on the surface', state.marker, relook)
  look.section('Wall')
  colorControls(look, 'Wall colour', state.wallColor, relook)
}
buildLook()

page.onQuality(() => remesh())
remesh()
restyle()
page.finish()
page.groundToFloor()
place()
page.camera().view(state.arrange === 'behind' ? 0 : 0.22, state.arrange === 'behind' ? 0.06 : 0.12) // straight at the wall: the shadows read as drawings

export {}
