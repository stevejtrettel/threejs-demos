/**
 * art-sliced-glass — Boy's surface and the Klein bottle, cut open, as a
 * path-traced still: the kept part coloured, what is cut away left as glass.
 *
 * Same surfaces, cuts and colourings as demos/sliced-glass, but everything the
 * demo does in a shader is done on the CPU so the path tracer sees it:
 *   - the surface is a parametric mesh (@/math/surfaces);
 *   - the cut is an exact split of the mesh along {field = cut} (math-art kit,
 *     clip.ts), giving two real meshes, coloured and glass;
 *   - the colouring (which respects the gluings: r² cos 2θ on Boy's surface,
 *     cos u and cos(v/2) on the Klein bottle) and its hairlines are painted
 *     into a texture over the parameter domain.
 * Cuts: a horizontal plane sweeping up; on Boy's surface the Möbius band and
 * disk (distance in from the rim of the parameter disk); on the Klein bottle
 * the two Möbius strips (|u − π|).
 */
import * as THREE from 'three'

import { createArtPage } from 'math-art-kit/art3d'
import { splitByField } from 'math-art-kit/clip'
import { type LCH, colorControls, oklchHex } from 'math-art-kit/color'
import { chips, foldLast } from 'math-art-kit/render-panel'

import { BoysSurface } from '@/math/surfaces/BoysSurface'
import { KleinBottle } from '@/math/surfaces/KleinBottle'

type ShapeKey = 'boys' | 'klein'
type CutKey = 'intrinsic' | 'plane'

const state = {
  shape: 'boys' as ShapeKey,
  cut: 'intrinsic' as CutKey,
  /** Keep the part with field ≤ cutAt (0 = nothing kept, 1 = everything). */
  cutAt: 0.55,
  showGlass: true,
  detail: 1,
  hairU: 8,
  hairV: 16,
  hairStrength: 0.28,
  /** Hairline width in texture pixels (of 2048). */
  hairWidth: 5,
  /** Colour ramp of the demo, as OKLCH endpoints (t = 0 → t = 1). */
  ink0: [0.5, 0.185, 252] as LCH,
  ink1: [0.67, 0.185, 32] as LCH,
  finish: { roughness: 0.4, clearcoat: 0.5 },
  glass: { tint: [0.96, 0.02, 220] as LCH, roughness: 0.03 },
}

const page = createArtPage({
  title: 'Sliced glass',
  fileName: () => `${state.shape === 'boys' ? 'boys' : 'klein'}-${state.cut === 'plane' ? 'plane' : state.shape === 'boys' ? 'mobius-disk' : 'two-strips'}-${Math.round(100 * state.cutAt)}`,
})
const content = new THREE.Group()
page.stage.add(content)

// ── surfaces (as in the demo) ───────────────────────────────────────────────
type Eval = (u: number, v: number) => THREE.Vector3
function surfaceGeometry(f: Eval, u0: number, u1: number, v0: number, v1: number, nu: number, nv: number, uMinDeriv = u0): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uvs: number[] = []
  const hu = (u1 - u0) * 1e-4, hv = (v1 - v0) * 1e-4
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      const u = u0 + ((u1 - u0) * i) / nu, v = v0 + ((v1 - v0) * j) / nv
      const p = f(u, v)
      const ud = Math.max(u, uMinDeriv)
      const du = f(Math.min(ud + hu, u1), v).sub(f(Math.max(ud - hu, u0), v))
      const dv = f(ud, v + hv).sub(f(ud, v - hv))
      const n = new THREE.Vector3().crossVectors(du, dv).normalize()
      pos.push(p.x, p.y, p.z)
      nor.push(n.x, n.y, n.z)
      uvs.push(i / nu, j / nv)
    }
  const idx: number[] = []
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const o = i * (nv + 1) + j
      idx.push(o, o + nv + 1, o + 1, o + 1, o + nv + 1, o + nv + 2)
    }
  const g = new THREE.BufferGeometry()
  g.setIndex(idx)
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.computeBoundingBox()
  return g
}
const boys = new BoysSurface()
const klein = new KleinBottle()
const final = () => page.quality() === 'final'
function baseGeometry(): THREE.BufferGeometry {
  const d = final() ? state.detail : 0.4 * state.detail
  return state.shape === 'boys'
    ? surfaceGeometry((u, v) => boys.evaluate(u, v), 0, 1, 0, 2 * Math.PI, Math.round(110 * d), Math.round(260 * d), 0.004)
    : surfaceGeometry((u, v) => klein.evaluate(u, v), 0, 2 * Math.PI, 0, 4 * Math.PI, Math.round(110 * d), Math.round(300 * d))
}

