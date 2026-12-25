/**
 * linkage-config-space — ℳ⁴_L, the configuration space of a closed chain of
 * four unit rods pinned L apart, as a surface in the 3-torus.
 *
 * Gallery rebuild of the sphere-linkages figures (m4-implicit, m4-geodesic-
 * linkage). Joint work with Edmund Harriss, Aaron Abrams and Dave Bachmann.
 *
 * A pose is fixed by the directions θ₁, θ₂, θ₃ of the first three rods; the
 * fourth closes the chain exactly when |L − e^{iθ₁} − e^{iθ₂} − e^{iθ₃}| = 1.
 * That level set, in the cube [−π, π]³ with opposite faces glued, is ℳ⁴_L. It
 * is raymarched per pixel (sign change, then bisection), so it stays exact as L
 * moves: genus 4 for L < 2, pinched at L = 2, a sphere for 2 < L < 4, a point
 * at L = 4, and empty beyond.
 *
 * The marked point moves along a geodesic of the kinetic-energy metric (unit
 * masses at the three free hinges, massless rods): free motion of the chain.
 * It is integrated in hinge space ℝ⁶ with the four rod-length constraints
 * (a projected position step, then the velocity projected to the tangent space
 * and renormalised to constant speed), so it is the same metric the dynamics
 * post uses and needs no chart, and keeps working for L < 2.
 *
 * Colour is Im p₂, the height of the middle hinge above the base: rose above,
 * teal below, cream on the line. Reflecting the chain in the base takes
 * θ to −θ and swaps the two inks, so the colouring respects that symmetry.
 */
import * as THREE from 'three'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'

import {
  Stage, addBar, addPlay, addRange, addSep, installHouseStyle, isNarrow, lookFromUrl, oklchColor, palette,
} from '../_gallery/house'

const LOOK = lookFromUrl()
const P = palette(LOOK)
installHouseStyle(LOOK)

const params = new URLSearchParams(location.search)
let L = Math.min(4.5, Math.max(1.5, parseFloat(params.get('L') ?? '2.2') || 2.2))
let playing = params.get('play') !== '0'

// ── inks ─────────────────────────────────────────────────────────────────────
const dark = LOOK === 'dark'
const INK_POS = oklchColor(dark ? 0.66 : 0.58, 0.17, 355)   // rose: middle hinge above the base
const INK_NEG = oklchColor(dark ? 0.66 : 0.58, 0.13, 205)  // teal: below
const INK_MID = oklchColor(dark ? 0.82 : 0.9, 0.04, 80)    // cream: on the base line
const inkFor = (s: number, out: THREE.Color): THREE.Color => {
  const t = Math.max(-1, Math.min(1, s / 1.1))
  const a = Math.pow(Math.abs(t), 0.6)
  return out.copy(INK_MID).lerp(t >= 0 ? INK_POS : INK_NEG, a)
}

// ── stage ────────────────────────────────────────────────────────────────────
const stage = new Stage(LOOK, { fov: 32, drift: 0.35 })
const { scene, camera, controls, renderer } = stage
const HALF = Math.PI
camera.position.set(1.0, 0.62, 1.25).normalize().multiplyScalar(22)
controls.target.set(0, 0, 0)
controls.minDistance = 8
controls.maxDistance = 45

