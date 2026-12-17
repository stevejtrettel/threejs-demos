/**
 * gauss-link-map — the Gauss map of a link, and the integer it carries.
 *
 * Gallery rebuild of the Gauss linking number series (sjtSite notes 2026,
 * gauss-linking-number-i … iv: torus-to-sphere, linking-jump, link-homotopy).
 *
 * Three views of one map. On the left, two closed curves K and L. In the
 * middle, their configuration torus S¹ × S¹ of pairs (s, t), coloured by
 * Gauss' integrand, which is the Jacobian of the map up to a positive factor:
 * rose where the map preserves orientation, steel blue where it reverses it.
 * On the right, S², shaded by how many sheets of the torus lie over each
 * direction: the number of pairs (s, t) with (K(s) − L(t))/‖K(s) − L(t)‖
 * pointing that way. The hue is the net count, each sheet +1 or −1 by
 * orientation, which is the degree, the same at every regular value, and that
 * is the linking number; the depth of the shade is the sheet count, which
 * changes by two across a fold curve (drawn, the image of the zero set of
 * Gauss' integrand) as a pair of opposite sheets appears or vanishes.
 *
 * The coverage is computed, not drawn: the torus is triangulated, each
 * triangle carried to S² (a flat triangle seen from the centre is exactly a
 * geodesic triangle), and the triangles are added into a cube map, one
 * channel per orientation.
 *
 * The sphere view shares the link view's camera orientation, so the probe's
 * chord from L(t) to K(s) on the left is parallel to its point on the right.
 *
 * The slider pushes one component through the other. Everything deforms
 * continuously, but the net count can only change when the curves meet,
 * which is the one moment the map is undefined.
 *
 * Query: ?link=hopf|trefoil|whitehead, ?u=0..1, ?play=0, ?look=dark.
 */
import * as THREE from 'three'

import {
  Stage, addBar, addChips, addPlay, addRange, addSep, installHouseStyle, isNarrow, lookFromUrl, oklchColor, palette,
} from '../_gallery/house'
import { FAMILIES, TAU, type Config, type Family, type V3 } from './links'

const LOOK = lookFromUrl()
const P = palette(LOOK)
const DARK = LOOK === 'dark'
installHouseStyle(LOOK)

const q = new URLSearchParams(location.search)

// ── inks ────────────────────────────────────────────────────────────────────
const INK = {
  pos: oklchColor(DARK ? 0.66 : 0.6, 0.17, 12),      // rose: orientation kept
  neg: oklchColor(DARK ? 0.64 : 0.55, 0.15, 250),    // steel blue: reversed
  K: oklchColor(DARK ? 0.74 : 0.7, 0.15, 75),        // ochre
  L: oklchColor(DARK ? 0.62 : 0.5, 0.11, 165),       // deep green
  zero: oklchColor(DARK ? 0.36 : 0.9, 0.012, 80),    // a shade off the paper
  probe: new THREE.Color(DARK ? 0xe8e4dc : 0x2c2c2c),
}

// ── stage: one renderer, three viewports, separated by layers ───────────────
const stage = new Stage(LOOK, { fov: 32, drift: 0.5 })
const { renderer, scene } = stage
const linkCam = stage.camera
const sphereCam = new THREE.PerspectiveCamera(32, 1, 0.1, 50)
const torusCam = new THREE.PerspectiveCamera(32, 1, 0.1, 50)
const LAYER = { link: 1, torus: 2, sphere: 3 }
linkCam.layers.set(LAYER.link)
torusCam.layers.set(LAYER.torus)
sphereCam.layers.set(LAYER.sphere)
scene.traverse((o) => { if ((o as THREE.Light).isLight) o.layers.enableAll() })
const onLayer = <T extends THREE.Object3D>(o: T, layer: number): T => { o.traverse((c) => c.layers.set(layer)); return o }

const glossy = (color: THREE.Color, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.25, ...extra })

// ── sampling ────────────────────────────────────────────────────────────────
const NC = 360               // curve samples for tubes
const NG = 192               // torus grid for the map
let fam: Family = FAMILIES.find((f) => f.key === q.get('link')) ?? FAMILIES[0]
let u = Math.min(1, Math.max(0, parseFloat(q.get('u') ?? '0.3')))
let cfg: Config = fam.at(u)