/** The cut field per vertex, normalised to [0, 1]. */
function cutField(g: THREE.BufferGeometry): Float64Array {
  const uv = g.getAttribute('uv').array as ArrayLike<number>
  const pos = g.getAttribute('position').array as ArrayLike<number>
  const n = uv.length / 2
  const out = new Float64Array(n)
  if (state.cut === 'plane') {
    const bb = g.boundingBox!
    const y0 = bb.min.y - 0.02, span = bb.max.y - bb.min.y + 0.04
    for (let i = 0; i < n; i++) out[i] = (pos[3 * i + 1]! - y0) / span
  } else if (state.shape === 'boys') {
    for (let i = 0; i < n; i++) out[i] = 1 - uv[2 * i]! // in from the rim: the Möbius band first, then the disk
  } else {
    for (let i = 0; i < n; i++) out[i] = 2 * Math.abs(uv[2 * i]! - 0.5) // the two Möbius strips
  }
  return out
}

// ── colour texture over the parameter domain ────────────────────────────────
function linearOklch(L: number, C: number, hDeg: number): [number, number, number] {
  const h = (hDeg * Math.PI) / 180
  const a = C * Math.cos(h), b = C * Math.sin(h)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const cl = (x: number) => Math.max(0, Math.min(1, x))
  return [cl(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), cl(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), cl(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)]
}
const enc = (c: number) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055))

function paintTexture(): THREE.CanvasTexture {
  const W = final() ? 2048 : 512, H = W
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(W, H)
  const [a, b] = [state.ink0, state.ink1]
  const lineW = (0.5 * state.hairWidth) / 2048 // hairline half-width in uv units
  const hair = (x: number, k: number) => {
    const d = Math.abs(((x * k) % 1 + 1) % 1 - 0.5)
    return 0.5 - d < lineW * k ? 1 : 0
  }
  for (let py = 0; py < H; py++) {
    const uy = 1 - (py + 0.5) / H // canvas textures are flipped: row 0 is v = 1
    for (let px = 0; px < W; px++) {
      const ux = (px + 0.5) / W
      let t: number, dL: number
      if (state.shape === 'boys') {
        const r = ux, th = uy * 2 * Math.PI
        t = 0.5 + 0.5 * r * r * Math.cos(2 * th)
        dL = -0.05 * (1 - r)
      } else {
        const u = ux * 2 * Math.PI, v = uy * 4 * Math.PI
        t = 0.5 - 0.5 * Math.cos(u)
        dL = 0.03 * Math.cos(0.5 * v)
      }
      let dh = b[2] - a[2]
      if (dh > 180) dh -= 360
      if (dh < -180) dh += 360
      const c = linearOklch(a[0] + t * (b[0] - a[0]) + dL, a[1] + t * (b[1] - a[1]), a[2] + t * dh)
      const g = Math.max(hair(ux, state.hairU), hair(uy, state.hairV))
      const k = 1 - state.hairStrength * g
      const o = 4 * (py * W + px)
      img.data[o] = enc(c[0] * k)
      img.data[o + 1] = enc(c[1] * k)
      img.data[o + 2] = enc(c[2] * k)
      img.data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

// ── scene ───────────────────────────────────────────────────────────────────
const colourMat = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide })
const glassMat = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, transmission: 1, thickness: 0, ior: 1.5 })
let base: THREE.BufferGeometry | null = null

