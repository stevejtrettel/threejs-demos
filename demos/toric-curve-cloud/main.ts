/**
 * toric-curve-cloud — plane curves in CP² through the moment map.
 *
 * Gallery rebuild of algebraic-elliptic-curve / algebraic-hyperelliptic-curve /
 * algebraic-curve-cp2 / toric-elliptic.
 *
 * Sampling. The curve is cut by a fixed pencil of N random lines (fixed seed).
 * Each line meets a degree-d curve in d points (Bézout), and by Crofton the
 * intersection points of U(3)-uniformly random lines are distributed by
 * Fubini–Study area on the curve. Because the lines are fixed, the cloud moves
 * continuously as (f, g) change — the roots are warm-started from the previous
 * parameter value — instead of re-rolling a random walk.
 *
 * Picture. A point [X:Y:Z], after the U(3) rotation, goes to the moment-map
 * triangle at (|X|², |Y|², |Z|²)/|w|². The fibre over an interior point is a
 * 2-torus of angles (arg Y/X, arg Z/X). In the "lifted" view the height is
 * Im(Y X̄)/|w|² = √(μ_X μ_Y)·sin arg(Y/X) (zero on the edges, where that circle
 * collapses), and the colour follows arg(Z/X) through a cyclic two-ink path. The
 * flat shadow on the triangle is the moment-map image itself.
 *
 * The ink loop is the vanishing cycle: the lift of the segment between the two
 * closest branch points of the x-projection. As Δ → 0 those branch points
 * collide and the loop shrinks to the node.
 */
import * as THREE from 'three'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'

import { composeU3Rotation, type U3RotationSpeeds } from '@/math/cp2/u3'
import { findRoots } from '@/math/algebraic-curves/rootfind'
import { liftSegmentLoop } from '@/math/algebraic-curves/elliptic-lift'
import type { Complex } from '@/math/algebraic-curves/complex'

import {
  Stage, addBar, addChips, addPlay, addRange, addSep, installHouseStyle, isNarrow, lookFromUrl, oklchColor, palette,
} from '../_gallery/house'

const LOOK = lookFromUrl()
const P = palette(LOOK)
installHouseStyle(LOOK)

// ── seeded randomness ───────────────────────────────────────────────────────
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(20260507)
const gauss = () => Math.sqrt(-2 * Math.log(rand() || 1e-12)) * Math.cos(2 * Math.PI * rand())

// ── curve families ──────────────────────────────────────────────────────────
// A family is a list of monomials X^i Y^j Z^k whose coefficients depend on the
// parameters. Lines are fixed, so each monomial restricted to a line is a fixed
// polynomial in t; only the coefficients change.
type Mono = [number, number, number]
interface Family {
  degree: number
  monos: Mono[]
  coeffs: (prm: number[]) => number[]
  /** Branch points of the x-projection (roots of the right-hand side). */
  branch: (prm: number[]) => Complex[]
  rhs: (prm: number[]) => (x: Complex) => Complex
  lines: number
}

const cx = (re: number, im = 0): Complex => ({ re, im })
const cmul = (a: Complex, b: Complex): Complex => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re })

// y² = x³ + f x + g   ⇔   Y²Z − X³ − f X Z² − g Z³ = 0
const ELLIPTIC: Family = {
  degree: 3,
  monos: [[0, 2, 1], [3, 0, 0], [1, 0, 2], [0, 0, 3]],
  coeffs: ([f, g]) => [1, -1, -f, -g],
  branch: ([f, g]) => findRoots([cx(g), cx(f), cx(0), cx(1)]),
  rhs: ([f, g]) => (x) => { const x2 = cmul(x, x); const x3 = cmul(x2, x); return { re: x3.re + f * x.re + g, im: x3.im + f * x.im } },
  lines: isNarrow() ? 4500 : 6500,
}