const Ks = new Float64Array(NG * 3), Ls = new Float64Array(NG * 3)
const Kd = new Float64Array(NG * 3), Ld = new Float64Array(NG * 3)
function sampleGrid() {
  for (let i = 0; i < NG; i++) {
    const x = (TAU * i) / NG
    Ks.set(cfg.K(x), 3 * i); Kd.set(cfg.Kp(x), 3 * i)
    Ls.set(cfg.L(x), 3 * i); Ld.set(cfg.Lp(x), 3 * i)
  }
}

// ── the link ────────────────────────────────────────────────────────────────
const linkGroup = new THREE.Group()
scene.add(linkGroup)
const matK = glossy(INK.K), matL = glossy(INK.L)
let tubeK: THREE.Mesh | null = null, tubeL: THREE.Mesh | null = null
let tubeR = 0.05

function tube(f: (s: number) => V3, mat: THREE.Material): THREE.Mesh {
  const pts = Array.from({ length: NC }, (_, i) => new THREE.Vector3(...f((TAU * i) / NC)))
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal')
  return onLayer(new THREE.Mesh(new THREE.TubeGeometry(curve, NC, tubeR, 14, true), mat), LAYER.link)
}

// the probe: a chord from L(t) to K(s)
const probeMat = new THREE.MeshStandardMaterial({ color: INK.probe, roughness: 0.6 })
const chord = onLayer(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10), probeMat), LAYER.link)
const endK = onLayer(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), probeMat), LAYER.link)
const endL = onLayer(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), probeMat), LAYER.link)
linkGroup.add(chord, endK, endL)

// the meeting: a soft ball swells around the closest pair as the curves close
const meetMat = new THREE.MeshStandardMaterial({ color: oklchColor(0.6, 0.12, 300), transparent: true, opacity: 0.3, roughness: 0.5, depthWrite: false })
const meet = onLayer(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), meetMat), LAYER.link)
linkGroup.add(meet)

// ── the torus S¹ × S¹ ───────────────────────────────────────────────────────
const TR = 1, Tr = 0.45
const torusGeo = new THREE.BufferGeometry()
{
  const n = NG + 1
  const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3)
  const idx: number[] = []
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const s = (TAU * i) / NG, t = (TAU * j) / NG
    const k = 3 * (i * n + j)
    pos[k] = (TR + Tr * Math.cos(t)) * Math.cos(s)
    pos[k + 1] = (TR + Tr * Math.cos(t)) * Math.sin(s)
    pos[k + 2] = Tr * Math.sin(t)
  }
  for (let i = 0; i < NG; i++) for (let j = 0; j < NG; j++) {
    const a = i * n + j, b = (i + 1) * n + j, c = (i + 1) * n + j + 1, d = i * n + j + 1
    idx.push(a, b, d, b, c, d)
  }
  torusGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  torusGeo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  torusGeo.setIndex(idx)
  torusGeo.computeVertexNormals()
}
const torusGroup = new THREE.Group()
const torusMesh = onLayer(new THREE.Mesh(torusGeo, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.3 })), LAYER.torus)
torusGroup.add(torusMesh)
// hairline coordinate circles, s and t every 1/12 turn
{
  const pts: number[] = []
  const at = (s: number, t: number, lift = 1.004) => [
    (TR + Tr * lift * Math.cos(t)) * Math.cos(s), (TR + Tr * lift * Math.cos(t)) * Math.sin(s), Tr * lift * Math.sin(t)]
  const M = 96
  for (let k = 0; k < 12; k++) {
    const c = (TAU * k) / 12
    for (let m = 0; m < M; m++) {
      const a = (TAU * m) / M, b = (TAU * (m + 1)) / M
      pts.push(...at(c, a), ...at(c, b), ...at(a, c), ...at(b, c))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: DARK ? 0xffffff : 0x1c1e24, transparent: true, opacity: DARK ? 0.12 : 0.13 }))
  torusGroup.add(onLayer(lines, LAYER.torus))
}
const torusProbe = onLayer(new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 14), probeMat), LAYER.torus)
torusGroup.add(torusProbe)
torusGroup.rotation.x = 0
scene.add(torusGroup)

