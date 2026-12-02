/**
 * rigid-body-flip — a free rigid body, and its angular momentum on a sphere.
 *
 * Gallery rebuild of demos/dzhanibekov (with the angular-momentum sphere of
 * ~/Writing/odes/figures/testbed/rigid-body).
 *
 * Torque-free motion. State (L, q): L the angular momentum in the body's
 * principal frame, q the unit quaternion taking body to world. With moments
 * I₁ < I₂ < I₃ and ω = I⁻¹L,
 *
 *   dL/dt = L × ω          (Euler's equations)
 *   dq/dt = ½ q ⊗ (0, ω)
 *
 * integrated together by RK4 at 1/600 s. |L| and the energy ½ L·ω are
 * conserved, so L/|L| moves on the unit sphere (the coadjoint orbit) along
 * a level set of the energy: closed loops around ±e₁ and ±e₃, and the two
 * separatrix great circles through ±e₂. World-frame angular momentum qLq⁻¹
 * is constant; it is drawn as the vertical rose line through the body.
 *
 * Each body's moments come from its drawn geometry: the parts are sampled as
 * solids (or as weighted curves, for the racket's frame and strings), the
 * inertia tensor about the centre of mass is diagonalised, and the mesh is
 * placed in that principal frame. Nothing is tuned by hand.
 *
 * The inset shows L/|L| in the body frame with axes arranged so the smallest
 * moment points right, the largest up, the middle into the screen. The map
 * (L₁, L₂, L₃) ↦ (L₁, L₃, −L₂) is a rotation, so the handedness of the flow
 * on the sphere is the true one.
 */
import * as THREE from 'three'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { Stage, addBar, addChips, addPlay, addSep, installHouseStyle, isNarrow, lookFromUrl, oklchColor, oklchCss, palette } from '../_gallery/house'

const LOOK = lookFromUrl()
const P = palette(LOOK)
installHouseStyle(LOOK)

const ROSE = oklchColor(LOOK === 'dark' ? 0.68 : 0.56, 0.19, 18)
const ROSE_CSS = oklchCss(LOOK === 'dark' ? 0.68 : 0.56, 0.19, 18)
const INK = new THREE.Color(P.ink)

// ── mass sampling and principal axes ────────────────────────────────────────
type Pt = [number, number, number, number] // x y z mass

/** Grid-sample a solid given by an inside test over a bounding box. */
function solid(out: Pt[], lo: number[], hi: number[], inside: (x: number, y: number, z: number) => boolean, density = 1, n = 18) {
  const d = [0, 1, 2].map((i) => (hi[i] - lo[i]) / n)
  const dv = d[0] * d[1] * d[2] * density
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
    const x = lo[0] + (i + 0.5) * d[0], y = lo[1] + (j + 0.5) * d[1], z = lo[2] + (k + 0.5) * d[2]
    if (inside(x, y, z)) out.push([x, y, z, dv])
  }
}
const boxS = (out: Pt[], c: number[], h: number[], rho = 1) =>
  solid(out, [c[0] - h[0], c[1] - h[1], c[2] - h[2]], [c[0] + h[0], c[1] + h[1], c[2] + h[2]], () => true, rho)
/** Cylinder along axis a ∈ {0,1,2}. */
function cylS(out: Pt[], c: number[], a: number, half: number, r: number, rho = 1) {
  const h = [r, r, r]; h[a] = half
  solid(out, [c[0] - h[0], c[1] - h[1], c[2] - h[2]], [c[0] + h[0], c[1] + h[1], c[2] + h[2]], (x, y, z) => {
    const p = [x - c[0], y - c[1], z - c[2]]; p[a] = 0
    return p[0] * p[0] + p[1] * p[1] + p[2] * p[2] <= r * r
  }, rho)
}
const sphS = (out: Pt[], c: number[], r: number, rho = 1) =>
  solid(out, [c[0] - r, c[1] - r, c[2] - r], [c[0] + r, c[1] + r, c[2] + r], (x, y, z) => (x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2 <= r * r, rho, 12)
/** A tube of radius r along a polyline, as a line density π r² ρ. */
function curveS(out: Pt[], pts: THREE.Vector3[], r: number, rho = 1) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], ds = a.distanceTo(b)
    out.push([(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, Math.PI * r * r * ds * rho])
  }
}

