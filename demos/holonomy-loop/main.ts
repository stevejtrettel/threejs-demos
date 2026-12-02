/**
 * holonomy-loop — parallel transport around a loop, and the curvature inside.
 *
 * Gallery rebuild of graph-holonomy and sphere-holonomy.
 *
 * A tangent vector is carried around a closed loop by Levi-Civita transport
 * (discretely: step along the loop, project onto the next tangent plane,
 * renormalise). Its angle is measured against the chart frame e₁ = ∂ₐ/|∂ₐ|,
 * which is defined on the whole disk the loop bounds, and unwrapped as it goes,
 * so the total turn is a real number rather than an angle mod 2π. Gauss–Bonnet
 * for a disk says that total equals ∫K dA over the enclosed region (the
 * frame's own turning is accounted for by the connection form, whose
 * exterior derivative is K dA). The readout shows both numbers, computed
 * independently: the transported angle and a quadrature of K √g.
 *
 *   Graph:  z = A sin(kx) sin(ky), a checkerboard of hills (K > 0) and saddles (K < 0).
 *   Sphere: a latitude circle at polar angle θ; the holonomy is 2π(1 − cos θ).
 *
 * Colour is K: rose for positive, steel blue for negative, paper at K = 0;
 * full strength inside the loop, faded outside.
 */
import * as THREE from 'three'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import {
  Stage, addBar, addChips, addRange, addSep, installHouseStyle, isNarrow, lookFromUrl, oklchColor, palette,
} from '../_gallery/house'

const LOOK = lookFromUrl()
const P = palette(LOOK)
installHouseStyle(LOOK)

// ── surfaces in a chart (a, b) ──────────────────────────────────────────────
interface Surf {
  pos(a: number, b: number, out: THREE.Vector3): THREE.Vector3
  da(a: number, b: number, out: THREE.Vector3): THREE.Vector3
  db(a: number, b: number, out: THREE.Vector3): THREE.Vector3
  K(a: number, b: number): number
}

const A = 0.62, k = 1.35, L = 3.4
const graph: Surf = {
  pos: (a, b, o) => o.set(a, A * Math.sin(k * a) * Math.sin(k * b), b),
  da: (a, b, o) => o.set(1, A * k * Math.cos(k * a) * Math.sin(k * b), 0),
  db: (a, b, o) => o.set(0, A * k * Math.sin(k * a) * Math.cos(k * b), 1),
  K: (a, b) => {
    const fx = A * k * Math.cos(k * a) * Math.sin(k * b), fz = A * k * Math.sin(k * a) * Math.cos(k * b)
    const fxx = -A * k * k * Math.sin(k * a) * Math.sin(k * b), fxz = A * k * k * Math.cos(k * a) * Math.cos(k * b)
    const w = 1 + fx * fx + fz * fz
    return (fxx * fxx - fxz * fxz) / (w * w) // f_zz = f_xx here
  },
}

// Sphere of radius R, north pole at +y, chart = stereographic projection from the south pole.
const R = 1.7
const sphere: Surf = {
  pos: (a, b, o) => { const q = 1 + a * a + b * b; return o.set((R * 2 * a) / q, (R * (2 - q)) / q, (R * 2 * b) / q) },
  da: (a, b, o) => {
    const q = 1 + a * a + b * b
    return o.set((2 * R * (q - 2 * a * a)) / (q * q), (-4 * R * a) / (q * q), (-4 * R * a * b) / (q * q))
  },
  db: (a, b, o) => {
    const q = 1 + a * a + b * b
    return o.set((-4 * R * a * b) / (q * q), (-4 * R * b) / (q * q), (2 * R * (q - 2 * b * b)) / (q * q))
  },
  K: () => 1 / (R * R),
}

