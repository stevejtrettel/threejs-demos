/**
 * henon-heiles-section — the Poincaré section of the Hénon–Heiles system.
 *
 * Gallery rebuild of demos/henon-heiles.
 *
 *   H = ½(p₁² + p₂²) + ½(q₁² + q₂²) + q₁²q₂ − ⅓q₂³
 *
 * An orbit on the energy surface H = E is recorded each time it crosses the
 * plane q₁ = 0 upward (p₁ > 0), as a point (q₂, p₂). Regular orbits lie on
 * invariant tori and leave closed curves; chaotic ones scatter. Below
 * E ≈ 1/12 nearly everything is a torus; by the saddle energy 1/6 most tori
 * have broken and one orbit fills most of the section.
 *
 * Integration: 4th-order symplectic (Forest–Ruth) steps, so energy stays
 * bounded over the hundreds of thousands of steps an orbit takes. Each
 * crossing is located exactly with Hénon's trick: one RK4 step with q₁ as the
 * independent variable, from the last state before the crossing to q₁ = 0.
 *
 * The drawn boundary is the zero-velocity curve p₂² + q₂² − ⅔q₂³ = 2E, the
 * edge of the region an orbit with p₁ ≥ 0 can reach on the section.
 */
import { addBar, addRange, addSep, installHouseStyle, isNarrow, lookFromUrl, oklchColor, palette } from '../_gallery/house'

const LOOK = lookFromUrl()
const P = palette(LOOK)
installHouseStyle(LOOK)

// ── dynamics ────────────────────────────────────────────────────────────────
type S = Float64Array // q1 q2 p1 p2

const energy = (s: S) =>
  0.5 * (s[2] * s[2] + s[3] * s[3]) + 0.5 * (s[0] * s[0] + s[1] * s[1]) + s[0] * s[0] * s[1] - (s[1] * s[1] * s[1]) / 3

function deriv(s: S, out: S) {
  out[0] = s[2]
  out[1] = s[3]
  out[2] = -s[0] - 2 * s[0] * s[1]
  out[3] = -s[1] - s[0] * s[0] + s[1] * s[1]
}

// Forest–Ruth: drift–kick composition, 4th order, symplectic.
const FR_T = 1 / (2 - Math.cbrt(2))
const FR_C = [FR_T / 2, (1 - FR_T) / 2, (1 - FR_T) / 2, FR_T / 2]
const FR_D = [FR_T, 1 - 2 * FR_T, FR_T]
function frStep(s: S, h: number) {
  for (let i = 0; i < 4; i++) {
    s[0] += FR_C[i] * h * s[2]
    s[1] += FR_C[i] * h * s[3]
    if (i < 3) {
      const q1 = s[0], q2 = s[1]
      s[2] += FR_D[i] * h * (-q1 - 2 * q1 * q2)
      s[3] += FR_D[i] * h * (-q2 - q1 * q1 + q2 * q2)
    }
  }
}

// Hénon's trick: with q₁ as time, dX/dq₁ = (dX/dt) / p₁. One RK4 step of
// size −q₁ lands exactly on the section.
const k1 = new Float64Array(4), k2 = new Float64Array(4), k3 = new Float64Array(4), k4 = new Float64Array(4), tmp = new Float64Array(4)
function henonDeriv(s: S, out: S) { deriv(s, out); const inv = 1 / out[0]; for (let i = 0; i < 4; i++) out[i] *= inv }
function toSection(s: S, out: S) {
  const h = -s[0]
  henonDeriv(s, k1)
  for (let i = 0; i < 4; i++) tmp[i] = s[i] + 0.5 * h * k1[i]
  henonDeriv(tmp, k2)
  for (let i = 0; i < 4; i++) tmp[i] = s[i] + 0.5 * h * k2[i]
  henonDeriv(tmp, k3)
  for (let i = 0; i < 4; i++) tmp[i] = s[i] + h * k3[i]
  henonDeriv(tmp, k4)
  for (let i = 0; i < 4; i++) out[i] = s[i] + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])
}

/** p₁ ≥ 0 on the section q₁ = 0 at energy E, or null outside the allowed region. */
function p1At(E: number, q2: number, p2: number): number | null {
  const v = 2 * E - p2 * p2 - q2 * q2 + (2 * q2 * q2 * q2) / 3
  return v > 1e-9 ? Math.sqrt(v) : null
}