let gScale = 1
function integrandAt(i: number, j: number): number {
  const k = 3 * i, l = 3 * j
  const dx = Ls[l] - Ks[k], dy = Ls[l + 1] - Ks[k + 1], dz = Ls[l + 2] - Ks[k + 2]
  const cx = Kd[k + 1] * Ld[l + 2] - Kd[k + 2] * Ld[l + 1]
  const cy = Kd[k + 2] * Ld[l] - Kd[k] * Ld[l + 2]
  const cz = Kd[k] * Ld[l + 1] - Kd[k + 1] * Ld[l]
  const r = Math.hypot(dx, dy, dz)
  return (dx * cx + dy * cy + dz * cz) / (r * r * r)
}
/** Fixed per link from its opening state, so a growing spike is seen to grow. */
function fitScale() {
  const vals: number[] = []
  for (let i = 0; i < NG; i += 2) for (let j = 0; j < NG; j += 2) vals.push(Math.abs(integrandAt(i, j)))
  vals.sort((a, b) => a - b)
  gScale = vals[Math.floor(vals.length * 0.5)] || 1
}
const tmpC = new THREE.Color()
function colourTorus() {
  const col = torusGeo.getAttribute('color') as THREE.BufferAttribute
  const n = NG + 1
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const g = integrandAt(i % NG, j % NG) / gScale
    const w = 1 - Math.exp(-2.5 * Math.abs(g))
    tmpC.copy(INK.zero).lerp(g >= 0 ? INK.pos : INK.neg, w)
    col.setXYZ(i * n + j, tmpC.r, tmpC.g, tmpC.b)
  }
  col.needsUpdate = true
}