// ── the surface: raymarched in the cube ──────────────────────────────────────
const surfMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: {
    uL: { value: L },
    uPV: { value: new THREE.Matrix4() },
    uPos: { value: INK_POS }, uNeg: { value: INK_NEG }, uMid: { value: INK_MID },
    uSky: { value: new THREE.Color(dark ? 0x4a4846 : 0xffffff) },
    uGround: { value: new THREE.Color(dark ? 0x1a1918 : 0xd9d2c4) },
  },
  vertexShader: /* glsl */ `
    varying vec3 vW;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uL;
    uniform mat4 uPV;
    uniform vec3 uPos, uNeg, uMid, uSky, uGround;
    varying vec3 vW;
    const float H = 3.14159265359;

    float F(vec3 p) {
      float X = uL - cos(p.x) - cos(p.y) - cos(p.z);
      float Y = sin(p.x) + sin(p.y) + sin(p.z);
      return X * X + Y * Y - 1.0;
    }
    vec3 gradF(vec3 p) {
      float X = uL - cos(p.x) - cos(p.y) - cos(p.z);
      float Y = sin(p.x) + sin(p.y) + sin(p.z);
      return vec3(X * sin(p.x) + Y * cos(p.x), X * sin(p.y) + Y * cos(p.y), X * sin(p.z) + Y * cos(p.z));
    }
    bool box(vec3 ro, vec3 rd, out float t0, out float t1) {
      vec3 inv = 1.0 / rd;
      vec3 a = (-vec3(H) - ro) * inv, b = (vec3(H) - ro) * inv;
      vec3 lo = min(a, b), hi = max(a, b);
      t0 = max(max(lo.x, lo.y), lo.z);
      t1 = min(min(hi.x, hi.y), hi.z);
      return t1 >= max(t0, 0.0);
    }
    void main() {
      vec3 ro = cameraPosition;
      vec3 rd = normalize(vW - ro);
      float t0, t1;
      if (!box(ro, rd, t0, t1)) discard;
      t0 = max(t0, 0.0);
      const int N = 220;
      float dt = (t1 - t0) / float(N);
      float t = t0 + 1e-4;
      float f0 = F(ro + t * rd);
      float hit = -1.0;
      for (int i = 0; i < N; i++) {
        float tn = t + dt;
        float fn = F(ro + tn * rd);
        if (f0 * fn < 0.0) {
          float lo = t, hi = tn, flo = f0;
          for (int j = 0; j < 12; j++) {
            float m = 0.5 * (lo + hi);
            float fm = F(ro + m * rd);
            if (fm * flo < 0.0) hi = m; else { lo = m; flo = fm; }
          }
          hit = 0.5 * (lo + hi);
          break;
        }
        t = tn; f0 = fn;
      }
      if (hit < 0.0) discard;
      vec3 p = ro + hit * rd;

      vec3 n = normalize(gradF(p));
      bool inner = dot(n, rd) > 0.0;      // looking at the side facing F < 0
      if (inner) n = -n;

      float s = sin(p.x) + sin(p.y);      // Im p2, the middle hinge's height
      float tt = clamp(s / 1.1, -1.0, 1.0);
      vec3 base = mix(uMid, tt >= 0.0 ? uPos : uNeg, pow(abs(tt), 0.6));
      // quiet contour hairlines of the same function, a drawn surface
      float w = fwidth(s);
      float g = abs(fract(s / 0.4 + 0.5) - 0.5) * 0.4;
      base *= 1.0 - 0.16 * (1.0 - smoothstep(0.0, 1.2 * w, g));
      if (inner) base *= 0.78;

      vec3 key = normalize(vec3(-3.0, 5.0, 3.5));
      vec3 fill = normalize(vec3(4.0, 2.0, 1.5));
      vec3 hemi = mix(uGround, uSky, 0.5 + 0.5 * n.y) * 0.55;
      float kd = max(dot(n, key), 0.0);
      float fd = max(dot(n, fill), 0.0);
      vec3 hv = normalize(key - rd);
      float sp = pow(max(dot(n, hv), 0.0), 60.0) * 0.28;
      vec3 col = base * (hemi + vec3(1.0, 0.95, 0.88) * kd * 0.95 + vec3(0.87, 0.91, 1.0) * fd * 0.32) + vec3(sp);

      vec4 clip = uPV * vec4(p + rd * 0.02, 1.0);
      gl_FragDepth = clamp(0.5 * clip.z / clip.w + 0.5, 0.0, 1.0);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})
const cube = new THREE.Mesh(new THREE.BoxGeometry(2 * HALF, 2 * HALF, 2 * HALF), surfMat)
cube.onBeforeRender = (_r, _s, cam) => { surfMat.uniforms.uPV.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse) }
scene.add(cube)

// the cube's edges: a frame, opposite faces glued
const edgeMat = new LineMaterial({ color: new THREE.Color(dark ? 0x56544f : 0xbdb6aa), linewidth: 1.3, transparent: true, opacity: 0.9 })
{
  const e = new THREE.EdgesGeometry(new THREE.BoxGeometry(2 * HALF, 2 * HALF, 2 * HALF))
  const g = new LineSegmentsGeometry().setPositions(e.attributes.position.array as Float32Array)
  scene.add(new LineSegments2(g, edgeMat))
}

// ── the chain: hinge space ℝ⁶ with four rod constraints ──────────────────────
// q = (p1, p2, p3); p0 = 0 and p4 = (L, 0) are pinned.
const q = new Float64Array(6)
const v = new Float64Array(6)
let speed = 1.25
let alive = false              // is there a valid configuration?

const g4 = new Float64Array(4)
const J = Array.from({ length: 4 }, () => new Float64Array(6))

function constraints(x: Float64Array): number {
  const [x1, y1, x2, y2, x3, y3] = x
  const dx = x2 - x1, dy = y2 - y1, ex = x3 - x2, ey = y3 - y2, fx = x3 - L, fy = y3
  g4[0] = x1 * x1 + y1 * y1 - 1
  g4[1] = dx * dx + dy * dy - 1
  g4[2] = ex * ex + ey * ey - 1
  g4[3] = fx * fx + fy * fy - 1
  J[0].set([2 * x1, 2 * y1, 0, 0, 0, 0])
  J[1].set([-2 * dx, -2 * dy, 2 * dx, 2 * dy, 0, 0])
  J[2].set([0, 0, -2 * ex, -2 * ey, 2 * ex, 2 * ey])
  J[3].set([0, 0, 0, 0, 2 * fx, 2 * fy])
  return Math.max(Math.abs(g4[0]), Math.abs(g4[1]), Math.abs(g4[2]), Math.abs(g4[3]))
}

/** Solve (J Nᵀ + εI) λ = b, 4×4, partial pivoting. N is J unless given. */
function solveJJt(b: Float64Array, N = J): Float64Array {
  const M = Array.from({ length: 4 }, (_, i) => {
    const row = new Float64Array(5)
    for (let j = 0; j < 4; j++) {
      let s = 0
      for (let k = 0; k < 6; k++) s += J[i][k] * N[j][k]
      row[j] = s + (i === j ? 1e-10 : 0)
    }
    row[4] = b[i]
    return row
  })
  for (let c = 0; c < 4; c++) {
    let piv = c
    for (let r = c + 1; r < 4; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r
    ;[M[c], M[piv]] = [M[piv], M[c]]
    for (let r = c + 1; r < 4; r++) {
      const f = M[r][c] / M[c][c]
      for (let k = c; k < 5; k++) M[r][k] -= f * M[c][k]
    }
  }
  const lam = new Float64Array(4)
  for (let r = 3; r >= 0; r--) {
    let s = M[r][4]
    for (let k = r + 1; k < 4; k++) s -= M[r][k] * lam[k]
    lam[r] = s / M[r][r]
  }
  return lam
}

/** Newton onto the constraint set, moving only along the rows of N. With N = J,
 *  the directions at the current x, these are minimal-norm steps. */
function project(x: Float64Array, N = J): boolean {
  for (let it = 0; it < 30; it++) {
    if (constraints(x) < 1e-12) return true
    const lam = solveJJt(g4, N)
    for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) x[k] -= N[i][k] * lam[i]
  }
  return constraints(x) < 1e-8 && x.every(Number.isFinite)
}

/** Remove the normal part of w at x (x must be on the constraint set). */
function tangent(x: Float64Array, w: Float64Array): void {
  constraints(x)
  const Jw = new Float64Array(4)
  for (let i = 0; i < 4; i++) { let s = 0; for (let k = 0; k < 6; k++) s += J[i][k] * w[k]; Jw[i] = s }
  const lam = solveJJt(Jw)
  for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) w[k] -= J[i][k] * lam[i]
}

const norm6 = (w: Float64Array) => Math.hypot(w[0], w[1], w[2], w[3], w[4], w[5])

function randomVelocity(): void {
  for (let k = 0; k < 6; k++) v[k] = Math.random() - 0.5
  tangent(q, v)
  const n = norm6(v)
  for (let k = 0; k < 6; k++) v[k] *= speed / (n || 1)
}

/** A kite-shaped pose that exists for every 0 < L < 4. */
function seed(): boolean {
  const y2 = 0.5 * Math.sqrt(Math.max(0, 4 - (L * L) / 4))
  const p2 = [L / 2, y2]
  const apex = (a: number[], b: number[], side: number) => {
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy)
    const h = Math.sqrt(Math.max(0, 1 - (d * d) / 4))
    return [mx - (side * h * dy) / d, my + (side * h * dx) / d]
  }
  const p1 = apex([0, 0], p2, 1)
  const p3 = apex(p2, [L, 0], -1)
  q.set([p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]])
  return project(q)
}

// The rods pull along the constraint directions at the start of the step, not
// where it lands. With the velocity then made tangent at the end, this is the
// RATTLE method (Andersen, 1983), second order in h. Pulling along the
// directions at the landing point instead would make it first order.
const qPrev = new Float64Array(6)
const startJ = J.map((row) => new Float64Array(row))
function step(h: number): void {
  qPrev.set(q)
  constraints(q)
  for (let i = 0; i < 4; i++) startJ[i].set(J[i])
  for (let k = 0; k < 6; k++) q[k] += h * v[k]
  if (!project(q, startJ)) { q.set(qPrev); randomVelocity(); return }
  for (let k = 0; k < 6; k++) v[k] = (q[k] - qPrev[k]) / h
  tangent(q, v)
  const n = norm6(v)
  if (n < 1e-9 || !Number.isFinite(n)) randomVelocity()
  else for (let k = 0; k < 6; k++) v[k] *= speed / n
}

const thetaOf = (x: Float64Array, out: THREE.Vector3): THREE.Vector3 =>
  out.set(Math.atan2(x[1], x[0]), Math.atan2(x[3] - x[1], x[2] - x[0]), Math.atan2(x[5] - x[3], x[4] - x[2]))

function fromTheta(th: THREE.Vector3, out: Float64Array): void {
  const x1 = Math.cos(th.x), y1 = Math.sin(th.x)
  const x2 = x1 + Math.cos(th.y), y2 = y1 + Math.sin(th.y)
  out.set([x1, y1, x2, y2, x2 + Math.cos(th.z), y2 + Math.sin(th.z)])
}

// ── marker and trail in the cube ─────────────────────────────────────────────
const marker = new THREE.Mesh(
  new THREE.SphereGeometry(0.13, 32, 16),
  new THREE.MeshPhysicalMaterial({ color: new THREE.Color(dark ? 0xeeeae2 : 0x2c2c2c), roughness: 0.3, clearcoat: 0.6 }),
)
scene.add(marker)
// a faint ghost where the surface hides the point, so it is never lost
const ghost = new THREE.Mesh(marker.geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color(dark ? 0xeeeae2 : 0x2c2c2c), transparent: true, opacity: 0.22, depthTest: false, depthWrite: false }))
ghost.renderOrder = 10
scene.add(ghost)

const TRAIL = 360
const trail = new Float32Array(TRAIL * 3)
let trailLen = 0, trailHead = 0
const trailMat = new LineMaterial({ linewidth: 3, vertexColors: true })
const trailGeo = new LineSegmentsGeometry()
const trailLine = new LineSegments2(trailGeo, trailMat)
trailLine.frustumCulled = false
scene.add(trailLine)
const TRAIL_INK = new THREE.Color(dark ? 0xf2efe8 : 0x2c2c2c)

function pushTrail(th: THREE.Vector3): void {
  trail[trailHead * 3] = th.x; trail[trailHead * 3 + 1] = th.y; trail[trailHead * 3 + 2] = th.z
  trailHead = (trailHead + 1) % TRAIL
  trailLen = Math.min(TRAIL, trailLen + 1)
}
const clearTrail = () => { trailLen = 0; trailHead = 0 }

const tmpC = new THREE.Color()
function rebuildTrail(): void {
  const pos: number[] = [], col: number[] = []
  for (let i = 1; i < trailLen; i++) {
    const a = (trailHead - trailLen + i - 1 + TRAIL) % TRAIL, b = (a + 1) % TRAIL
    const ax = trail[a * 3], ay = trail[a * 3 + 1], az = trail[a * 3 + 2]
    const bx = trail[b * 3], by = trail[b * 3 + 1], bz = trail[b * 3 + 2]
    if (Math.abs(ax - bx) > 1 || Math.abs(ay - by) > 1 || Math.abs(az - bz) > 1) continue // wrapped through a face
    pos.push(ax, ay, az, bx, by, bz)
    col.push(TRAIL_INK.r, TRAIL_INK.g, TRAIL_INK.b, TRAIL_INK.r, TRAIL_INK.g, TRAIL_INK.b)
  }
  if (pos.length === 0) { trailLine.visible = false; return }
  trailLine.visible = true
  trailGeo.setPositions(pos)
  trailGeo.setColors(col)
}

// ── picking: the same march on the CPU ───────────────────────────────────────
const Fcpu = (x: number, y: number, z: number) => {
  const X = L - Math.cos(x) - Math.cos(y) - Math.cos(z), Y = Math.sin(x) + Math.sin(y) + Math.sin(z)
  return X * X + Y * Y - 1
}
const raycaster = new THREE.Raycaster()
function pick(clientX: number, clientY: number): THREE.Vector3 | null {
  const r = renderer.domElement.getBoundingClientRect()
  const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
  raycaster.setFromCamera(ndc, camera)
  const ro = raycaster.ray.origin, rd = raycaster.ray.direction
  let t0 = -Infinity, t1 = Infinity
  for (const k of ['x', 'y', 'z'] as const) {
    const a = (-HALF - ro[k]) / rd[k], b = (HALF - ro[k]) / rd[k]
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b))
  }
  if (!(t1 >= Math.max(t0, 0))) return null
  t0 = Math.max(t0, 0)
  const N = 500, dt = (t1 - t0) / N
  const at = (t: number) => Fcpu(ro.x + t * rd.x, ro.y + t * rd.y, ro.z + t * rd.z)
  let t = t0 + 1e-4, f0 = at(t)
  for (let i = 0; i < N; i++) {
    const tn = t + dt, fn = at(tn)
    if (f0 * fn < 0) {
      let lo = t, hi = tn, flo = f0
      for (let j = 0; j < 40; j++) {
        const m = (lo + hi) / 2, fm = at(m)
        if (fm * flo < 0) hi = m; else { lo = m; flo = fm }
      }
      const s = (lo + hi) / 2
      return new THREE.Vector3(ro.x + s * rd.x, ro.y + s * rd.y, ro.z + s * rd.z)
    }
    t = tn; f0 = fn
  }
  return null
}

// drag the point along the surface; let go to fling it
let grabbing = false
let lastT = 0
const dragV = new Float64Array(6)
const qLast = new Float64Array(6)
const canvas = renderer.domElement
canvas.addEventListener('pointerdown', (e) => {
  if (!alive) return
  const hit = pick(e.clientX, e.clientY)
  if (!hit) return
  // only grab near the marker or anywhere on the surface? anywhere: the pose jumps there
  controls.enabled = false
  stage.drifting = false
  controls.autoRotate = false
  grabbing = true
  canvas.setPointerCapture(e.pointerId)
  fromTheta(hit, q); project(q)
  qLast.set(q); dragV.fill(0); lastT = performance.now()
  clearTrail()
}, { capture: true })
canvas.addEventListener('pointermove', (e) => {
  if (!grabbing) return
  const hit = pick(e.clientX, e.clientY)
  if (!hit) return
  fromTheta(hit, q); project(q)
  const now = performance.now(), dt = Math.max(1, now - lastT) / 1000
  for (let k = 0; k < 6; k++) dragV[k] = 0.6 * dragV[k] + 0.4 * (q[k] - qLast[k]) / dt
  qLast.set(q); lastT = now
  pushTrail(thetaOf(q, new THREE.Vector3()))
})
const release = () => {
  if (!grabbing) return
  grabbing = false
  controls.enabled = true
  v.set(dragV)
  tangent(q, v)
  const n = norm6(v)
  if (n > 0.05) speed = Math.min(3, Math.max(0.6, n * 0.5))
  if (n > 1e-6) for (let k = 0; k < 6; k++) v[k] *= speed / n
  else randomVelocity()
}
canvas.addEventListener('pointerup', release)
canvas.addEventListener('pointercancel', release)

// ── the chain card ───────────────────────────────────────────────────────────
const card = document.createElement('div')
card.className = 'g-card'
const cardCanvas = document.createElement('canvas')
const credit = document.createElement('div')
credit.textContent = 'Joint work with Edmund Harriss, Aaron Abrams and Dave Bachmann.'
card.append(cardCanvas, credit)
document.body.appendChild(card)
const cardCss = document.createElement('style')
cardCss.textContent = `
  .lk-card { position: fixed; right: 28px; top: 50%; transform: translateY(-50%); width: 320px; border-radius: 14px; padding: 10px 10px 12px; box-sizing: border-box; }
  .lk-card canvas { display: block; width: 100%; height: 220px; }
  .lk-credit { font: 400 11px/1.4 'IBM Plex Sans', 'Helvetica Neue', sans-serif; color: ${P.secondary}; padding: 4px 6px 0; }
  @media (max-width: 640px) {
    .lk-card { right: 16px; left: 16px; width: auto; top: auto; bottom: 128px; transform: none; padding: 6px 8px 8px; }
    .lk-card canvas { height: 140px; }
  }