/** The q₂-interval where the section is non-empty: roots of 2E − q² + ⅔q³. */
function qRange(E: number): [number, number] {
  const g = (q: number) => 2 * E - q * q + (2 * q * q * q) / 3
  const bisect = (a: number, b: number) => { for (let i = 0; i < 60; i++) { const m = (a + b) / 2; (g(a) * g(m) <= 0) ? (b = m) : (a = m) } return (a + b) / 2 }
  return [bisect(-1.5, 0), bisect(0, 1)]
}

// ── inks ────────────────────────────────────────────────────────────────────
// Distinct, even-lightness OKLCH inks, ordered so neighbours differ.
const HUES = [252, 28, 160, 318, 75, 205, 355, 128, 285, 50]
const inkL = LOOK === 'dark' ? 0.72 : 0.5
const INKS = HUES.map((h) => '#' + oklchColor(inkL, 0.17, h).getHexString())
const SEA = P.ink

// ── orbits ──────────────────────────────────────────────────────────────────
const H_STEP = 0.025
/**
 * Each orbit carries a shadow started 1e-8 away; the mean log growth of their
 * separation (renormalised every 10 time units) is a finite-time Lyapunov
 * exponent. Tori give ≲ 0.005 by t = 1000, the chaotic sea ≳ 0.03, so the
 * orbit is classified there and re-checked as it runs. Regular orbits get a
 * colour; chaotic ones are printed in plain ink, all the same sea.
 */
const D0 = 1e-8, RENORM = 400, CLASSIFY_T = 1000, LYAP_CUT = 0.012
type Kind = 'unknown' | 'regular' | 'chaotic'
interface Orbit { s: S; prev: S; shadow: S; lsum: number; steps: number; kind: Kind; ink: string; pts: number[]; drawn: number; max: number }
let orbits: Orbit[] = []
let inkCursor = 0
let E = 0.125

function addOrbit(q2: number, p2: number, max = 5000): boolean {
  const p1 = p1At(E, q2, p2)
  if (p1 === null) return false
  const s = new Float64Array([0, q2, p1, p2])
  const shadow = new Float64Array([D0, q2, p1, p2])
  orbits.push({ s, prev: new Float64Array(4), shadow, lsum: 0, steps: 0, kind: 'unknown', ink: SEA, pts: [q2, p2], drawn: 0, max })
  return true
}

/** Seeds spread over the section so the opening picture shows its structure. */
function seedDefaults() {
  orbits = []
  inkCursor = 0
  const [qa, qb] = qRange(E)
  const pm = Math.sqrt(2 * E)
  // across the section along p₂ = 0, and up the line q₂ = 0
  for (let u = 0.03; u < 1; u += 0.066) addOrbit(qa + u * (qb - qa), 0)
  for (let v = -0.92; v < 0.95; v += 0.155) if (Math.abs(v) > 0.05) addOrbit(0, v * pm)
  for (const [u, v] of [[0.62, 0.36], [0.62, -0.36], [0.82, 0.24], [0.82, -0.24]]) addOrbit(qa + u * (qb - qa), v * pm)
}