// ── signed coverage of S², accumulated in a cube map ────────────────────────
// Each triangle of the torus grid, carried to S², adds 1/32 to the red channel
// (orientation kept) or the green channel (reversed) of every texel it covers.
const covRT = new THREE.WebGLCubeRenderTarget(512, { type: THREE.UnsignedByteType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
const covCam = new THREE.CubeCamera(0.001, 10, covRT)
const covScene = new THREE.Scene()
const NT = NG * NG * 2
const covPos = new Float32Array(NT * 9)
const covSgn = new Float32Array(NT * 3)
const covGeo = new THREE.BufferGeometry()
covGeo.setAttribute('position', new THREE.BufferAttribute(covPos, 3))
covGeo.setAttribute('sgn', new THREE.BufferAttribute(covSgn, 1))
const covMesh = new THREE.Mesh(covGeo, new THREE.ShaderMaterial({
  vertexShader: 'attribute float sgn; varying float vS; void main(){ vS = sgn; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying float vS; void main(){ gl_FragColor = vS > 0.0 ? vec4(8.0/255.0, 0.0, 0.0, 1.0) : vec4(0.0, 8.0/255.0, 0.0, 1.0); }',
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  depthTest: false, depthWrite: false, side: THREE.DoubleSide,
}))
covMesh.frustumCulled = false
covScene.add(covMesh)
const Fdir = new Float32Array(NG * NG * 3)
let minSep = Infinity, minI = 0, minJ = 0

function computeMap() {
  minSep = Infinity
  for (let i = 0; i < NG; i++) for (let j = 0; j < NG; j++) {
    const k = 3 * i, l = 3 * j
    const dx = Ks[k] - Ls[l], dy = Ks[k + 1] - Ls[l + 1], dz = Ks[k + 2] - Ls[l + 2]
    const r = Math.hypot(dx, dy, dz)
    if (r < minSep) { minSep = r; minI = i; minJ = j }
    const m = 3 * (i * NG + j)
    Fdir[m] = dx / r; Fdir[m + 1] = dy / r; Fdir[m + 2] = dz / r
  }
  let p = 0, sg = 0
  const put = (i: number, j: number) => {
    const m = 3 * ((i % NG) * NG + (j % NG))
    covPos[p++] = Fdir[m]; covPos[p++] = Fdir[m + 1]; covPos[p++] = Fdir[m + 2]
  }
  const orient = (base: number) => {
    // sign of det[b − a, c − a, a]: positive when the triangle, in the (s, t)
    // orientation, runs anticlockwise seen from outside S² (checked in node to
    // agree with the sign of Gauss' integrand)
    const ax = covPos[base], ay = covPos[base + 1], az = covPos[base + 2]
    const ux = covPos[base + 3] - ax, uy = covPos[base + 4] - ay, uz = covPos[base + 5] - az
    const vx = covPos[base + 6] - ax, vy = covPos[base + 7] - ay, vz = covPos[base + 8] - az
    const s = (uy * vz - uz * vy) * ax + (uz * vx - ux * vz) * ay + (ux * vy - uy * vx) * az
    const v = s >= 0 ? 1 : -1
    covSgn[sg++] = v; covSgn[sg++] = v; covSgn[sg++] = v
  }
  for (let i = 0; i < NG; i++) for (let j = 0; j < NG; j++) {
    let base = p; put(i, j); put(i + 1, j); put(i, j + 1); orient(base)
    base = p; put(i + 1, j); put(i + 1, j + 1); put(i, j + 1); orient(base)
  }
  covGeo.getAttribute('position').needsUpdate = true
  covGeo.getAttribute('sgn').needsUpdate = true
}
const clearTmp = new THREE.Color()
function renderCoverage() {
  renderer.getClearColor(clearTmp)
  const a = renderer.getClearAlpha()
  renderer.setClearColor(0x000000, 0)
  const tm = renderer.toneMapping
  renderer.toneMapping = THREE.NoToneMapping
  covCam.update(renderer, covScene)
  renderer.toneMapping = tm
  renderer.setClearColor(clearTmp, a)
}

// ── the sphere ──────────────────────────────────────────────────────────────
const sphereGroup = new THREE.Group()
scene.add(sphereGroup)
const sphereMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.3 })
const covUniforms = {
  covMap: { value: covRT.texture },
  inkPos: { value: INK.pos }, inkNeg: { value: INK.neg }, inkZero: { value: INK.zero },
  inkMid: { value: oklchColor(DARK ? 0.6 : 0.55, 0.09, 320) },  // plum: sheets that cancel to zero
}
sphereMat.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, covUniforms)
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vDir;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDir = position;')
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vDir;
      uniform samplerCube covMap;
      uniform vec3 inkPos, inkNeg, inkZero, inkMid;`)
    .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
      vec3 dir = normalize(vDir);
      vec4 cv = textureCube(covMap, dir);
      float np = cv.r * 255.0 / 8.0, nn = cv.g * 255.0 / 8.0;
      float net = np - nn;
      float sheets = np + nn;
      // hue: the net count (the degree); depth: how many sheets lie over this direction
      vec3 hue = inkMid;
      hue = mix(hue, inkPos, clamp(net, 0.0, 1.0));
      hue = mix(hue, inkNeg, clamp(-net, 0.0, 1.0));
      float depth = 1.0 - exp(-0.55 * sheets);
      vec3 c = mix(inkZero, hue, depth);
      c *= 1.0 - 0.1 * clamp(sheets - 3.0, 0.0, 4.0);
      vec4 diffuseColor = vec4( c, opacity );`)
}
const sphere = onLayer(new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), sphereMat), LAYER.sphere)
sphereGroup.add(sphere)
{
  // a faint equator and two meridians, the world axes the link lives in
  const pts: number[] = []
  const M = 128, rr = 1.003
  for (let m = 0; m < M; m++) {
    const a = (TAU * m) / M, b = (TAU * (m + 1)) / M
    pts.push(rr * Math.cos(a), rr * Math.sin(a), 0, rr * Math.cos(b), rr * Math.sin(b), 0)
    pts.push(rr * Math.cos(a), 0, rr * Math.sin(a), rr * Math.cos(b), 0, rr * Math.sin(b))
    pts.push(0, rr * Math.cos(a), rr * Math.sin(a), 0, rr * Math.cos(b), rr * Math.sin(b))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  sphereGroup.add(onLayer(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: DARK ? 0xffffff : 0x1c1e24, transparent: true, opacity: 0.12 })), LAYER.sphere))
}
// fold curves: the zero set of Gauss' integrand on the torus, carried to S²
const foldGeo = new THREE.BufferGeometry()
const foldLines = onLayer(new THREE.LineSegments(foldGeo, new THREE.LineBasicMaterial({ color: DARK ? 0xf0ece4 : 0x24262c, transparent: true, opacity: DARK ? 0.75 : 0.7 })), LAYER.sphere)
foldLines.frustumCulled = false
sphereGroup.add(foldLines)
const Gint = new Float64Array(NG * NG)
function computeFolds() {
  for (let i = 0; i < NG; i++) for (let j = 0; j < NG; j++) Gint[i * NG + j] = integrandAt(i, j)
  const out: number[] = []
  const g = (i: number, j: number) => Gint[(i % NG) * NG + (j % NG)]
  const pt = (i0: number, j0: number, i1: number, j1: number, acc: number[]) => {
    const a = g(i0, j0), b = g(i1, j1)
    const t = a / (a - b)
    const m0 = 3 * ((i0 % NG) * NG + (j0 % NG)), m1 = 3 * ((i1 % NG) * NG + (j1 % NG))
    const x = Fdir[m0] + t * (Fdir[m1] - Fdir[m0]), y = Fdir[m0 + 1] + t * (Fdir[m1 + 1] - Fdir[m0 + 1]), z = Fdir[m0 + 2] + t * (Fdir[m1 + 2] - Fdir[m0 + 2])
    const r = 1.004 / Math.hypot(x, y, z)
    acc.push(x * r, y * r, z * r)
  }
  const cross: number[] = []
  for (let i = 0; i < NG; i++) for (let j = 0; j < NG; j++) {
    cross.length = 0
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]
    for (let e = 0; e < 4; e++) {
      const [i0, j0] = c[e], [i1, j1] = c[(e + 1) % 4]
      if ((g(i0, j0) > 0) !== (g(i1, j1) > 0)) pt(i0, j0, i1, j1, cross)
    }
    if (cross.length >= 6) out.push(...cross.slice(0, 6))
    if (cross.length === 12) out.push(...cross.slice(6, 12))
  }
  foldGeo.setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
}
const sphereProbe = onLayer(new THREE.Mesh(new THREE.SphereGeometry(0.045, 20, 14), probeMat), LAYER.sphere)
sphereGroup.add(sphereProbe)