/** Symmetric 3×3 eigen-decomposition by cyclic Jacobi. Columns of V are eigenvectors. */
function eigSym(A: number[][]): { vals: number[]; V: number[][] } {
  const a = A.map((r) => r.slice())
  const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
  for (let sweep = 0; sweep < 50; sweep++) {
    let off = 0
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) off += a[p][q] ** 2
    if (off < 1e-24) break
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) {
      if (Math.abs(a[p][q]) < 1e-30) continue
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q])
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1))
      const c = 1 / Math.sqrt(t * t + 1), s = t * c
      for (let k = 0; k < 3; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq }
      for (let k = 0; k < 3; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk }
      for (let k = 0; k < 3; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq }
    }
  }
  return { vals: [a[0][0], a[1][1], a[2][2]], V }
}

interface Principal { I: [number, number, number]; com: THREE.Vector3; frame: THREE.Matrix4 /* design → body */ }
function principal(pts: Pt[]): Principal {
  let m = 0
  const c = new THREE.Vector3()
  for (const [x, y, z, w] of pts) { m += w; c.x += w * x; c.y += w * y; c.z += w * z }
  c.divideScalar(m)
  const T = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
  for (const [x0, y0, z0, w] of pts) {
    const r = [x0 - c.x, y0 - c.y, z0 - c.z], r2 = r[0] ** 2 + r[1] ** 2 + r[2] ** 2
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) T[i][j] += w * ((i === j ? r2 : 0) - r[i] * r[j])
  }
  const { vals, V } = eigSym(T)
  const order = [0, 1, 2].sort((i, j) => vals[i] - vals[j])
  const cols = order.map((k) => new THREE.Vector3(V[0][k], V[1][k], V[2][k]))
  if (cols[0].clone().cross(cols[1]).dot(cols[2]) < 0) cols[2].negate()
  // body coords = Qᵀ (p − c); as a Matrix4 acting on design points
  const Q = new THREE.Matrix4().makeBasis(cols[0], cols[1], cols[2])
  const frame = Q.clone().transpose().multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z))
  const s = 1 / m
  return { I: [vals[order[0]] * s, vals[order[1]] * s, vals[order[2]] * s], com: c, frame }
}

// ── materials ───────────────────────────────────────────────────────────────
const anodized = (h: number, L = 0.5) => new THREE.MeshPhysicalMaterial({ color: oklchColor(L, 0.15, h), metalness: 1, roughness: 0.3, clearcoat: 0.4, clearcoatRoughness: 0.2 })
const brass = new THREE.MeshPhysicalMaterial({ color: oklchColor(0.8, 0.11, 85), metalness: 1, roughness: 0.24, clearcoat: 0.2 })

function stripes(vary: 'u' | 'v'): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#f1ead9'
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 256; i += 2) {
    g.fillStyle = `rgba(120, 100, 70, ${0.06 + 0.1 * Math.random()})`
    vary === 'u' ? g.fillRect(i, 0, 1, 256) : g.fillRect(0, i, 256, 1)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

// ── the bodies ──────────────────────────────────────────────────────────────
interface Body { name: string; mesh: THREE.Object3D; pts: Pt[] }

function tHandle(): Body {
  const g = new THREE.Group(), pts: Pt[] = []
  const blue = anodized(250, 0.5)
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.7, 48), blue)
  bar.rotation.z = Math.PI / 2
  bar.position.y = 0.35
  cylS(pts, [0, 0.35, 0], 0, 0.85, 0.085)
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 40), brass)
  stem.position.y = -0.2
  cylS(pts, [0, -0.2, 0], 1, 0.55, 0.07)
  g.add(bar, stem)
  for (const x of [-0.85, 0.85]) {
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.12, 40, 24), brass)
    k.position.set(x, 0.35, 0)
    sphS(pts, [x, 0.35, 0], 0.12)
    g.add(k)
  }
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.135, 48, 32), blue)
  hub.position.y = 0.35
  sphS(pts, [0, 0.35, 0], 0.135)
  const foot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 40, 24), brass)
  foot.position.y = -0.75
  sphS(pts, [0, -0.75, 0], 0.1)
  g.add(hub, foot)
  return { name: 'T-handle', mesh: g, pts }
}