`
document.head.appendChild(cardCss)
card.classList.add('lk-card')
credit.className = 'lk-credit'
const ctx = cardCanvas.getContext('2d')!

const p2Trail: number[] = []
function drawChain(): void {
  const dpr = Math.min(window.devicePixelRatio, 2)
  const w = cardCanvas.clientWidth, h = cardCanvas.clientHeight
  if (cardCanvas.width !== Math.round(w * dpr) || cardCanvas.height !== Math.round(h * dpr)) {
    cardCanvas.width = Math.round(w * dpr); cardCanvas.height = Math.round(h * dpr)
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  // world: x ∈ [−2.45, 2.45] around the base's midpoint, y ∈ [−2.1, 2.1]
  // fit the chain's reach at this L: x ∈ [−1, L+1], |y| ≤ height of the middle hinge
  const reach = Math.max(1.1, Math.sqrt(Math.max(0, 4 - (L * L) / 4)) + 0.15)
  const s = Math.min(w / (Math.min(L, 4) + 2.4), h / (2 * reach + 0.4))
  const X = (x: number) => w / 2 + (x - L / 2) * s
  const Y = (y: number) => h / 2 - y * s

  // the base: L between the pins
  ctx.strokeStyle = P.border
  ctx.lineWidth = 1
  ctx.setLineDash([3, 4])
  ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(L), Y(0)); ctx.stroke()
  ctx.setLineDash([])
  ctx.textAlign = 'center'

  let pts: number[][]
  if (alive) {
    pts = [[0, 0], [q[0], q[1]], [q[2], q[3]], [q[4], q[5]], [L, 0]]
    // the middle hinge's recent path
    if (p2Trail.length > 2) {
      ctx.strokeStyle = P.border
      ctx.lineWidth = 1.2
      ctx.beginPath()
      for (let i = 0; i < p2Trail.length; i += 2) {
        const x = X(p2Trail[i]), y = Y(p2Trail[i + 1])
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  } else {
    // no closed chain: stretched straight at the far pin, one rod short of it
    pts = [0, 1, 2, 3, 4].map((k) => [k, 0])
  }

  ctx.lineCap = 'round'
  ctx.strokeStyle = P.ink
  ctx.lineWidth = 4.5
  ctx.beginPath()
  for (let i = 0; i < 4; i++) { ctx.moveTo(X(pts[i][0]), Y(pts[i][1])); ctx.lineTo(X(pts[i + 1][0]), Y(pts[i + 1][1])) }
  ctx.stroke()

  // pins
  for (const [x, y] of [[0, 0], [L, 0]]) {
    ctx.fillStyle = P.accent
    ctx.beginPath(); ctx.arc(X(x), Y(y), 6.5, 0, 2 * Math.PI); ctx.fill()
  }
  // free hinges; the middle one carries the surface's colour at this pose
  for (let i = 1; i <= 3; i++) {
    const [x, y] = pts[i]
    const fill = i === 2 && alive ? '#' + inkFor(y, tmpC).getHexString() : P.bg
    ctx.fillStyle = fill
    ctx.strokeStyle = P.ink
    ctx.lineWidth = 2
    ctx.beginPath(); ctx.arc(X(x), Y(y), i === 2 ? 7 : 5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke()
  }
  if (!alive) {
    ctx.fillStyle = P.secondary
    ctx.font = "italic 15px 'EB Garamond', Georgia, serif"
    ctx.fillText('the chain cannot reach', w / 2, Y(-1.35))
  }
}

// ── controls ─────────────────────────────────────────────────────────────────
const bar = addBar()
const setPlay = addPlay(bar, playing, (p) => { playing = p })
addSep(bar)
const readout = document.createElement('span')
readout.className = 'g-readout'
const describe = () => {
  const l = L.toFixed(2)
  const what = L < 1.995 ? 'a surface of genus 4'
    : L <= 2.005 ? 'pinched'
    : L < 3.995 ? 'a sphere'
    : L <= 4.005 ? 'a single point'
    : 'empty'
  readout.textContent = `L = ${l} · ${what}`
}
addRange(bar, 'L', 1.5, 4.5, 0.01, L, (val) => { L = val; onL() })
bar.appendChild(readout)
void setPlay

function onL(): void {
  surfMat.uniforms.uL.value = L
  describe()
  clearTrail()
  p2Trail.length = 0
  if (L >= 3.999) { alive = false; return }
  if (alive && project(q)) { tangent(q, v); const n = norm6(v); if (n > 1e-9) for (let k = 0; k < 6; k++) v[k] *= speed / n; else randomVelocity(); return }
  alive = seed()
  if (alive) randomVelocity()
}

// ── layout: keep the cube clear of the card ──────────────────────────────────
function layout(): void {
  const W = window.innerWidth, H = window.innerHeight
  if (isNarrow()) camera.setViewOffset(W, H, 0, 90, W, H)        // cube sits between title and card
  else camera.setViewOffset(W, H, 170, 0, W, H)                   // cube left of the card
  camera.updateProjectionMatrix()
  const aspect = W / H
  const fovV = THREE.MathUtils.degToRad(camera.fov)
  const fovH = 2 * Math.atan(Math.tan(fovV / 2) * aspect)
  const r = Math.sqrt(3) * HALF * (isNarrow() ? 1.0 : 1.12)
  const dist = r / Math.sin(Math.min(fovV, fovH) / 2)
  camera.position.normalize().multiplyScalar(dist)
  edgeMat.resolution.set(W, H)
  trailMat.resolution.set(W, H)
}
window.addEventListener('resize', layout)
layout()

// ── go ───────────────────────────────────────────────────────────────────────
onL()
// open with a geodesic already under way, so the trail has some length
if (alive) {
  q.set(q); v.fill(0)
  v.set([0.2, -0.9, 0.5, 0.3, -0.1, 0.6]); tangent(q, v)
  const n = norm6(v); for (let k = 0; k < 6; k++) v[k] *= speed / n
  const th = new THREE.Vector3()
  for (let i = 0; i < 260; i++) { for (let j = 0; j < 4; j++) step(0.004); pushTrail(thetaOf(q, th)); p2Trail.push(q[2], q[3]) }
}

const th = new THREE.Vector3()
stage.onFrame((_t, dt) => {
  if (alive && playing && !grabbing) {
    const dist = speed * dt
    const n = Math.max(1, Math.ceil(dist / 0.004))
    for (let i = 0; i < n; i++) step(dist / n)
    pushTrail(thetaOf(q, th))
    p2Trail.push(q[2], q[3])
    if (p2Trail.length > 360) p2Trail.splice(0, p2Trail.length - 360)
  }
  marker.visible = ghost.visible = alive
  if (alive) { marker.position.copy(thetaOf(q, th)); ghost.position.copy(marker.position) }
  if (alive) rebuildTrail(); else trailLine.visible = false
  drawChain()
})
stage.start()