// ── framing ─────────────────────────────────────────────────────────────────
const linkCenter = new THREE.Vector3()
let linkRadius = 2
function frameLink() {
  // a bounding sphere over the whole family, so the view holds still as u moves
  const box = new THREE.Box3()
  for (const uu of [0, 0.25, 0.5, 0.75, 1]) {
    const c = fam.at(uu)
    for (let i = 0; i < 64; i++) {
      box.expandByPoint(new THREE.Vector3(...c.K((TAU * i) / 64)))
      box.expandByPoint(new THREE.Vector3(...c.L((TAU * i) / 64)))
    }
  }
  const bs = box.getBoundingSphere(new THREE.Sphere())
  linkCenter.copy(bs.center)
  linkRadius = bs.radius
  tubeR = 0.022 * linkRadius
  const dir = linkCam.position.clone().sub(stage.controls.target)
  if (dir.lengthSq() < 1e-6) dir.set(-0.55, 0.5, 0.67)
  dir.normalize()
  stage.controls.target.copy(linkCenter)
  linkCam.position.copy(linkCenter).addScaledVector(dir, linkDistance())
  stage.controls.update()
}
let panelAspect = 1
const linkDistance = () => {
  const half = THREE.MathUtils.degToRad(linkCam.fov / 2)
  const fit = Math.min(Math.tan(half), Math.tan(half) * panelAspect)
  return (linkRadius * 0.8) / Math.sin(Math.atan(fit))
}

// ── update ──────────────────────────────────────────────────────────────────
const readout = document.createElement('span')
readout.className = 'g-readout'
readout.style.minWidth = '15ch'

function linkNumberFromSamples(): number {
  // the midpoint rule on the shared grid, refined when the curves are close
  let sum = 0
  for (let i = 0; i < NG; i++) for (let j = 0; j < NG; j++) sum += integrandAt(i, j)
  const h = TAU / NG
  return (sum * h * h) / (4 * Math.PI)
}
function linkNumberFine(N: number): number {
  const h = TAU / N
  const K: V3[] = [], Kp: V3[] = [], L: V3[] = [], Lp: V3[] = []
  for (let i = 0; i < N; i++) { const x = (i + 0.5) * h; K.push(cfg.K(x)); Kp.push(cfg.Kp(x)); L.push(cfg.L(x)); Lp.push(cfg.Lp(x)) }
  let sum = 0
  for (let i = 0; i < N; i++) {
    const a = K[i], da = Kp[i]
    for (let j = 0; j < N; j++) {
      const b = L[j], db = Lp[j]
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
      const r = Math.hypot(dx, dy, dz)
      sum += (dx * (da[1] * db[2] - da[2] * db[1]) + dy * (da[2] * db[0] - da[0] * db[2]) + dz * (da[0] * db[1] - da[1] * db[0])) / (r * r * r)
    }
  }
  return (sum * h * h) / (4 * Math.PI)
}