// Genus 2: y² = (x² − a²)(x² − 1)(x² − s²), as the plane sextic
// Y²Z⁴ = ∏(X − rᵢ Z). Branch points ±a, ±1, ±s; s → 0 pinches a cycle.
const A2 = 1.65
function sexticCoeffs(s: number): number[] {
  // (x² − A2²)(x² − 1)(x² − s²) = x⁶ + c4 x⁴ + c2 x² + c0
  const a = A2 * A2, b = 1, c = s * s
  return [-(a * b * c), 0, a * b + b * c + a * c, 0, -(a + b + c), 0, 1] // index = power of x
}
const GENUS2: Family = {
  degree: 6,
  monos: [[0, 2, 4], [0, 0, 6], [2, 0, 4], [4, 0, 2], [6, 0, 0]],
  coeffs: ([s]) => { const c = sexticCoeffs(s); return [1, -c[0], -c[2], -c[4], -c[6]] },
  branch: ([s]) => [-A2, -1, -s, s, 1, A2].map((r) => cx(r)),
  rhs: ([s]) => { const c = sexticCoeffs(s); return (x) => { const x2 = cmul(x, x); let acc = cx(c[6]); for (const k of [4, 2, 0]) { acc = cmul(acc, x2); acc.re += c[k] } return acc } },
  lines: isNarrow() ? 2200 : 3200,
}

// ── the pencil ──────────────────────────────────────────────────────────────
interface Pencil {
  fam: Family
  /** per line: p (6 doubles), q (6 doubles) */
  pq: Float64Array
  /** per line, per monomial: (d+1) complex coefficients in t */
  mono: Float64Array
  roots: Float64Array
  warm: boolean
  pts: Float64Array // per point: 6 doubles, unit-normalized homogeneous coords
}

function polyMulLinear(acc: Float64Array, deg: number, a: number[], b: number[]): void {
  // acc (degree deg) *= (a + b t), in place; a, b complex as [re, im]
  for (let k = deg + 1; k >= 0; k--) {
    const r0 = k <= deg ? acc[2 * k] : 0, i0 = k <= deg ? acc[2 * k + 1] : 0
    const r1 = k >= 1 ? acc[2 * k - 2] : 0, i1 = k >= 1 ? acc[2 * k - 1] : 0
    acc[2 * k] = r0 * a[0] - i0 * a[1] + r1 * b[0] - i1 * b[1]
    acc[2 * k + 1] = r0 * a[1] + i0 * a[0] + r1 * b[1] + i1 * b[0]
  }
}

function makePencil(fam: Family): Pencil {
  const N = fam.lines, d = fam.degree, M = fam.monos.length
  const pq = new Float64Array(N * 12)
  for (let i = 0; i < 12 * N; i++) pq[i] = gauss()
  const mono = new Float64Array(N * M * (d + 1) * 2)
  const tmp = new Float64Array(2 * (d + 2))
  for (let n = 0; n < N; n++) {
    const o = 12 * n
    const p = [[pq[o], pq[o + 1]], [pq[o + 2], pq[o + 3]], [pq[o + 4], pq[o + 5]]]
    const q = [[pq[o + 6], pq[o + 7]], [pq[o + 8], pq[o + 9]], [pq[o + 10], pq[o + 11]]]
    for (let m = 0; m < M; m++) {
      tmp.fill(0); tmp[0] = 1
      let deg = 0
      const e = fam.monos[m]
      for (let v = 0; v < 3; v++) for (let r = 0; r < e[v]; r++) { polyMulLinear(tmp, deg, p[v], q[v]); deg++ }
      mono.set(tmp.subarray(0, 2 * (d + 1)), (n * M + m) * (d + 1) * 2)
    }
  }
  return { fam, pq, mono, roots: new Float64Array(N * d * 2), warm: false, pts: new Float64Array(N * d * 6) }
}