// ── transport ───────────────────────────────────────────────────────────────
const STEPS = 1600
/** Where on the loop the arrow starts: the side facing the opening camera. */
const START = -Math.PI / 2 + 0.35
interface Transport {
  pts: THREE.Vector3[]
  normals: THREE.Vector3[]
  vecs: THREE.Vector3[]
  e1: THREE.Vector3[]
  angle: number // unwrapped total turn of the vector against the chart frame
  integral: number // ∫K dA by quadrature
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3()
function frameAt(s: Surf, a: number, b: number) {
  s.da(a, b, _a); s.db(a, b, _b)
  // ∂a × ∂b points down on these charts (x, z) → orient the normal "up/out".
  const n = new THREE.Vector3().crossVectors(_b, _a).normalize()
  const e1 = _a.clone().normalize()
  const e2 = new THREE.Vector3().crossVectors(n, e1)
  return { n, e1, e2, sqrtg: new THREE.Vector3().crossVectors(_a, _b).length() }
}

function transport(s: Surf, ca: number, cb: number, r: number): Transport {
  const pts: THREE.Vector3[] = [], normals: THREE.Vector3[] = [], vecs: THREE.Vector3[] = [], e1s: THREE.Vector3[] = []
  let V = new THREE.Vector3()
  let theta = 0, prev = 0, theta0 = 0
  for (let i = 0; i <= STEPS; i++) {
    const t = START + (2 * Math.PI * i) / STEPS
    // counterclockwise seen from the normal side
    const a = ca + r * Math.cos(t), b = cb - r * Math.sin(t)
    const p = s.pos(a, b, new THREE.Vector3())
    const { n, e1, e2 } = frameAt(s, a, b)
    if (i === 0) V = e1.clone()
    else { V.addScaledVector(n, -V.dot(n)).normalize() }
    const ang = Math.atan2(V.dot(e2), V.dot(e1))
    if (i === 0) { theta = ang; theta0 = ang } else {
      let d = ang - prev
      d -= 2 * Math.PI * Math.round(d / (2 * Math.PI))
      theta += d
    }
    prev = ang
    pts.push(p); normals.push(n); vecs.push(V.clone()); e1s.push(e1)
  }
  // ∫K dA over the disk, polar midpoint rule in the chart
  let integral = 0
  const NR = 90, NP = 180
  for (let i = 0; i < NR; i++) {
    const rr = ((i + 0.5) / NR) * r
    for (let j = 0; j < NP; j++) {
      const ph = ((j + 0.5) / NP) * 2 * Math.PI
      const a = ca + rr * Math.cos(ph), b = cb + rr * Math.sin(ph)
      integral += s.K(a, b) * frameAt(s, a, b).sqrtg * rr
    }
  }
  integral *= (r / NR) * ((2 * Math.PI) / NP)
  return { pts, normals, vecs, e1: e1s, angle: theta - theta0, integral }
}

// ── scene ───────────────────────────────────────────────────────────────────
const stage = new Stage(LOOK, { fov: 32, drift: 0.3 })
const { scene, camera, controls, renderer } = stage
renderer.toneMappingExposure = LOOK === "dark" ? 1.1 : 1.0

// K colour ramp: paper at 0 → steel blue (K<0) or rose (K>0)
const paperish = LOOK === 'dark' ? oklchColor(0.5, 0.01, 80) : oklchColor(0.985, 0.006, 85)
const POS = oklchColor(LOOK === 'dark' ? 0.64 : 0.62, 0.2, 20)
const NEG = oklchColor(LOOK === 'dark' ? 0.62 : 0.56, 0.19, 255)
const faded = LOOK === 'dark' ? 0.6 : 0.3
function kColour(Kn: number, inside: number, out: THREE.Color): THREE.Color {
  const t = Math.tanh(2.6 * Math.abs(Kn)) / Math.tanh(2.6)
  out.copy(paperish).lerp(Kn >= 0 ? POS : NEG, t)
  return out.lerp(paperish, (1 - inside) * faded)
}

/** The graph over the disk of radius rMax in the chart, with analytic normals. */
function surfaceMesh(s: Surf, rMax: number, n: number) {
  const g = new THREE.BufferGeometry()
  const pos = new Float32Array((n + 1) * (n + 1) * 3)
  const nor = new Float32Array((n + 1) * (n + 1) * 3)
  const ab = new Float32Array((n + 1) * (n + 1) * 2)
  const v = new THREE.Vector3()
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const rr = (rMax * Math.max(i, 0.02)) / n, ph = (2 * Math.PI * j) / n
    const a = rr * Math.cos(ph), b = rr * Math.sin(ph)
    s.pos(a, b, v)
    const o = i * (n + 1) + j
    const fn = frameAt(s, a, b).n
    pos.set([v.x, v.y, v.z], 3 * o); nor.set([fn.x, fn.y, fn.z], 3 * o); ab.set([a, b], 2 * o)
  }
  const idx: number[] = []
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const o = i * (n + 1) + j
    idx.push(o, o + 1, o + n + 1, o + 1, o + n + 2, o + n + 1) // wound so the front face is the upward normal side
  }
  g.setIndex(idx)
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.length), 3))
  const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.4, side: THREE.DoubleSide })
  const m = new THREE.Mesh(g, mat)
  m.userData.ab = ab
  return m
}

