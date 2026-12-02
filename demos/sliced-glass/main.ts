/**
 * sliced-glass — Boy's surface and the Klein bottle, cut open.
 *
 * Gallery rebuild of boys-surface and klein-bottle, on the SurfaceShader system
 * (src/shaders/SurfaceShader): a scalar slice field on the surface, a window
 * [uSlice − uSliceWidth, uSlice] that is kept, an inked border on the cut. What
 * is cut away stays as a glass ghost (the SlicedSurface arrangement: glass
 * pushed back with polygon offset, coloured surface drawn over it).
 *
 * Two cuts per surface:
 *   Plane   — the field is world height, so a horizontal plane sweeps up
 *             through the surface (drawn as a faint disc).
 *   Boy's, "Möbius band and disk" — the field is distance in from the rim of
 *             the parameter disk. RP² is a disk whose rim is glued to itself
 *             antipodally; a collar of that rim is a Möbius band, and the rest
 *             is a disk. The cut grows the band first, then the disk caps it.
 *   Klein, "Two Möbius strips" — the field is |u − π|. In this parametrization
 *             the ends of the tube are glued by u ↦ −u, which fixes the circles
 *             u = 0 and u = π; a band around either is a Möbius strip, and the
 *             bottle is the two strips sewn along their edges. The sweep dwells
 *             at the halfway cut, where the colour is one strip and the glass
 *             is the other.
 *
 * Colour respects the gluings: on Boy's surface it depends on r² cos 2θ (the
 * rim identification is θ ~ θ + π); on the Klein bottle on cos u and cos(v/2).
 */
import * as THREE from 'three'
import CustomShaderMaterial from 'three-custom-shader-material/vanilla'

import { BoysSurface } from '@/math/surfaces/BoysSurface'
import { KleinBottle } from '@/math/surfaces/KleinBottle'
import { createSurfaceShader, type SurfaceShaderResult } from '@/shaders/SurfaceShader'

import {
  Stage, addBar, addChips, addPlay, addRange, addSep, installHouseStyle, isNarrow, lookFromUrl, palette,
} from '../_gallery/house'

const LOOK = lookFromUrl()
const P = palette(LOOK)
installHouseStyle(LOOK)

// ── GLSL helpers prepended to every surface shader ──────────────────────────
const HELPERS = /* glsl */ `
vec3 oklch(float L, float C, float h) {
  float hr = radians(h);
  float a = C * cos(hr), b = C * sin(hr);
  float l = L + 0.3963377774 * a + 0.2158037573 * b;
  float m = L - 0.1055613458 * a - 0.0638541728 * b;
  float s = L - 0.0894841775 * a - 1.2914855480 * b;
  l = l * l * l; m = m * m * m; s = s * s * s;
  return clamp(vec3(
     4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s), 0.0, 1.0);
}
float hairline(float x) {
  float f = abs(fract(x - 0.5) - 0.5);
  float w = fwidth(x);
  return 1.0 - smoothstep(0.35 * w, 1.25 * w, f);
}
`

// Boy's: uv.x = r (disk radius), uv.y = θ / 2π. The rim r = 1 is glued θ ~ θ + π,
// so colour uses r² cos 2θ (16 θ-hairlines: the gluing maps them to each other).
const BOYS_COLOUR = /* glsl */ `
  float r = uv.x, th = uv.y * 6.28318530718;
  float t = 0.5 + 0.5 * r * r * cos(2.0 * th);
  vec3 c = oklch(0.50 + 0.17 * t - 0.05 * (1.0 - r), 0.185, 252.0 + 140.0 * t);
  float g = max(hairline(uv.x * 8.0), hairline(uv.y * 16.0));
  return c * (1.0 - 0.28 * g);
`
// Klein: uv.x = u / 2π, uv.y = v / 4π; the ends are glued (u, 4π) ~ (−u, 0).
const KLEIN_COLOUR = /* glsl */ `
  float u = uv.x * 6.28318530718, v = uv.y * 12.5663706144;
  float t = 0.5 - 0.5 * cos(u);              // 0 on the strip around u = 0, 1 around u = π
  vec3 c = oklch(0.56 - 0.04 * t + 0.03 * cos(0.5 * v), 0.17, 192.0 + 140.0 * t); // teal → blue → plum
  float g = max(hairline(uv.x * 12.0), hairline(uv.y * 24.0));
  return c * (1.0 - 0.28 * g);
`

function makeShader(sliceField: string, colour: string, extra: Record<string, { value: number }> = {}): SurfaceShaderResult {
  const sh = createSurfaceShader({ sliceField, color: colour, border: 0.006, uniforms: extra })
  sh.fragmentShader = HELPERS + sh.fragmentShader
  return sh
}