function rebuild() {
  cfg = fam.at(u)
  sampleGrid()
  if (tubeK) { linkGroup.remove(tubeK, tubeL!); tubeK.geometry.dispose(); tubeL!.geometry.dispose() }
  tubeK = tube(cfg.K, matK); tubeL = tube(cfg.L, matL)
  linkGroup.add(tubeK, tubeL)
  colourTorus()
  computeMap()
  computeFolds()
  renderCoverage()

  // the meeting marker, sized by the true gap
  const sep = minSep
  const close = Math.max(0, 1 - sep / (0.25 * linkRadius / 2.5))
  meet.visible = close > 0.02
  if (meet.visible) {
    const a = new THREE.Vector3(Ks[3 * minI], Ks[3 * minI + 1], Ks[3 * minI + 2])
    const b = new THREE.Vector3(Ls[3 * minJ], Ls[3 * minJ + 1], Ls[3 * minJ + 2])
    meet.position.copy(a).add(b).multiplyScalar(0.5)
    meet.scale.setScalar(tubeR * (2.5 + 4 * close))
    meetMat.opacity = 0.12 + 0.3 * close
  }

  // Link(K, L): undefined where the curves meet; elsewhere Gauss' integral,
  // on a grid fine enough for the current gap
  if (sep < 0.012 * linkRadius) {
    readout.textContent = 'the curves meet'
  } else {
    const N = Math.min(900, Math.max(NG, Math.ceil(14 / sep)))
    const v = N === NG ? linkNumberFromSamples() : linkNumberFine(N)
    const shown = Math.abs(v) < 0.0005 ? 0 : v
    readout.textContent = `Link(K, L) = ${shown.toFixed(3).replace('-', '−')}`
  }
}

// ── controls ────────────────────────────────────────────────────────────────
let playing = q.get('play') !== '0'
const bar = addBar()
addChips(bar, FAMILIES.map((f) => (isNarrow() && f.key === 'trefoil' ? 'Trefoil + circle' : f.key === 'trefoil' ? 'Trefoil and circle' : f.name)), FAMILIES.indexOf(fam), (i) => {
  fam = FAMILIES[i]
  sampleGridFor0()
  frameLink()
  rebuild()
})
addSep(bar)
const setPlay = addPlay(bar, playing, (p) => { playing = p })
const range = addRange(bar, 'push', 0, 1, 0.001, u, (v) => { u = v; playing = false; setPlay(false); rebuild() })
addSep(bar)
bar.appendChild(readout)

function sampleGridFor0() {
  cfg = fam.at(0)
  sampleGrid()
  fitScale()
}

// panel captions
const captions = ['K and L', 'pairs (s, t) on S¹ × S¹', 'directions on S²'].map((text) => {
  const el = document.createElement('div')
  el.textContent = text
  el.style.cssText = `position:fixed;font:italic 16px/1.2 'EB Garamond',Georgia,serif;color:${P.secondary};pointer-events:none;transform:translateX(-50%);white-space:nowrap`
  document.body.appendChild(el)
  return el
})

// ── layout ──────────────────────────────────────────────────────────────────
interface Rect { x: number; y: number; w: number; h: number } // CSS px, top-left origin
function layout(): Rect[] {
  const W = window.innerWidth, H = window.innerHeight
  if (W >= 760) {
    const top = 120, bottom = 104
    const h = H - top - bottom, w = W / 3
    return [0, 1, 2].map((k) => ({ x: Math.round(k * w), y: top, w: Math.round((k + 1) * w) - Math.round(k * w), h }))
  }
  const top = 104, bar = bar_h()
  const avail = H - top - bar - 12
  const h1 = avail * 0.5, h2 = avail - h1
  return [
    { x: 0, y: top, w: W, h: h1 },
    { x: 0, y: top + h1, w: Math.round(W / 2), h: h2 },
    { x: Math.round(W / 2), y: top + h1, w: W - Math.round(W / 2), h: h2 },
  ]
}
const bar_h = () => bar.getBoundingClientRect().height + 28