const graphMesh = surfaceMesh(graph, L, 240)
// sphere: chart coordinates are the stereographic image of each vertex
const sphereMesh = (() => {
  const n = 160, g = new THREE.SphereGeometry(R, 2 * n, n)
  const p = g.getAttribute('position') as THREE.BufferAttribute
  const ab = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const d = 1 + y / R // stereographic from the south pole
    ab[2 * i] = d > 1e-6 ? x / R / d : 1e6; ab[2 * i + 1] = d > 1e-6 ? z / R / d : 1e6
  }
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3), 3))
  const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.35 }))
  m.userData.ab = ab
  return m
})()
scene.add(graphMesh, sphereMesh)

// K normalisation for the graph: max |K| on a grid
let KMAX = 0
for (let i = 0; i <= 200; i++) for (let j = 0; j <= 200; j++) KMAX = Math.max(KMAX, Math.abs(graph.K(-L + (2 * L * i) / 200, -L + (2 * L * j) / 200)))

// loop tube
const inkMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(P.ink), roughness: 0.5 })
const loopMesh = new THREE.Mesh(new THREE.BufferGeometry(), inkMat)
scene.add(loopMesh)

// arrows: one instanced mesh, unit arrow along +y
const ARROW_LEN = 0.6
const arrowGeo = (() => {
  const shaft = new THREE.CylinderGeometry(0.032, 0.032, 0.72, 12); shaft.translate(0, 0.36, 0)
  const head = new THREE.ConeGeometry(0.095, 0.28, 20); head.translate(0, 0.86, 0)
  return mergeGeometries([shaft, head])!
})()
const GHOSTS = 30
const arrows = new THREE.InstancedMesh(arrowGeo, new THREE.MeshStandardMaterial({ roughness: 0.45 }), GHOSTS + 3)
arrows.frustumCulled = false
scene.add(arrows)
const C_GHOST = new THREE.Color(P.secondary), C_START = oklchColor(0.72, 0.13, 75)
const C_MOVE = new THREE.Color(P.ink)

// the angle wedge at the base point
const lineMats: LineMaterial[] = []
const wedgeLine = (() => {
  const m = new LineMaterial({ color: C_START.clone(), linewidth: 2.2, worldUnits: false })
  lineMats.push(m)
  return new Line2(new LineGeometry(), m)
})()
const wedgeFill = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: C_START, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }))
scene.add(wedgeLine, wedgeFill)
const syncRes = () => lineMats.forEach((m) => m.resolution.set(window.innerWidth, window.innerHeight))
syncRes(); window.addEventListener('resize', syncRes)

// ── state ───────────────────────────────────────────────────────────────────
let mode: 0 | 1 = 0
let center = [Math.PI / (2 * k), Math.PI / (2 * k) - 0.35] // near a hilltop, reaching toward a saddle
let radius = 1.15
let theta0 = 1.0 // sphere latitude (polar angle)
let tr: Transport

function surf(): Surf { return mode === 0 ? graph : sphere }