// ── drawing ─────────────────────────────────────────────────────────────────
const dpr = Math.min(window.devicePixelRatio || 1, 2)
const ink = document.createElement('canvas')   // accumulated dots
const over = document.createElement('canvas')  // frame, labels, transient marks
for (const c of [over, ink]) { c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block'; document.body.prepend(c) }
over.style.cursor = 'crosshair'
over.style.touchAction = 'none'
const ictx = ink.getContext('2d')!
const octx = over.getContext('2d')!

let W = 0, Hh = 0
let view = { cx: 0, cy: 0, s: 1, q0: 0 }
const toPx = (q2: number, p2: number): [number, number] => [view.cx + (q2 - view.q0) * view.s, view.cy - p2 * view.s]
const fromPx = (x: number, y: number): [number, number] => [view.q0 + (x - view.cx) / view.s, (view.cy - y) / view.s]

function layout() {
  W = window.innerWidth; Hh = window.innerHeight
  for (const c of [ink, over]) { c.width = Math.round(W * dpr); c.height = Math.round(Hh * dpr) }
  ictx.setTransform(dpr, 0, 0, dpr, 0, 0)
  octx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const narrow = isNarrow()
  const top = narrow ? 150 : 96, bottom = narrow ? 150 : 104, side = narrow ? 30 : 80
  const [qa, qb] = qRange(E)
  const pm = Math.sqrt(2 * E)
  const s = Math.min((W - 2 * side) / (qb - qa), (Hh - top - bottom) / (2 * pm))
  view = { s, q0: (qa + qb) / 2, cx: W / 2, cy: top + (Hh - top - bottom) / 2 }
  redrawAll()
}

function boundaryPath(ctx: CanvasRenderingContext2D) {
  const [qa, qb] = qRange(E)
  const n = 400
  ctx.beginPath()
  for (let i = 0; i <= 2 * n; i++) {
    const t = i <= n ? i / n : 2 - i / n
    // cosine spacing so the ends, where the curve turns vertical, are smooth
    const q = qa + (qb - qa) * 0.5 * (1 - Math.cos(Math.PI * t))
    const v = Math.max(0, 2 * E - q * q + (2 * q * q * q) / 3)
    const p = (i <= n ? 1 : -1) * Math.sqrt(v)
    const [x, y] = toPx(q, p)
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
  }
  ctx.closePath()
}

function redrawAll() {
  ictx.fillStyle = P.bg
  ictx.fillRect(0, 0, W, Hh)
  // the page the section is printed on
  boundaryPath(ictx)
  ictx.fillStyle = LOOK === 'dark' ? '#232220' : '#fcfbf8'
  ictx.fill()
  for (const o of orbits) o.drawn = 0
  drawNew()
  drawFrame()
}

function drawNew() {
  for (const o of orbits) {
    const n = o.pts.length / 2
    if (o.drawn >= n) continue
    const sea = o.kind !== 'regular'
    const r = sea ? 0.55 : 0.68
    ictx.fillStyle = o.ink
    ictx.globalAlpha = sea ? 0.7 : 0.92
    ictx.beginPath()
    for (let i = o.drawn; i < n; i++) {
      const [x, y] = toPx(o.pts[2 * i], o.pts[2 * i + 1])
      ictx.moveTo(x + r, y)
      ictx.arc(x, y, r, 0, 2 * Math.PI)
    }
    ictx.fill()
    ictx.globalAlpha = 1
    o.drawn = n
  }
}

interface Ping { x: number; y: number; ink: string; t0: number }
const pings: Ping[] = []

function drawFrame() {
  octx.clearRect(0, 0, W, Hh)
  // zero-velocity curve
  boundaryPath(octx)
  octx.strokeStyle = P.ink
  octx.globalAlpha = 0.55
  octx.lineWidth = 0.8
  octx.stroke()
  octx.globalAlpha = 1
  // axes through the origin, as short ticks at the edge of the region
  const [qa, qb] = qRange(E)
  const pm = Math.sqrt(2 * E)
  octx.strokeStyle = P.secondary
  octx.lineWidth = 0.6
  octx.globalAlpha = 0.5
  octx.setLineDash([2, 4])
  octx.beginPath()
  let [x0, y0] = toPx(qa, 0), [x1] = toPx(qb, 0)
  octx.moveTo(x0 - 14, y0); octx.lineTo(x1 + 14, y0)
  ;[x0, y0] = toPx(0, pm); const [, y1] = toPx(0, -pm)
  octx.moveTo(x0, y0 - 14); octx.lineTo(x0, y1 + 14)
  octx.stroke()
  octx.setLineDash([])
  octx.globalAlpha = 1
  octx.fillStyle = P.secondary
  octx.font = "italic 17px 'EB Garamond', Georgia, serif"
  const [qx, qy] = toPx(qb, 0)
  if (qx + 44 < W) octx.fillText('q₂', qx + 22, qy + 5)
  else { octx.textAlign = 'right'; octx.fillText('q₂', qx + 14, qy + 24); octx.textAlign = 'left' }
  const [px, py] = toPx(0, pm)
  octx.fillText('p₂', px + 6, py - 18)
  // seed pings
  const now = performance.now()
  for (let i = pings.length - 1; i >= 0; i--) {
    const p = pings[i]
    const a = (now - p.t0) / 900
    if (a > 1) { pings.splice(i, 1); continue }
    octx.strokeStyle = p.ink
    octx.globalAlpha = 1 - a
    octx.lineWidth = 1.2
    octx.beginPath()
    octx.arc(p.x, p.y, 4 + 14 * a, 0, 2 * Math.PI)
    octx.stroke()
    octx.globalAlpha = 1
  }
}

// ── stepping ────────────────────────────────────────────────────────────────
const cross = new Float64Array(4)
let needRedraw = false
function classify(o: Orbit) {
  const T = o.steps * H_STEP
  if (T < CLASSIFY_T) return
  const kind: Kind = o.lsum / T > LYAP_CUT ? 'chaotic' : 'regular'
  if (kind === o.kind) return
  o.kind = kind
  o.ink = kind === 'chaotic' ? SEA : INKS[inkCursor++ % INKS.length]
  // a torus is a curve after a couple of thousand passes; the sea wants more
  o.max = Math.min(o.max, kind === 'chaotic' ? 4000 : 2500)
  needRedraw = true
}
function advance(o: Orbit, steps: number) {
  const s = o.s, prev = o.prev, sh = o.shadow
  for (let k = 0; k < steps && o.pts.length / 2 < o.max; k++) {
    prev.set(s)
    frStep(s, H_STEP)
    frStep(sh, H_STEP)
    if (++o.steps % RENORM === 0) {
      let d = 0
      for (let i = 0; i < 4; i++) d += (sh[i] - s[i]) ** 2
      d = Math.sqrt(d)
      o.lsum += Math.log(d / D0)
      for (let i = 0; i < 4; i++) sh[i] = s[i] + ((sh[i] - s[i]) * D0) / d
      classify(o)
    }
    if (prev[0] < 0 && s[0] >= 0) {
      toSection(prev, cross)
      o.pts.push(cross[1], cross[3])
    }
    if (!Number.isFinite(s[0]) || Math.abs(s[0]) + Math.abs(s[1]) > 4) { o.max = 0; break } // escaped (only above 1/6)
  }
}

function tick() {
  const t0 = performance.now()
  // Round-robin, favouring orbits with fewer points, inside a time budget.
  const live = orbits.filter((o) => o.pts.length / 2 < o.max)
  if (live.length) {
    live.sort((a, b) => a.pts.length - b.pts.length)
    let i = 0
    while (performance.now() - t0 < 9) {
      advance(live[i % Math.min(live.length, 4)], 400)
      i++
      if (i > 2000) break
    }
  }
  if (needRedraw) { needRedraw = false; redrawAll() } else { drawNew(); drawFrame() }
  requestAnimationFrame(tick)
}

// ── interaction ─────────────────────────────────────────────────────────────
over.addEventListener('pointerdown', (ev) => {
  const [q2, p2] = fromPx(ev.clientX, ev.clientY)
  if (addOrbit(q2, p2, 6000)) pings.push({ x: ev.clientX, y: ev.clientY, ink: P.accent, t0: performance.now() })
})

const bar = addBar()
const readout = document.createElement('span')
readout.className = 'g-readout'
const fmtE = () => { readout.textContent = `E = ${E.toFixed(3)}` + (Math.abs(E - 1 / 6) < 0.0015 ? ' (saddle, 1/6)' : '') }
addRange(bar, 'energy', 0.04, 1 / 6, 0.001, E, (v) => { E = v; fmtE(); seedDefaults(); layout() })
bar.appendChild(readout)
addSep(bar)
const clear = document.createElement('button')
clear.className = 'g-chip'
clear.textContent = 'Clear'
clear.addEventListener('click', () => { orbits = []; inkCursor = 0; redrawAll() })
bar.appendChild(clear)
const reseed = document.createElement('button')
reseed.className = 'g-chip'
reseed.textContent = 'Reseed'
reseed.addEventListener('click', () => { seedDefaults(); redrawAll() })
bar.appendChild(reseed)
fmtE()

window.addEventListener('resize', layout)
seedDefaults()
layout()
document.fonts?.ready.then(() => drawFrame())
tick()

;(window as any).__hh = { energy: () => orbits.map((o) => energy(o.s) - E), setE: (v: number) => { E = v; fmtE(); seedDefaults(); layout() } }