function clear(): void {
  content.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
  content.clear()
}
function rebuildBase(): void {
  base?.dispose()
  base = baseGeometry()
  recut()
}
function recut(): void {
  if (!base) return
  clear()
  const f = cutField(base)
  for (let i = 0; i < f.length; i++) f[i] = f[i]! - state.cutAt
  const [kept, cut] = splitByField(base, f)
  const a = new THREE.Mesh(kept, colourMat)
  a.castShadow = a.receiveShadow = true
  content.add(a)
  if (state.showGlass) {
    const g = new THREE.Mesh(cut, glassMat)
    g.castShadow = true
    content.add(g)
  } else cut.dispose()
  page.changed()
  if (ready) page.groundToFloor()
}
function restyle(repaint: boolean): void {
  if (repaint) {
    colourMat.map?.dispose()
    colourMat.map = paintTexture()
  }
  colourMat.roughness = state.finish.roughness
  colourMat.clearcoat = state.finish.clearcoat
  colourMat.needsUpdate = true
  glassMat.color.set(oklchHex(state.glass.tint))
  glassMat.roughness = state.glass.roughness
  glassMat.needsUpdate = true
  page.changed()
}

// ── controls ────────────────────────────────────────────────────────────────
let timer: number | undefined
const later = (fn: () => void, ms = 120) => () => {
  if (page.busy()) return
  clearTimeout(timer)
  timer = window.setTimeout(fn, ms)
}
const recutLater = later(recut, 40)
const rebaseLater = later(rebuildBase, 150)
const repaintLater = later(() => restyle(true), 200)
const relook = later(() => restyle(false))

const t = page.panel.tab('Surface')
function buildTab(): void {
  t.page.replaceChildren()
  t.section('Surface')
  chips(t, '', [{ label: "Boy's surface", value: 'boys' as ShapeKey }, { label: 'Klein bottle', value: 'klein' as ShapeKey }], state.shape, (v) => {
    state.shape = v
    rebaseLater()
    repaintLater()
    buildTab()
  })
  t.section('Cut')
  chips(
    t,
    '',
    [{ label: state.shape === 'boys' ? 'Möbius band and disk' : 'Two Möbius strips', value: 'intrinsic' as CutKey }, { label: 'Horizontal plane', value: 'plane' as CutKey }],
    state.cut,
    (v) => ((state.cut = v), recutLater()),
  )
  t.slider('How much is kept', { min: 0, max: 1, step: 0.002, value: state.cutAt }, (v) => ((state.cutAt = v), recutLater()))
  t.toggle('Show the cut-away part as glass', state.showGlass, (v) => ((state.showGlass = v), recutLater()))
  t.section('More')
  t.slider('Mesh detail', { min: 0.4, max: 3, step: 0.05, value: state.detail }, (v) => ((state.detail = v), rebaseLater()))
  foldLast(t)
}
buildTab()

const look = page.panel.tab('Look')
look.section('Hairlines')
look.slider('Lines across', { min: 0, max: 40, step: 1, value: state.hairU }, (v) => ((state.hairU = v), repaintLater()))
look.slider('Lines around', { min: 0, max: 80, step: 1, value: state.hairV }, (v) => ((state.hairV = v), repaintLater()))
look.slider('Line width', { min: 1, max: 20, step: 0.5, value: state.hairWidth }, (v) => ((state.hairWidth = v), repaintLater()))
look.slider('Line strength', { min: 0, max: 1, step: 0.01, value: state.hairStrength }, (v) => ((state.hairStrength = v), repaintLater()))
look.section('Finish')
look.slider('Roughness', { min: 0, max: 1, step: 0.01, value: state.finish.roughness }, (v) => ((state.finish.roughness = v), relook()))
look.slider('Clearcoat', { min: 0, max: 1, step: 0.01, value: state.finish.clearcoat }, (v) => ((state.finish.clearcoat = v), relook()))
look.slider('Glass roughness', { min: 0, max: 0.5, step: 0.005, value: state.glass.roughness }, (v) => ((state.glass.roughness = v), relook()))
colorControls(look, 'Colour at one end', state.ink0, repaintLater)
colorControls(look, 'Colour at the other end', state.ink1, repaintLater)
colorControls(look, 'Glass tint', state.glass.tint, relook)

page.onQuality(() => {
  rebuildBase()
  restyle(true)
})
let ready = false
rebuildBase()
restyle(true)
page.finish()
ready = true
page.groundToFloor()

export {}