function book(): Body {
  const g = new THREE.Group(), pts: Pt[] = []
  const W = 1.05, H = 1.5, D = 0.26, t = 0.028
  const cloth = new THREE.MeshPhysicalMaterial({ color: oklchColor(0.36, 0.09, 165), roughness: 0.78, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xd8efe4) })
  const gold = new THREE.MeshPhysicalMaterial({ color: oklchColor(0.8, 0.12, 82), metalness: 1, roughness: 0.3 })
  for (const z of [-(D / 2 - t / 2), D / 2 - t / 2]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(W, H, t), cloth)
    b.position.z = z
    boxS(pts, [0, 0, z], [W / 2, H / 2, t / 2], 1.2)
    g.add(b)
  }
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(D / 2, D / 2, H, 32, 1, true, Math.PI, Math.PI), cloth)
  spine.position.x = -W / 2
  spine.material = cloth.clone()
  ;(spine.material as THREE.MeshPhysicalMaterial).side = THREE.DoubleSide
  g.add(spine)
  solid(pts, [-W / 2 - D / 2, -H / 2, -D / 2], [-W / 2, H / 2, D / 2], (x, _y, z) => {
    const r = Math.hypot(x + W / 2, z)
    return r <= D / 2 && r >= D / 2 - t
  }, 1.2)
  const pw = W - 0.04, ph = H - 0.05, pd = D - 2 * t
  const edgeU = new THREE.MeshStandardMaterial({ map: stripes('u'), roughness: 0.9 })
  const edgeV = new THREE.MeshStandardMaterial({ map: stripes('v'), roughness: 0.9 })
  const pages = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), [edgeU, edgeU, edgeV, edgeV, edgeU, edgeU])
  pages.position.x = -0.02
  boxS(pts, [-0.02, 0, 0], [pw / 2, ph / 2, pd / 2], 0.75)
  g.add(pages)
  for (const y of [-0.55, -0.5, 0.5, 0.55]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(D / 2 + 0.002, 0.006, 6, 32, Math.PI), gold)
    band.rotation.x = Math.PI / 2
    band.rotation.z = Math.PI / 2
    band.position.set(-W / 2, y, 0)
    g.add(band)
  }
  return { name: 'book', mesh: g, pts }
}