// ── geometry ────────────────────────────────────────────────────────────────
type Eval = (u: number, v: number) => THREE.Vector3
function surfaceGeometry(f: Eval, u0: number, u1: number, v0: number, v1: number, nu: number, nv: number, uMinDeriv = u0): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uvs: number[] = []
  const hu = (u1 - u0) * 1e-4, hv = (v1 - v0) * 1e-4
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = u0 + ((u1 - u0) * i) / nu, v = v0 + ((v1 - v0) * j) / nv
    const p = f(u, v)
    const ud = Math.max(u, uMinDeriv)
    const du = f(Math.min(ud + hu, u1), v).sub(f(Math.max(ud - hu, u0), v))
    const dv = f(ud, v + hv).sub(f(ud, v - hv))
    const n = new THREE.Vector3().crossVectors(du, dv).normalize()
    pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uvs.push(i / nu, j / nv)
  }
  const idx: number[] = []
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const o = i * (nv + 1) + j
    idx.push(o, o + nv + 1, o + 1, o + 1, o + nv + 1, o + nv + 2)
  }
  const g = new THREE.BufferGeometry()
  g.setIndex(idx)
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.computeBoundingBox(); g.computeBoundingSphere()
  return g
}

const boys = new BoysSurface()
const klein = new KleinBottle()
const boysGeo = surfaceGeometry((u, v) => boys.evaluate(u, v), 0, 1, 0, 2 * Math.PI, 110, 260, 0.004)
const kleinGeo = surfaceGeometry((u, v) => klein.evaluate(u, v), 0, 2 * Math.PI, 0, 4 * Math.PI, 110, 300)

// ── modes ───────────────────────────────────────────────────────────────────
interface Cut { label: string; shader: SurfaceShaderResult; plane: boolean; dwell: boolean }
interface Shape { label: string; geo: THREE.BufferGeometry; cuts: Cut[] }

function heightCut(geo: THREE.BufferGeometry, colour: string): Cut {
  const bb = geo.boundingBox!
  const y0 = bb.min.y - 0.02, span = bb.max.y - bb.min.y + 0.04
  return { label: 'Plane', plane: true, dwell: false, shader: makeShader('(pos.y - uY0) / uYSpan', colour, { uY0: { value: y0 }, uYSpan: { value: span } }) }
}
const SHAPES: Shape[] = [
  { label: "Boy's surface", geo: boysGeo, cuts: [
    { label: 'Möbius band and disk', plane: false, dwell: false, shader: makeShader('1.0 - uv.x', BOYS_COLOUR) },
    heightCut(boysGeo, BOYS_COLOUR),
  ] },
  { label: 'Klein bottle', geo: kleinGeo, cuts: [
    { label: 'Two Möbius strips', plane: false, dwell: true, shader: makeShader('2.0 * abs(uv.x - 0.5)', KLEIN_COLOUR) },
    heightCut(kleinGeo, KLEIN_COLOUR),
  ] },
]

// ── scene ───────────────────────────────────────────────────────────────────
const stage = new Stage(LOOK, { fov: 30, drift: 0.5 })
const { scene, camera, controls, renderer } = stage
renderer.toneMappingExposure = 1.05

const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
white.needsUpdate = true

const materials = new Map<SurfaceShaderResult, THREE.Material>()
function materialFor(sh: SurfaceShaderResult): THREE.Material {
  let m = materials.get(sh)
  if (!m) {
    m = new CustomShaderMaterial({
      baseMaterial: THREE.MeshPhysicalMaterial,
      vertexShader: sh.vertexShader,
      fragmentShader: sh.fragmentShader,
      uniforms: sh.uniforms,
      map: white,
      roughness: 0.36,
      metalness: 0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3,
      side: THREE.DoubleSide,
    }) as unknown as THREE.Material
    materials.set(sh, m)
  }
  return m
}

// Glass as a thin, clear-coated transparent shell (a transmission pass greys the
// paper backdrop under tone mapping; a plain transparent shell keeps it clean).
const glassMat = new THREE.MeshPhysicalMaterial({
  color: LOOK === 'dark' ? 0xb8c6d4 : 0xdce6ef,
  roughness: 0.08,
  metalness: 0,
  clearcoat: 1,
  clearcoatRoughness: 0.05,
  envMapIntensity: 1.6,
  side: THREE.DoubleSide,
  transparent: true,
  opacity: LOOK === 'dark' ? 0.22 : 0.26,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 1,
})

const solid = new THREE.Mesh(boysGeo, materialFor(SHAPES[0].cuts[0].shader))
const glass = new THREE.Mesh(boysGeo, glassMat)
solid.renderOrder = 0
glass.renderOrder = 1
scene.add(glass, solid)