/** Durand–Kerner on a degree-d polynomial c (2(d+1) doubles), roots in/out of r at offset ro. */
function dk(c: Float64Array, d: number, r: Float64Array, ro: number, iters: number): void {
  // monic
  const lr = c[2 * d], li = c[2 * d + 1], ln = lr * lr + li * li
  for (let k = 0; k <= d; k++) {
    const a = c[2 * k], b = c[2 * k + 1]
    c[2 * k] = (a * lr + b * li) / ln; c[2 * k + 1] = (b * lr - a * li) / ln
  }
  for (let it = 0; it < iters; it++) {
    let maxd = 0
    for (let k = 0; k < d; k++) {
      const zr = r[ro + 2 * k], zi = r[ro + 2 * k + 1]
      // p(z)
      let pr = 1, pi = 0
      for (let j = d - 1; j >= 0; j--) { const t = pr * zr - pi * zi + c[2 * j]; pi = pr * zi + pi * zr + c[2 * j + 1]; pr = t }
      // ∏ (z − z_j)
      let qr = 1, qi = 0
      for (let j = 0; j < d; j++) {
        if (j === k) continue
        const ar = zr - r[ro + 2 * j], ai = zi - r[ro + 2 * j + 1]
        const t = qr * ar - qi * ai; qi = qr * ai + qi * ar; qr = t
      }
      const qn = qr * qr + qi * qi
      if (qn < 1e-300) { r[ro + 2 * k] += 1e-6; continue }
      const dr = (pr * qr + pi * qi) / qn, di = (pi * qr - pr * qi) / qn
      r[ro + 2 * k] = zr - dr; r[ro + 2 * k + 1] = zi - di
      const m = dr * dr + di * di
      if (m > maxd) maxd = m
    }
    if (maxd < 1e-24) break
  }
}

function solvePencil(pc: Pencil, prm: number[]): void {
  const { fam, mono, roots, pq, pts } = pc
  const N = fam.lines, d = fam.degree, M = fam.monos.length
  const cf = fam.coeffs(prm)
  const c = new Float64Array(2 * (d + 1))
  for (let n = 0; n < N; n++) {
    c.fill(0)
    for (let m = 0; m < M; m++) {
      const base = (n * M + m) * (d + 1) * 2, w = cf[m]
      if (w === 0) continue
      for (let k = 0; k < 2 * (d + 1); k++) c[k] += w * mono[base + k]
    }
    const ro = n * d * 2
    if (!pc.warm) {
      let bound = 0
      const ln = Math.hypot(c[2 * d], c[2 * d + 1])
      for (let k = 0; k < d; k++) bound = Math.max(bound, Math.hypot(c[2 * k], c[2 * k + 1]) / ln)
      for (let k = 0; k < d; k++) {
        const th = (2 * Math.PI * (k + 0.5)) / d + 0.4
        roots[ro + 2 * k] = (1 + bound) * Math.cos(th); roots[ro + 2 * k + 1] = (1 + bound) * Math.sin(th)
      }
      dk(c, d, roots, ro, 300)
    } else {
      dk(c, d, roots, ro, 40)
    }
    const o = 12 * n
    for (let k = 0; k < d; k++) {
      const tr = roots[ro + 2 * k], ti = roots[ro + 2 * k + 1]
      const po = (n * d + k) * 6
      let s = 0
      for (let v = 0; v < 3; v++) {
        const pr = pq[o + 2 * v], pi = pq[o + 2 * v + 1], qr = pq[o + 6 + 2 * v], qi = pq[o + 7 + 2 * v]
        const xr = pr + tr * qr - ti * qi, xi = pi + tr * qi + ti * qr
        pts[po + 2 * v] = xr; pts[po + 2 * v + 1] = xi
        s += xr * xr + xi * xi
      }
      const inv = 1 / Math.sqrt(s || 1)
      for (let v = 0; v < 6; v++) pts[po + v] *= inv
    }
  }
  pc.warm = true
}

// ── scene ───────────────────────────────────────────────────────────────────
const stage = new Stage(LOOK, { fov: 32, drift: 0.35 })
const { scene, camera, controls } = stage

const SIDE = 2.4
const V = [
  new THREE.Vector3(-SIDE / 2, 0, SIDE / (2 * Math.sqrt(3))),
  new THREE.Vector3(SIDE / 2, 0, SIDE / (2 * Math.sqrt(3))),
  new THREE.Vector3(0, 0, -SIDE / Math.sqrt(3)),
]
const HEIGHT = 1.6 // h ∈ [−½, ½] is drawn at (h + ½)·HEIGHT, so the cloud floats over its shadow