function racket(): Body {
  const g = new THREE.Group(), pts: Pt[] = []
  const frame = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0x24262b), roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.12 })
  const trim = new THREE.MeshPhysicalMaterial({ color: ROSE, roughness: 0.3, clearcoat: 1 })
  const gripM = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0xf2eee6), roughness: 0.7, sheen: 0.3 })
  const stringM = new THREE.MeshStandardMaterial({ color: new THREE.Color(0xe9e2cf), roughness: 0.5 })
  const a = 0.36, b = 0.47, cy = 0.42, R = 0.026
  const head = new THREE.CatmullRomCurve3(Array.from({ length: 96 }, (_, i) => {
    const t = (i / 96) * 2 * Math.PI
    return new THREE.Vector3(a * Math.sin(t), cy + b * Math.cos(t), 0)
  }), true)
  g.add(new THREE.Mesh(new THREE.TubeGeometry(head, 240, R, 14, true), frame))
  curveS(pts, head.getSpacedPoints(400), R)
  // a rose stripe on the outer edge of the head
  const stripe = new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => {
    const t = -1.1 + (i / 39) * 2.2
    return new THREE.Vector3((a + R * 0.7) * Math.sin(t), cy + (b + R * 0.7) * Math.cos(t), 0)
  }))
  g.add(new THREE.Mesh(new THREE.TubeGeometry(stripe, 80, R * 0.45, 8, false), trim))
  // throat: two arms from the lower head into the handle
  for (const s of [-1, 1]) {
    const arm = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * a * Math.sin(2.55), cy + b * Math.cos(2.55), 0),
      new THREE.Vector3(s * 0.12, -0.15, 0),
      new THREE.Vector3(s * 0.035, -0.32, 0),
    ])
    g.add(new THREE.Mesh(new THREE.TubeGeometry(arm, 40, R * 0.95, 12, false), frame))
    curveS(pts, arm.getSpacedPoints(80), R * 0.95)
  }
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.62, 8), gripM)
  handle.position.y = -0.62
  cylS(pts, [0, -0.62, 0], 1, 0.31, 0.043, 0.8)
  const butt = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 8), frame)
  butt.position.y = -0.95
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.03, 8), trim)
  collar.position.y = -0.32
  g.add(handle, butt, collar)
  // strings
  const parts: THREE.BufferGeometry[] = []
  const ia = a - 0.012, ib = b - 0.012
  for (let x = -0.32; x <= 0.321; x += 0.04) {
    const h = ib * Math.sqrt(Math.max(0, 1 - (x / ia) ** 2))
    if (h < 0.02) continue
    const c = new THREE.CylinderGeometry(0.0035, 0.0035, 2 * h, 5)
    c.translate(x, cy, 0)
    parts.push(c)
    curveS(pts, [new THREE.Vector3(x, cy - h, 0), new THREE.Vector3(x, cy + h, 0)], 0.0035, 0.3)
  }
  for (let y = -0.42; y <= 0.421; y += 0.042) {
    const w = ia * Math.sqrt(Math.max(0, 1 - (y / ib) ** 2))
    if (w < 0.02) continue
    const c = new THREE.CylinderGeometry(0.0035, 0.0035, 2 * w, 5)
    c.rotateZ(Math.PI / 2)
    c.translate(0, cy + y, 0)
    parts.push(c)
    curveS(pts, [new THREE.Vector3(-w, cy + y, 0), new THREE.Vector3(w, cy + y, 0)], 0.0035, 0.3)
  }
  g.add(new THREE.Mesh(mergeGeometries(parts), stringM))
  return { name: 'racket', mesh: g, pts }
}

// ── stage and layout ────────────────────────────────────────────────────────
const stage = new Stage(LOOK, { fov: 32, drift: 0.35 })
const { renderer, scene, camera, controls } = stage
// A studio room for reflections, so the metals and lacquer have something to show.
{
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture
  scene.environmentIntensity = LOOK === 'dark' ? 0.55 : 0.75
}
camera.position.set(0.6, 1.1, 5.4)
controls.target.set(0, 0, 0)
controls.enablePan = false
controls.minDistance = 2.8
controls.maxDistance = 10

const insetScene = new THREE.Scene()
insetScene.background = null
const insetCam = new THREE.PerspectiveCamera(28, 1, 0.1, 50)
insetCam.position.set(1.55, 1.35, 3.7).normalize().multiplyScalar(5.0)
insetCam.lookAt(0, 0, 0)
insetScene.environment = scene.environment
{
  const k = new THREE.DirectionalLight(0xfff1e0, 1.6); k.position.set(-2, 4, 3)
  insetScene.add(k, new THREE.HemisphereLight(0xffffff, LOOK === 'dark' ? 0x333333 : 0xe8e2d8, 0.9))
}

interface Rect { x: number; y: number; w: number; h: number } // CSS px, y from the bottom
let mainR: Rect = { x: 0, y: 0, w: 1, h: 1 }, insetR: Rect = { x: 0, y: 0, w: 1, h: 1 }
const insetLabel = document.createElement('div')
insetLabel.className = 'g-label'
insetLabel.style.cssText = `position:fixed;transform:translateX(-50%);font:italic 15px/1.3 'EB Garamond',Georgia,serif;color:${P.secondary};pointer-events:none;white-space:nowrap`
insetLabel.textContent = 'angular momentum, in the body'
document.body.appendChild(insetLabel)