// the cutting plane: a faint disc with an inked rim
const planeGroup = new THREE.Group()
const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(P.accent), transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }))
const rim = new THREE.Mesh(new THREE.RingGeometry(0.994, 1, 128), new THREE.MeshBasicMaterial({ color: new THREE.Color(P.accent), transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }))
disc.rotation.x = rim.rotation.x = -Math.PI / 2
planeGroup.add(disc, rim)
scene.add(planeGroup)

// ── state ───────────────────────────────────────────────────────────────────
let shapeIx = 0, cutIx = 0
let playing = true
let clock = 0
let slice = 0.5

function current(): Cut { return SHAPES[shapeIx].cuts[cutIx] }

function frame(): void {
  const geo = SHAPES[shapeIx].geo
  const s = geo.boundingSphere!
  const dist = (s.radius / Math.sin((camera.fov * Math.PI) / 360)) * (isNarrow() ? 2.1 : 1.16)
  const dir = camera.position.clone().sub(controls.target)
  if (dir.lengthSq() < 1e-6) dir.set(0.35, 0.32, 1)
  const aim = s.center.clone().add(new THREE.Vector3(0, -0.07 * s.radius, 0)) // sit the object above the pill bar
  controls.target.copy(aim)
  camera.position.copy(aim).addScaledVector(dir.normalize(), dist)
  const radius = Math.hypot(geo.boundingBox!.max.x - geo.boundingBox!.min.x, geo.boundingBox!.max.z - geo.boundingBox!.min.z) * 0.46
  planeGroup.scale.setScalar(radius)
  planeGroup.position.x = s.center.x; planeGroup.position.z = s.center.z
}

function apply(): void {
  const shape = SHAPES[shapeIx], cut = current()
  solid.geometry = shape.geo
  glass.geometry = shape.geo
  solid.material = materialFor(cut.shader)
  planeGroup.visible = cut.plane
  setCutLabels()
}

function setSlice(s: number): void {
  slice = s
  const u = current().shader.uniforms
  u.uSlice.value = s
  u.uSliceWidth.value = 1.01
  if (current().plane) {
    planeGroup.position.y = u.uY0.value + s * u.uYSpan.value
    const fade = Math.min(1, s / 0.04, (1 - s) / 0.04)
    ;(disc.material as THREE.MeshBasicMaterial).opacity = 0.07 * fade
    ;(rim.material as THREE.MeshBasicMaterial).opacity = 0.45 * fade
  }
  scrub.value = String(s)
}

// sweep: 0 → 1 → 0. The two-strip cut dwells at ½ (one strip in colour, one in glass).
const PERIOD = 18
function sweep(t: number, dwell: boolean): number {
  const x = -Math.cos((2 * Math.PI * t) / PERIOD)
  if (!dwell) return 0.5 + 0.5 * x
  return 0.5 + 0.5 * Math.sign(x) * Math.abs(x) ** 2.4
}

// ── UI ──────────────────────────────────────────────────────────────────────
const bar = addBar()
addChips(bar, SHAPES.map((s) => s.label), 0, (i) => { shapeIx = i; apply(); frame(); restart() })
addSep(bar)
const cutChips: HTMLButtonElement[] = []
const setCut = addChips(bar, ['', ''], 0, (i) => { cutIx = i; apply(); restart() })
bar.querySelectorAll<HTMLButtonElement>('.g-chip').forEach((b, i) => { if (i >= 2) cutChips.push(b) })
function setCutLabels(): void { SHAPES[shapeIx].cuts.forEach((c, i) => { cutChips[i].textContent = c.label }); setCut(cutIx) }
addSep(bar)
const scrub = addRange(bar, 'cut', 0, 1, 0.001, slice, (v) => { if (playing) { playing = false; setPlay(false) } setSlice(v) })
scrub.style.width = isNarrow() ? '120px' : '140px'
const setPlay = addPlay(bar, true, (p) => { playing = p; if (p) clock = (PERIOD / (2 * Math.PI)) * Math.acos(Math.max(-1, Math.min(1, 1 - 2 * slice))) })

function restart(): void {
  // start each mode a little way into its sweep, so something is already cut
  clock = PERIOD * 0.18
  if (!playing) { playing = true; setPlay(true) }
}

// ── go ──────────────────────────────────────────────────────────────────────
camera.position.set(0.35, 0.32, 1)
apply()
frame()
clock = PERIOD * 0.18
setSlice(sweep(clock, current().dwell))

stage.onFrame((_t, dt) => {
  if (playing) {
    clock += dt
    setSlice(sweep(clock, current().dwell))
  }
})
stage.start()

;(window as unknown as Record<string, unknown>).__glass = {
  set: (shape: number, cut: number, s: number) => { shapeIx = shape; cutIx = cut; apply(); frame(); playing = false; setPlay(false); setSlice(s) },
}