// ── loop ────────────────────────────────────────────────────────────────────
sampleGridFor0()
frameLink()
rebuild()

const clock = new THREE.Clock()
let probeTime = 0
let dirU = 1, hold = 0
const fwd = new THREE.Vector3()
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3()

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05)
  probeTime += dt

  if (playing) {
    if (hold > 0) hold -= dt
    else {
      u += dirU * dt * 0.075
      if (u > 0.92) { u = 0.92; dirU = -1; hold = 1.8 }
      if (u < 0.08) { u = 0.08; dirU = 1; hold = 1.8 }
      range.value = String(u)
      rebuild()
    }
  }

  // the probe wanders the torus on a line of irrational slope
  const s = (TAU * (0.083 * probeTime + 0.13)) % TAU
  const t = (TAU * (0.0513 * probeTime + 0.61)) % TAU
  const pk = new THREE.Vector3(...cfg.K(s)), pl = new THREE.Vector3(...cfg.L(t))
  const r = tubeR * 0.32
  endK.position.copy(pk); endL.position.copy(pl)
  endK.scale.setScalar(tubeR * 1.5); endL.scale.setScalar(tubeR * 1.5)
  v1.copy(pk).sub(pl)
  const len = v1.length()
  chord.position.copy(pk).add(pl).multiplyScalar(0.5)
  chord.scale.set(r, len, r)
  chord.quaternion.setFromUnitVectors(v2.set(0, 1, 0), v1.clone().normalize())
  torusProbe.position.set((TR + Tr * Math.cos(t)) * Math.cos(s), (TR + Tr * Math.cos(t)) * Math.sin(s), Tr * Math.sin(t)).multiplyScalar(1.02)
  sphereProbe.position.copy(v1).normalize().multiplyScalar(1.01)

  if (stage.drifting) torusGroup.rotation.z += dt * 0.08

  stage.controls.update()
  // the sphere is seen from the link camera's direction, so directions agree
  linkCam.getWorldDirection(fwd)
  sphereCam.position.copy(fwd).multiplyScalar(-4.1)
  sphereCam.quaternion.copy(linkCam.quaternion)

  const rects = layout()
  const H = window.innerHeight
  renderer.setScissorTest(false)
  renderer.setClearColor(P.bg, 1)
  renderer.clear()
  renderer.setScissorTest(true)
  const cams = [linkCam, torusCam, sphereCam]
  rects.forEach((R, k) => {
    const cam = cams[k]
    cam.aspect = R.w / R.h
    cam.updateProjectionMatrix()
    if (k === 0) {
      const a = R.w / R.h
      if (Math.abs(a - panelAspect) > 1e-3) {
        panelAspect = a
        const d = linkCam.position.clone().sub(stage.controls.target).normalize()
        linkCam.position.copy(stage.controls.target).addScaledVector(d, linkDistance())
      }
    }
    if (k === 1) {
      const half = THREE.MathUtils.degToRad(cam.fov / 2)
      const fit = Math.min(Math.tan(half), Math.tan(half) * cam.aspect)
      const d = 1.55 / Math.sin(Math.atan(fit))
      cam.position.set(0, -0.62, 0.78).normalize().multiplyScalar(d)
      cam.lookAt(0, 0, 0)
    }
    if (k === 2) {
      const half = THREE.MathUtils.degToRad(cam.fov / 2)
      const fit = Math.min(Math.tan(half), Math.tan(half) * cam.aspect)
      sphereCam.position.copy(fwd).multiplyScalar(-1.32 / Math.sin(Math.atan(fit)))
    }
    const y = H - R.y - R.h
    renderer.setViewport(R.x, y, R.w, R.h)
    renderer.setScissor(R.x, y, R.w, R.h)
    renderer.render(scene, cam)
    const cap = captions[k]
    cap.style.left = `${R.x + R.w / 2}px`
    cap.style.top = `${R.y + R.h - (window.innerWidth >= 760 ? 4 : 20)}px`
  })
  requestAnimationFrame(frame)
}

frame()