function rebuild(): void {
  const s = surf()
  const [ca, cb] = mode === 0 ? center : [0, 0]
  const r = mode === 0 ? radius : Math.tan(theta0 / 2)
  tr = transport(s, ca, cb, r)

  // colour
  const mesh = mode === 0 ? graphMesh : sphereMesh
  const ab = mesh.userData.ab as Float32Array
  const col = mesh.geometry.getAttribute('color') as THREE.BufferAttribute
  const c = new THREE.Color()
  for (let i = 0; i < col.count; i++) {
    const a = ab[2 * i], b = ab[2 * i + 1]
    const d = Math.hypot(a - ca, b - cb)
    const edge = mode === 0 ? 0.035 : 0.02 * (1 + r * r)
    const inside = 1 - THREE.MathUtils.smoothstep(d, r - edge, r + edge)
    const Kn = mode === 0 ? graph.K(a, b) / KMAX : 0.55
    kColour(Kn, inside, c)
    col.setXYZ(i, c.r, c.g, c.b)
  }
  col.needsUpdate = true

  // loop tube, lifted a hair along the normal
  const lifted = tr.pts.map((p, i) => p.clone().addScaledVector(tr.normals[i], 0.012))
  const curve = new THREE.CatmullRomCurve3(lifted.slice(0, -1), true)
  loopMesh.geometry.dispose()
  loopMesh.geometry = new THREE.TubeGeometry(curve, 400, 0.022, 10, true)

  // wedge: from the initial direction, turning by the holonomy angle (a spiral if it wraps)
  const p0 = tr.pts[0], n0 = tr.normals[0], e1 = tr.e1[0], e2 = new THREE.Vector3().crossVectors(n0, e1)
  const steps = 96, rad0 = ARROW_LEN * 0.95
  const linePts: number[] = []
  const fillPos: number[] = []
  const base = p0.clone().addScaledVector(n0, 0.02)
  let prevPt: THREE.Vector3 | null = null
  for (let i = 0; i <= steps; i++) {
    const ph = (tr.angle * i) / steps
    const rr = rad0 * (1 + 0.12 * Math.abs(ph) / (2 * Math.PI))
    const q = base.clone().addScaledVector(e1, rr * Math.cos(ph)).addScaledVector(e2, rr * Math.sin(ph))
    linePts.push(q.x, q.y, q.z)
    if (prevPt) fillPos.push(base.x, base.y, base.z, prevPt.x, prevPt.y, prevPt.z, q.x, q.y, q.z)
    prevPt = q
  }
  const lg = new LineGeometry(); lg.setPositions(linePts)
  wedgeLine.geometry.dispose(); wedgeLine.geometry = lg
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fillPos, 3))
  wedgeFill.geometry.dispose(); wedgeFill.geometry = fg

  updateReadout()
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0)
function setArrow(i: number, idx: number, colour: THREE.Color, scale = 1, dir?: THREE.Vector3): void {
  const p = tr.pts[idx].clone().addScaledVector(tr.normals[idx], 0.03)
  _q.setFromUnitVectors(_up, (dir ?? tr.vecs[idx]).clone().normalize())
  _s.setScalar(ARROW_LEN * scale)
  _m.compose(p, _q, _s)
  arrows.setMatrixAt(i, _m)
  arrows.setColorAt(i, colour)
}
function hideArrow(i: number): void { _m.makeScale(0, 0, 0); arrows.setMatrixAt(i, _m) }

// travel: 0 … 1 around the loop, then a pause
const TRAVEL = 7, HOLD = 2.4
let clock = 0
function drawArrows(): void {
  const cyc = clock % (TRAVEL + HOLD)
  const s = Math.min(1, cyc / TRAVEL)
  const eased = s < 1 ? s * s * (3 - 2 * s) : 1
  const idx = Math.round(eased * STEPS)
  for (let g = 0; g < GHOSTS; g++) {
    const gi = Math.round((g * STEPS) / GHOSTS)
    if (g > 0 && gi <= idx) setArrow(g, gi, C_GHOST, 0.72)
    else hideArrow(g)
  }
  setArrow(GHOSTS, 0, C_START, 1.0, tr.e1[0])
  if (s >= 1) setArrow(GHOSTS + 1, STEPS, C_MOVE, 1.08)
  else setArrow(GHOSTS + 1, idx, C_MOVE, 1.08)
  hideArrow(GHOSTS + 2)
  wedgeLine.visible = wedgeFill.visible = s >= 1
  arrows.instanceMatrix.needsUpdate = true
  if (arrows.instanceColor) arrows.instanceColor.needsUpdate = true
}

// ── UI ──────────────────────────────────────────────────────────────────────
const bar = addBar()
addChips(bar, ['Hills and saddles', 'Sphere'], 0, (i) => setMode(i as 0 | 1))
addSep(bar)
const rLabelHost = addRange(bar, 'loop', 0.3, 2.0, 0.01, radius, (v) => {
  if (mode === 0) radius = v; else theta0 = v
  clampCenter(); rebuild(); clock = 0
})
rLabelHost.style.width = isNarrow() ? '110px' : '140px'
addSep(bar)
const readout = document.createElement('span')
readout.className = 'g-readout'
readout.style.cssText = 'display:inline-grid;grid-template-columns:auto auto;column-gap:10px;row-gap:0;font-size:15px;line-height:1.25'
bar.appendChild(readout)