const lineMats: LineMaterial[] = []
function layout() {
  const W = window.innerWidth, H = window.innerHeight
  renderer.setSize(W, H)
  if (isNarrow()) {
    const split = Math.round(H * 0.44)
    mainR = { x: 0, y: split, w: W, h: H - split - 150 }
    insetR = { x: 0, y: 128, w: W, h: split - 128 }
  } else {
    const split = Math.round(W * 0.56)
    mainR = { x: 0, y: 0, w: split, h: H }
    insetR = { x: split - 40, y: 90, w: W - split + 20, h: H - 150 }
  }
  camera.aspect = mainR.w / mainR.h
  camera.updateProjectionMatrix()
  insetCam.aspect = insetR.w / insetR.h
  // fit the unit sphere (with a margin) into the inset
  const fitH = 1.35 / Math.tan(THREE.MathUtils.degToRad(insetCam.fov / 2))
  const fitW = fitH / Math.min(1, insetCam.aspect)
  insetCam.position.setLength(Math.max(fitH, fitW))
  insetCam.updateProjectionMatrix()
  for (const m of lineMats) m.resolution.set(insetR.w, insetR.h)
  insetLabel.style.left = `${insetR.x + insetR.w / 2}px`
  insetLabel.style.top = `${H - insetR.y - 4}px`
}
window.addEventListener('resize', layout)

// ── the body in the scene ───────────────────────────────────────────────────
const bodies = [tHandle(), book(), racket()]
const prepared = bodies.map((b) => {
  const pr = principal(b.pts)
  const holder = new THREE.Group()
  holder.matrixAutoUpdate = false
  holder.matrix.copy(pr.frame)
  holder.add(b.mesh)
  // normalise sizes so each body reads at the same scale
  const box = new THREE.Box3().setFromObject(b.mesh)
  const scale = 2.25 / box.getSize(new THREE.Vector3()).length()
  return { ...b, pr, holder, scale }
})

const root = new THREE.Group()
scene.add(root)

// World angular momentum: fixed, vertical, through the centre of mass.
{
  const mat = new THREE.MeshBasicMaterial({ color: ROSE, toneMapped: false })
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 2.3, 8), mat)
  shaft.position.y = 0
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.11, 16), mat)
  head.position.y = 1.2
  const g = new THREE.Group()
  g.add(shaft, head)
  scene.add(g)
}

// ── dynamics ────────────────────────────────────────────────────────────────
let I: [number, number, number] = [1, 2, 3]
const L = new Float64Array(3)   // body frame
const Q = new Float64Array(4)   // w x y z, body → world
const SPIN = 4.2                // |ω| at the start, rad/s

function f(l: Float64Array, q: Float64Array, dl: Float64Array, dq: Float64Array) {
  const w0 = l[0] / I[0], w1 = l[1] / I[1], w2 = l[2] / I[2]
  dl[0] = l[1] * w2 - l[2] * w1
  dl[1] = l[2] * w0 - l[0] * w2
  dl[2] = l[0] * w1 - l[1] * w0
  // ½ q ⊗ (0, ω)
  dq[0] = -0.5 * (q[1] * w0 + q[2] * w1 + q[3] * w2)
  dq[1] = 0.5 * (q[0] * w0 + q[2] * w2 - q[3] * w1)
  dq[2] = 0.5 * (q[0] * w1 + q[3] * w0 - q[1] * w2)
  dq[3] = 0.5 * (q[0] * w2 + q[1] * w1 - q[2] * w0)
}
const kl = [0, 1, 2, 3].map(() => new Float64Array(3)), kq = [0, 1, 2, 3].map(() => new Float64Array(4))
const tl = new Float64Array(3), tq = new Float64Array(4)
function rk4(h: number) {
  f(L, Q, kl[0], kq[0])
  for (let s = 1; s < 4; s++) {
    const c = s === 3 ? h : h / 2
    for (let i = 0; i < 3; i++) tl[i] = L[i] + c * kl[s - 1][i]
    for (let i = 0; i < 4; i++) tq[i] = Q[i] + c * kq[s - 1][i]
    f(tl, tq, kl[s], kq[s])
  }
  for (let i = 0; i < 3; i++) L[i] += (h / 6) * (kl[0][i] + 2 * kl[1][i] + 2 * kl[2][i] + kl[3][i])
  for (let i = 0; i < 4; i++) Q[i] += (h / 6) * (kq[0][i] + 2 * kq[1][i] + 2 * kq[2][i] + kq[3][i])
  const n = Math.hypot(Q[0], Q[1], Q[2], Q[3])
  for (let i = 0; i < 4; i++) Q[i] /= n
}