// the triangle plate and its outline
{
  const g = new THREE.BufferGeometry().setFromPoints(V.map((v) => v.clone().setY(-0.004)))
  g.setIndex([0, 1, 2]); g.computeVertexNormals()
  const plate = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
    color: LOOK === 'dark' ? 0x2a2927 : 0xefeae1, roughness: 0.95, side: THREE.DoubleSide,
  }))
  scene.add(plate)
}
const lineMats: LineMaterial[] = []
function inkLine(color: string, width: number): Line2 {
  const m = new LineMaterial({ color: new THREE.Color(color), linewidth: width, worldUnits: false })
  m.resolution.set(window.innerWidth, window.innerHeight)
  lineMats.push(m)
  return new Line2(new LineGeometry(), m)
}
window.addEventListener('resize', () => lineMats.forEach((m) => m.resolution.set(window.innerWidth, window.innerHeight)))
{
  const outline = inkLine(P.secondary, 1.2)
  const pos: number[] = []
  for (const v of [...V, V[0]]) pos.push(v.x, 0, v.z)
  outline.geometry.setPositions(pos)
  scene.add(outline)
}

// cyclic two-ink colour path: steel blue → plum → coral and back, via cos θ
const LUT_N = 256
const LUT = new Float32Array(LUT_N * 3)
for (let i = 0; i < LUT_N; i++) {
  const u = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / LUT_N) // 0 … 1 … 0
  const L = (LOOK === 'dark' ? 0.6 : 0.5) + 0.18 * u
  const C = 0.18 + 0.02 * Math.sin(Math.PI * u)
  const h = 258 + 137 * u // 258 (blue) → 395 ≡ 35 (coral)
  const col = oklchColor(L, C, h % 360)
  LUT[3 * i] = col.r; LUT[3 * i + 1] = col.g; LUT[3 * i + 2] = col.b
}

const bgLinear = new THREE.Color(P.bg) // three converts the hex to linear working space