function fmt(x: number): string { return (x >= 0 ? '' : '−') + Math.abs(x).toFixed(3) }
function updateReadout(): void {
  const deg = (tr.angle * 180) / Math.PI
  const right = mode === 0 ? `∫K dA` : `2π(1 − cos θ)`
  const rv = mode === 0 ? tr.integral : 2 * Math.PI * (1 - Math.cos(theta0))
  readout.innerHTML = `<span>arrow turns</span><span>${fmt(tr.angle)} <span style="color:${P.secondary}">(${deg >= 0 ? '' : '−'}${Math.abs(deg).toFixed(1)}°)</span></span><span>${right}</span><span>${fmt(rv)}</span>`
}

function setMode(m: 0 | 1): void {
  mode = m
  graphMesh.visible = m === 0
  sphereMesh.visible = m === 1
  rLabelHost.min = m === 0 ? '0.3' : '0.15'
  rLabelHost.max = m === 0 ? '2.0' : '2.9'
  rLabelHost.value = String(m === 0 ? radius : theta0)
  controls.maxPolarAngle = m === 0 ? Math.PI * 0.49 : Math.PI
  // frame the new surface: keep the view direction, change the distance
  const off = camera.position.clone().sub(controls.target)
  controls.target.set(0, m === 0 ? -0.2 : 0, 0)
  camera.position.copy(controls.target).addScaledVector(off.normalize(), (m === 0 ? 13.5 : 9) * (isNarrow() ? 2.5 : 1))
  clock = 0
  rebuild()
}

function clampCenter(): void {
  const lim = L - radius - 0.05, d = Math.hypot(center[0], center[1])
  if (d > lim) center = center.map((c) => (c * lim) / d)
}

// ── dragging the loop ───────────────────────────────────────────────────────
const ray = new THREE.Raycaster()
const ndc = new THREE.Vector2()
let dragging = false
const canvas = renderer.domElement
function hit(e: PointerEvent): THREE.Vector3 | null {
  const r = canvas.getBoundingClientRect()
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  ray.setFromCamera(ndc, camera)
  const h = ray.intersectObject(mode === 0 ? graphMesh : sphereMesh, false)
  return h.length ? h[0].point : null
}
function applyHit(p: THREE.Vector3): void {
  if (mode === 0) { center = [p.x, p.z]; clampCenter() } else {
    theta0 = Math.max(0.15, Math.min(2.9, Math.acos(Math.max(-1, Math.min(1, p.y / R)))))
    rLabelHost.value = String(theta0)
  }
  clock = 0
  rebuild()
}
canvas.addEventListener('pointerdown', (e) => {
  const p = hit(e)
  if (!p) return
  dragging = true
  controls.enabled = false
  controls.autoRotate = false
  canvas.setPointerCapture(e.pointerId)
  applyHit(p)
}, { capture: true })
canvas.addEventListener('pointermove', (e) => { if (!dragging) return; const p = hit(e); if (p) applyHit(p) })
const endDrag = () => { if (dragging) { dragging = false; controls.enabled = true } }
canvas.addEventListener('pointerup', endDrag)
canvas.addEventListener('pointercancel', endDrag)

// ── go ──────────────────────────────────────────────────────────────────────
setMode(0)
camera.position.setFromSphericalCoords(isNarrow() ? 30 : 13.5, 0.82, 0.35)
controls.target.set(0, -0.2, 0)
controls.minDistance = 4
controls.maxDistance = 44

stage.onFrame((_t, dt) => {
  clock += dt
  drawArrows()
})
stage.start()

;(window as unknown as Record<string, unknown>).__holo = {
  setMode, get tr() { return tr }, set: (cx: number, cz: number, r: number) => { center = [cx, cz]; radius = r; rLabelHost.value = String(r); clampCenter(); rebuild(); clock = 0 },
  lat: (t: number) => { theta0 = t; rebuild(); clock = 0 }, setClock: (c: number) => { clock = c },
}