/** Start spinning with L along `dir` (body frame), world L pointing up. */
function launch(dir: THREE.Vector3) {
  const d = dir.clone().normalize()
  const wmag = Math.hypot(d.x / I[0], d.y / I[1], d.z / I[2])
  const Lm = SPIN / wmag
  L[0] = d.x * Lm; L[1] = d.y * Lm; L[2] = d.z * Lm
  const q = new THREE.Quaternion().setFromUnitVectors(d, new THREE.Vector3(0, 1, 0))
  q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.6))
  Q[0] = q.w; Q[1] = q.x; Q[2] = q.y; Q[3] = q.z
  setCurrentOrbit(d)
}

// ── the angular-momentum sphere ─────────────────────────────────────────────
const toInset = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y)
const fromInset = (v: THREE.Vector3) => new THREE.Vector3(v.x, -v.z, v.y)

const sphere = new THREE.Mesh(
  new THREE.SphereGeometry(1, 96, 64),
  new THREE.MeshPhysicalMaterial({ color: LOOK === 'dark' ? 0x3a3936 : 0xfdfcf8, roughness: 0.85, transparent: true, opacity: 0.72, depthWrite: true }),
)
sphere.renderOrder = 1
insetScene.add(sphere)

const curves = new THREE.Group()
insetScene.add(curves)

function lineMat(color: THREE.Color, width: number, opacity: number, front: boolean): LineMaterial {
  const m = new LineMaterial({ color: color.getHex(), linewidth: width, transparent: true, opacity, depthTest: front, depthWrite: false })
  m.resolution.set(insetR.w, insetR.h)
  lineMats.push(m)
  return m
}
const inkFront = lineMat(INK, 1.0, 0.34, true), inkBack = lineMat(INK, 1.0, 0.1, false)
const sepFront = lineMat(INK, 1.6, 0.85, true), sepBack = lineMat(INK, 1.6, 0.18, false)
const curFront = lineMat(ROSE, 3.2, 1, true), curBack = lineMat(ROSE, 2.2, 0.28, false)
// three's LineMaterial colour is linear already; keep inks from tone mapping
for (const m of lineMats) m.toneMapped = false

function addCurve(group: THREE.Group, pts: THREE.Vector3[], front: LineMaterial, back: LineMaterial) {
  const pos: number[] = []
  for (const p of pts) { const q = p.clone().multiplyScalar(1.004); pos.push(q.x, q.y, q.z) }
  const geo = new LineGeometry()
  geo.setPositions(pos)
  const b = new Line2(geo, back); b.renderOrder = 0
  const fr = new Line2(geo, front); fr.renderOrder = 2
  group.add(b, fr)
}

/** One closed level curve of the energy on |L| = 1, from a seed, in inset coordinates. */
function polhode(seed: THREE.Vector3): THREE.Vector3[] {
  const l = [seed.x, seed.y, seed.z]
  const d = (v: number[]) => { const w = [v[0] / I[0], v[1] / I[1], v[2] / I[2]]; return [v[1] * w[2] - v[2] * w[1], v[2] * w[0] - v[0] * w[2], v[0] * w[1] - v[1] * w[0]] }
  const h = 0.006 * I[0]
  const out = [toInset(l[0], l[1], l[2])]
  let left = false
  for (let n = 0; n < 60000; n++) {
    const a = d(l), b = d(l.map((x, i) => x + (h / 2) * a[i])), c = d(l.map((x, i) => x + (h / 2) * b[i])), e = d(l.map((x, i) => x + h * c[i]))
    for (let i = 0; i < 3; i++) l[i] += (h / 6) * (a[i] + 2 * b[i] + 2 * c[i] + e[i])
    const r = Math.hypot(l[0], l[1], l[2]); for (let i = 0; i < 3; i++) l[i] /= r
    const dist = Math.hypot(l[0] - seed.x, l[1] - seed.y, l[2] - seed.z)
    if (n % 3 === 0) out.push(toInset(l[0], l[1], l[2]))
    if (dist > 0.05) left = true
    else if (left && dist < 0.012) break
  }
  out.push(out[0].clone())
  return out
}