const sphereSprite = new THREE.ShaderMaterial({
  uniforms: { uSize: { value: 0.015 }, uPx: { value: 1 }, uBg: { value: bgLinear }, uFog: { value: new THREE.Vector2(4, 9) } },
  vertexShader: /* glsl */ `
    attribute vec3 color;
    uniform float uSize; uniform float uPx;
    varying vec3 vColor; varying float vDepth;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vColor = color; vDepth = -mv.z;
      gl_PointSize = max(1.5, uSize * uPx / -mv.z);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uBg; uniform vec2 uFog;
    varying vec3 vColor; varying float vDepth;
    void main() {
      vec2 d = gl_PointCoord * 2.0 - 1.0; d.y = -d.y;
      float r2 = dot(d, d);
      if (r2 > 1.0) discard;
      vec3 n = vec3(d, sqrt(1.0 - r2));
      vec3 L = normalize(vec3(-0.45, 0.6, 0.65));
      float diff = 0.5 + 0.55 * max(dot(n, L), 0.0);
      float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 28.0) * 0.28;
      vec3 col = vColor * diff + spec;
      col *= mix(1.0, 0.78, smoothstep(0.55, 1.0, r2));
      col = mix(col, uBg, 0.32 * smoothstep(uFog.x, uFog.y, vDepth));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})
const shadowSprite = new THREE.ShaderMaterial({
  uniforms: { uSize: { value: 0.011 }, uPx: { value: 1 }, uBg: { value: bgLinear }, uMix: { value: LOOK === 'dark' ? 0.45 : 0.42 }, uAlpha: { value: 1 } },
  transparent: true,
  depthWrite: false,
  vertexShader: /* glsl */ `
    attribute vec3 color;
    uniform float uSize; uniform float uPx;
    varying vec3 vColor;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vColor = color;
      gl_PointSize = max(1.0, uSize * uPx / -mv.z);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uBg; uniform float uMix; uniform float uAlpha;
    varying vec3 vColor;
    void main() {
      vec2 d = gl_PointCoord * 2.0 - 1.0;
      float r2 = dot(d, d);
      if (r2 > 1.0) discard;
      gl_FragColor = vec4(mix(vColor, uBg, uMix), uAlpha * 0.9 * (1.0 - smoothstep(0.6, 1.0, r2)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})
function syncPx(): void {
  const px = stage.renderer.getDrawingBufferSize(new THREE.Vector2()).y / (2 * Math.tan((camera.fov * Math.PI) / 360))
  sphereSprite.uniforms.uPx.value = px
  shadowSprite.uniforms.uPx.value = px
}
syncPx()
window.addEventListener('resize', syncPx)

let cloud: THREE.Points | null = null
let shadow: THREE.Points | null = null

// vanishing cycle
const cycle = inkLine(P.ink, 2.6)
scene.add(cycle)
let cyclePts: Float64Array = new Float64Array(0)

// ── state ───────────────────────────────────────────────────────────────────
type Mode = 0 | 1
let mode: Mode = 0
const params: number[][] = [[-1, 0.2], [0.35]]
const FAMS = [ELLIPTIC, GENUS2]
const pencils: (Pencil | null)[] = [null, null]
let pencil: Pencil

function buildBuffers(): void {
  const n = pencil.pts.length / 6
  for (const obj of [cloud, shadow]) if (obj) { scene.remove(obj); obj.geometry.dispose() }
  const pos = new THREE.BufferAttribute(new Float32Array(3 * n), 3)
  const sh = new THREE.BufferAttribute(new Float32Array(3 * n), 3)
  const col = new THREE.BufferAttribute(new Float32Array(3 * n), 3)
  const g1 = new THREE.BufferGeometry(); g1.setAttribute('position', pos); g1.setAttribute('color', col)
  const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', sh); g2.setAttribute('color', col)
  cloud = new THREE.Points(g1, sphereSprite); cloud.frustumCulled = false
  shadow = new THREE.Points(g2, shadowSprite); shadow.frustumCulled = false
  scene.add(shadow, cloud)
}

function resolve(): void {
  solvePencil(pencil, params[mode])
  // vanishing cycle: lift the segment between the two closest branch points
  const fam = FAMS[mode], prm = params[mode]
  const br = fam.branch(prm)
  let bi = 0, bj = 1, best = Infinity
  for (let i = 0; i < br.length; i++) for (let j = i + 1; j < br.length; j++) {
    const dd = Math.hypot(br[i].re - br[j].re, br[i].im - br[j].im)
    if (dd < best) { best = dd; bi = i; bj = j }
  }
  const loop = liftSegmentLoop(br[bi], br[bj], fam.rhs(prm), 220)
  cyclePts = new Float64Array(loop.length * 6 + 6)
  loop.forEach(({ x, y }, i) => {
    const s = Math.sqrt(x.re * x.re + x.im * x.im + y.re * y.re + y.im * y.im + 1)
    cyclePts.set([x.re / s, x.im / s, y.re / s, y.im / s, 1 / s, 0], 6 * i)
  })
  cyclePts.copyWithin(6 * loop.length, 0, 6)
  updateReadout()
}

function setMode(m: Mode): void {
  mode = m
  if (!pencils[m]) pencils[m] = makePencil(FAMS[m])
  pencil = pencils[m]!
  buildBuffers()
  resolve()
  sliderRow.forEach((el, i) => { el.style.display = (i < 2) === (m === 0) ? 'flex' : 'none' })
}

// ── rotation and projection ─────────────────────────────────────────────────
const SPEEDS: U3RotationSpeeds = { xy: 0.11, yz: -0.07, zx: 0.05, cxy: -0.09, cyz: 0.13, czx: 0.06 }
let phase = 4.0
let lift = 1, liftTarget = 1
const U = new Float64Array(18)

function project(src: Float64Array, o: number, out: THREE.Vector3): number {
  // returns colour angle (0..1); writes position with current lift
  const w = [0, 0, 0, 0, 0, 0]
  for (let r = 0; r < 3; r++) {
    let re = 0, im = 0
    for (let c = 0; c < 3; c++) {
      const ur = U[6 * r + 2 * c], ui = U[6 * r + 2 * c + 1], xr = src[o + 2 * c], xi = src[o + 2 * c + 1]
      re += ur * xr - ui * xi; im += ur * xi + ui * xr
    }
    w[2 * r] = re; w[2 * r + 1] = im
  }
  const a = w[0] * w[0] + w[1] * w[1], b = w[2] * w[2] + w[3] * w[3], c = w[4] * w[4] + w[5] * w[5]
  const s = a + b + c || 1
  const h = (w[3] * w[0] - w[2] * w[1]) / s // Im(Y X̄)/|w|²
  out.set((a * V[0].x + b * V[1].x + c * V[2].x) / s, (h + 0.5) * HEIGHT * lift, (a * V[0].z + b * V[1].z + c * V[2].z) / s)
  const ang = Math.atan2(w[5] * w[0] - w[4] * w[1], w[4] * w[0] + w[5] * w[1]) // arg(Z X̄)
  return ang / (2 * Math.PI) + 0.5
}

const tmpV = new THREE.Vector3()
function reproject(): void {
  const g = composeU3Rotation(phase, SPEEDS)
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { U[6 * r + 2 * c] = g[r][c].re; U[6 * r + 2 * c + 1] = g[r][c].im }
  if (!cloud || !shadow) return
  const pos = cloud.geometry.getAttribute('position') as THREE.BufferAttribute
  const sh = shadow.geometry.getAttribute('position') as THREE.BufferAttribute
  const col = cloud.geometry.getAttribute('color') as THREE.BufferAttribute
  const pa = pos.array as Float32Array, sa = sh.array as Float32Array, ca = col.array as Float32Array
  const n = pencil.pts.length / 6
  for (let i = 0; i < n; i++) {
    const t = project(pencil.pts, 6 * i, tmpV)
    pa[3 * i] = tmpV.x; pa[3 * i + 1] = tmpV.y; pa[3 * i + 2] = tmpV.z
    sa[3 * i] = tmpV.x; sa[3 * i + 1] = 0.0015; sa[3 * i + 2] = tmpV.z
    const li = Math.floor(t * LUT_N) % LUT_N
    ca[3 * i] = LUT[3 * li]; ca[3 * i + 1] = LUT[3 * li + 1]; ca[3 * i + 2] = LUT[3 * li + 2]
  }
  pos.needsUpdate = sh.needsUpdate = col.needsUpdate = true
  const cp: number[] = []
  for (let i = 0; i < cyclePts.length / 6; i++) { project(cyclePts, 6 * i, tmpV); cp.push(tmpV.x, tmpV.y + 0.004, tmpV.z) }
  if (cp.length >= 6) {
    cycle.geometry.dispose()
    const lg = new LineGeometry(); lg.setPositions(cp)
    cycle.geometry = lg
    cycle.computeLineDistances()
  }
}

// ── UI ──────────────────────────────────────────────────────────────────────
const bar = addBar()
addChips(bar, ['Elliptic', 'Genus 2'], 0, (i) => { setMode(i as Mode); syncSliders() })
addSep(bar)
const rows: HTMLElement[] = []
const fR = addRange(bar, 'f', -2, 1, 0.01, params[0][0], (v) => { params[0][0] = v; userTouch() })
rows.push(fR.parentElement!)
const gR = addRange(bar, 'g', -1, 1, 0.005, params[0][1], (v) => { params[0][1] = v; userTouch() })
rows.push(gR.parentElement!)
const sR = addRange(bar, 's', 0, 0.8, 0.005, params[1][0], (v) => { params[1][0] = v; userTouch() })
rows.push(sR.parentElement!)
const sliderRow = rows
for (const r of rows) (r.querySelector('input') as HTMLInputElement).style.width = isNarrow() ? '90px' : '120px'
let playing = true
const setPlay = addPlay(bar, true, (p) => { playing = p; if (p) playT = startPlayT() })
addSep(bar)
const readout = document.createElement('span')
readout.className = 'g-readout'
readout.style.minWidth = '13em'; readout.style.whiteSpace = 'nowrap'
bar.appendChild(readout)
addSep(bar)
let lifted = true
addChips(bar, ['Lifted', 'Flat'], 0, (i) => { lifted = i === 0; liftTarget = lifted ? 1 : 0; tweenCamera(lifted ? 1.05 : 0.12) })

function syncSliders(): void {
  fR.value = String(params[0][0]); gR.value = String(params[0][1]); sR.value = String(params[1][0])
}
// The readout is the curve's own equation, with the current numbers in it.
const num = (x: number): string => Math.abs(x).toFixed(2)
const signed = (x: number, term: string): string => (Math.abs(x) < 0.005 ? '' : ` ${x < 0 ? '−' : '+'} ${num(x)}${term}`)
function updateReadout(): void {
  if (mode === 0) {
    const [f, g] = params[0]
    readout.textContent = `y² = x³${signed(f, 'x')}${signed(g, '')}`
  } else {
    const s = params[1][0]
    readout.textContent = `y² = (x² − ${num(A2 * A2)})(x² − 1)(x² − ${(s * s).toFixed(3)})`
  }
}

let dirty = true
function userTouch(): void {
  if (playing) { playing = false; setPlay(false) }
  dirty = true
}

// Degeneration loop. Elliptic: f = −1, g swings between 0 (square lattice) and
// 2/√27, where Δ = 4 − 27g² vanishes. Genus 2: s swings between 0.55 and 0.
const GSTAR = 2 / Math.sqrt(27)
const PERIOD = 16
let playT = 0
function startPlayT(): number {
  // resume from the current parameter where possible
  if (mode === 0) { params[0][0] = -1; return (PERIOD / Math.PI) * Math.asin(Math.sqrt(Math.min(1, Math.max(0, params[0][1] / GSTAR)))) }
  return (PERIOD / Math.PI) * Math.asin(Math.sqrt(Math.min(1, Math.max(0, 1 - params[1][0] / 0.55))))
}
playT = startPlayT()

// camera polar tween for flat/lifted
let polarTarget: number | null = null
function tweenCamera(polar: number): void { polarTarget = polar }

setMode(0)
const dist = isNarrow() ? 10.5 : 5.9
camera.position.setFromSphericalCoords(dist, 1.05, 0.5).add(new THREE.Vector3(0, 0.5, 0))
controls.target.set(0, 0.5, 0)
controls.minDistance = 2.5
controls.maxDistance = 14
controls.addEventListener('start', () => { polarTarget = null })

stage.onFrame((_t, dt) => {
  phase += dt
  if (playing) {
    playT += dt
    const u = Math.sin((Math.PI * playT) / PERIOD) ** 2
    if (mode === 0) params[0][1] = GSTAR * u
    else params[1][0] = 0.55 * (1 - u)
    syncSliders()
    dirty = true
  }
  if (dirty) { resolve(); dirty = false }
  lift += (liftTarget - lift) * Math.min(1, dt * 4)
  if (polarTarget !== null) {
    const sph = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    sph.phi += (polarTarget - sph.phi) * Math.min(1, dt * 3)
    camera.position.setFromSpherical(sph).add(controls.target)
    if (Math.abs(polarTarget - sph.phi) < 1e-3) polarTarget = null
  }
  shadowSprite.uniforms.uAlpha.value = Math.min(1, lift * 1.4)
  const cd = camera.position.distanceTo(controls.target)
  ;(sphereSprite.uniforms.uFog.value as THREE.Vector2).set(cd - 1.2, cd + 2.5)
  reproject()
})
stage.start()

// test hook for stills
;(window as unknown as Record<string, unknown>).__toric = { params, setMode, stage, get playing() { return playing }, set playing(v: boolean) { playing = v } }