let current: THREE.Group | null = null
function setCurrentOrbit(d: THREE.Vector3) {
  if (current) { insetScene.remove(current); current.traverse((o) => (o as Line2).geometry?.dispose()) }
  current = new THREE.Group()
  addCurve(current, polhode(d), curFront, curBack)
  insetScene.add(current)
}

function buildPortrait() {
  for (const c of [...curves.children]) { curves.remove(c); (c as Line2).geometry?.dispose() }
  const [I1, I2, I3] = I
  // level curves: seeds in the e₁e₃ plane, evenly spaced in energy
  const h1 = 1 / I1, h2 = 1 / I2, h3 = 1 / I3
  const N = 4
  for (let k = 1; k <= N; k++) {
    const hA = h2 + ((h1 - h2) * k) / (N + 1)   // circulating about ±e₁
    const hB = h2 - ((h2 - h3) * k) / (N + 1)   // about ±e₃
    for (const h of [hA, hB]) {
      // cos²a/I1 + sin²a/I3 = h
      const a = Math.acos(Math.sqrt((h - h3) / (h1 - h3)))
      const seeds = h > h2
        ? [new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), new THREE.Vector3(-Math.cos(a), 0, Math.sin(a))]
        : [new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), new THREE.Vector3(Math.cos(a), 0, -Math.sin(a))]
      for (const s of seeds) addCurve(curves, polhode(s), inkFront, inkBack)
    }
  }
  // separatrices: two great circles through ±e₂
  for (const sgn of [1, -1]) {
    const n = new THREE.Vector3(Math.sqrt(h1 - h2), 0, -sgn * Math.sqrt(h2 - h3)).normalize()
    const u = new THREE.Vector3(0, 1, 0), v = n.clone().cross(u).normalize()
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 256; i++) {
      const t = (i / 256) * 2 * Math.PI
      const p = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t))
      pts.push(toInset(p.x, p.y, p.z))
    }
    addCurve(curves, pts, sepFront, sepBack)
  }
  // the six equilibria: stable (filled ink) and saddles (rose rings)
  const dotG = new THREE.SphereGeometry(0.028, 20, 12)
  const ringG = new THREE.TorusGeometry(0.034, 0.009, 8, 32)
  const inkM = new THREE.MeshBasicMaterial({ color: INK })
  const roseM = new THREE.MeshBasicMaterial({ color: ROSE, toneMapped: false })
  for (const k of [0, 1, 2]) for (const s of [1, -1]) {
    const e = [0, 0, 0]; e[k] = s
    const p = toInset(e[0], e[1], e[2]).multiplyScalar(1.006)
    const m = k === 1 ? new THREE.Mesh(ringG, roseM) : new THREE.Mesh(dotG, inkM)
    m.position.copy(p)
    m.lookAt(p.clone().multiplyScalar(2))
    m.renderOrder = 3
    curves.add(m)
  }
}

const bead = new THREE.Mesh(new THREE.SphereGeometry(0.05, 32, 20), new THREE.MeshPhysicalMaterial({ color: ROSE, roughness: 0.25, clearcoat: 1 }))
bead.renderOrder = 4
insetScene.add(bead)

// ── body selection ──────────────────────────────────────────────────────────
let which = 0
let axisChoice = 1
const EPS = 0.035
function axisSeed(k: number): THREE.Vector3 {
  // a small nudge off the chosen principal axis, into both other directions
  const v = new THREE.Vector3(EPS, EPS, EPS)
  v.setComponent(k, 1)
  return v
}
function pickBody(i: number) {
  which = i
  root.clear()
  const b = prepared[i]
  const s = new THREE.Group()
  s.scale.setScalar(b.scale)
  s.add(b.holder)
  root.add(s)
  I = b.pr.I
  buildPortrait()
  launch(axisSeed(axisChoice))
}

// ── input: drag on the sphere to choose L ───────────────────────────────────
const ray = new THREE.Raycaster()
let dragging = false
function sphereHit(ev: PointerEvent): THREE.Vector3 | null {
  const H = window.innerHeight
  const x = ev.clientX - insetR.x, y = H - ev.clientY - insetR.y
  if (x < 0 || y < 0 || x > insetR.w || y > insetR.h) return null
  ray.setFromCamera(new THREE.Vector2((x / insetR.w) * 2 - 1, (y / insetR.h) * 2 - 1), insetCam)
  const hit = ray.intersectObject(sphere)[0]
  return hit ? hit.point.clone() : null
}
window.addEventListener('pointerdown', (ev) => {
  const p = sphereHit(ev)
  if (!p) return
  ev.stopImmediatePropagation()
  dragging = true
  setAxisChip(-1)
  launch(fromInset(p))
}, true)
window.addEventListener('pointermove', (ev) => {
  if (!dragging) { renderer.domElement.style.cursor = sphereHit(ev) ? 'crosshair' : 'grab'; return }
  const p = sphereHit(ev)
  if (p) launch(fromInset(p))
  ev.stopImmediatePropagation()
}, true)
window.addEventListener('pointerup', () => { dragging = false }, true)

// ── controls ────────────────────────────────────────────────────────────────
let running = true
const bar = addBar()
addChips(bar, ['T-handle', 'Book', 'Racket'], 0, (i) => pickBody(i))
addSep(bar)
const setAxisChip = addChips(bar, ['Least I', 'Middle I', 'Most I'], 1, (k) => { axisChoice = k; launch(axisSeed(k)) })
addSep(bar)
addPlay(bar, true, (p) => { running = p })

// ── loop ────────────────────────────────────────────────────────────────────
const H_STEP = 1 / 600
let acc = 0
const tmpQ = new THREE.Quaternion()
const clock = new THREE.Clock()
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05)
  if (running && !dragging) {
    acc += dt
    while (acc >= H_STEP) { rk4(H_STEP); acc -= H_STEP }
  }
  tmpQ.set(Q[1], Q[2], Q[3], Q[0])
  root.quaternion.copy(tmpQ)
  const n = Math.hypot(L[0], L[1], L[2])
  bead.position.copy(toInset(L[0] / n, L[1] / n, L[2] / n)).multiplyScalar(1.02)

  controls.update()
  const W = window.innerWidth, H = window.innerHeight
  renderer.setScissorTest(true)
  renderer.setViewport(0, 0, W, H); renderer.setScissor(0, 0, W, H)
  renderer.setClearColor(P.bg, 1)
  renderer.clear()
  renderer.setViewport(mainR.x, mainR.y, mainR.w, mainR.h); renderer.setScissor(mainR.x, mainR.y, mainR.w, mainR.h)
  renderer.render(scene, camera)
  renderer.autoClear = false
  renderer.setViewport(insetR.x, insetR.y, insetR.w, insetR.h); renderer.setScissor(insetR.x, insetR.y, insetR.w, insetR.h)
  renderer.clearDepth()
  renderer.render(insetScene, insetCam)
  renderer.autoClear = true
  requestAnimationFrame(frame)
}

layout()
pickBody(0)
frame()

;(window as any).__rb = {
  I: () => I.slice(),
  energy: () => 0.5 * (L[0] ** 2 / I[0] + L[1] ** 2 / I[1] + L[2] ** 2 / I[2]),
  Lworld: () => new THREE.Vector3(L[0], L[1], L[2]).applyQuaternion(new THREE.Quaternion(Q[1], Q[2], Q[3], Q[0])).toArray(),
  pick: (i: number) => pickBody(i),
}
