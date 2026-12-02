/**
 * dirac-belt-ribbon — the belt trick, with a real ribbon.
 *
 * Gallery rebuild of demos/dirac-belt.
 *
 * A ribbon runs from a wall (s = 0) to a block (s = 1). Its state is a path
 * of rotations s ↦ R(s) with R(0) = 1: R(s) is the orientation of the
 * ribbon's cross-section at s, and R(1) is the block's orientation. The path
 * is carried as unit quaternions q(s) ∈ SU(2) = S³, lifted continuously
 * from q(0) = 1.
 *
 * The ribbon drawn: cross-section direction R(s)ŷ, width w, about a centre
 * line whose tangent is R(s)x̂ corrected by a constant so the line ends at
 * the block,  c(s) = ℓ(∫₀ˢ R x̂ − s(∫₀¹ R x̂ − x̂)).  Nothing about the ribbon is
 * animated by hand; every frame is this formula applied to q(s).
 *
 * Twice: turn the block 4π about x̂, q(s) = exp(2πs i) — a great circle
 * of S³ through 1, so q(1) = +1. Holding the block still, shrink that circle
 * to the point 1 through circles on the 2-sphere S³ ∩ span(1, i, j) through 1:
 *   q_ρ(s) = cos ρ m + sin ρ (cos 2πs a + sin 2πs i),
 *   m = cos ρ + sin ρ j,  a = sin ρ − cos ρ j,  ρ: π/2 → 0.
 * Every q_ρ(1) = 1, so the block never moves while the ribbon comes flat.
 *
 * Once: turn 2π, q(s) = exp(πs i), q(1) = −1. The paths from 1 to −1 with
 * the block fixed are swept by turning the half-great-circle's axis,
 *   q_λ(s) = cos πs + sin πs (cos λ i + sin λ k),
 * and at λ = π the ribbon carries the opposite twist. It cannot be flattened:
 * a flat ribbon is the constant path at 1, which does not end at −1.
 */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

import { Stage, addBar, addChips, addPlay, addRange, addSep, installHouseStyle, isNarrow, lookFromUrl, oklchColor, palette } from '../_gallery/house'

const LOOK = lookFromUrl()
const P = palette(LOOK)
installHouseStyle(LOOK)

// ── quaternion paths ────────────────────────────────────────────────────────
type Q4 = [number, number, number, number] // w x y z
const smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t) }

type Mode = 0 | 1 // once, twice
let mode: Mode = 1

interface Phase { until: number; label: string }
const PHASES: Record<Mode, Phase[]> = {
  1: [
    { until: 0.42, label: 'turning the block twice, 4π' },
    { until: 0.48, label: 'the block is back where it started' },
    { until: 0.92, label: 'the block holds still; the ribbon comes free' },
    { until: 1.0, label: 'flat again' },
  ],
  0: [
    { until: 0.25, label: 'turning the block once, 2π' },
    { until: 0.3, label: 'the block is back where it started' },
    { until: 0.6, label: 'the block holds still; the twist moves, and flips over' },
    { until: 0.66, label: 'still twisted' },
    { until: 0.9, label: 'turning it back is the only way out' },
    { until: 1.0, label: 'flat again' },
  ],
}

/** q(s) for the current mode at cycle time τ ∈ [0, 1). */
function path(τ: number, s: number): Q4 {
  if (mode === 1) {
    if (τ < 0.48) {
      const θ = 4 * Math.PI * smooth(τ / 0.42)
      return [Math.cos((θ * s) / 2), Math.sin((θ * s) / 2), 0, 0]
    }
    const ρ = (Math.PI / 2) * (1 - smooth((τ - 0.48) / 0.44))
    const c = Math.cos(ρ), sn = Math.sin(ρ)
    const C = Math.cos(2 * Math.PI * s), S = Math.sin(2 * Math.PI * s)
    // c·m + sn·(C a + S i), m = (c, 0, sn, 0), a = (sn, 0, −c, 0)
    return [c * c + sn * C * sn, sn * S, c * sn - sn * C * c, 0]
  }
  if (τ < 0.3 || τ >= 0.66) {
    const θ = τ < 0.3 ? 2 * Math.PI * smooth(τ / 0.25) : 2 * Math.PI * (1 - smooth((τ - 0.66) / 0.24))
    const λ = τ < 0.3 ? 0 : 2 * Math.PI // the axis has gone all the way round
    return [Math.cos((θ * s) / 2), Math.sin((θ * s) / 2) * Math.cos(λ), 0, Math.sin((θ * s) / 2) * Math.sin(λ)]
  }
  // swing the axis from x̂ through ẑ to −x̂ and on round to x̂
  const λ = 2 * Math.PI * smooth((τ - 0.3) / 0.3)
  const a = Math.PI * s
  return [Math.cos(a), Math.sin(a) * Math.cos(λ), 0, Math.sin(a) * Math.sin(λ)]
}

// ── scene ───────────────────────────────────────────────────────────────────
const stage = new Stage(LOOK, { fov: 30, drift: 0.3 })
const { renderer, scene, camera, controls } = stage
{
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture
  scene.environmentIntensity = LOOK === 'dark' ? 0.5 : 0.7
}
const LEN = 2.6, WID = 0.34
const CENTER = new THREE.Vector3(LEN / 2 + 0.2, 0.3, 0)
controls.target.copy(CENTER)
controls.enablePan = false

// the wall
{
  const plate = new THREE.Mesh(
    new RoundedBoxGeometry(0.12, 1.25, 1.25, 4, 0.04),
    new THREE.MeshPhysicalMaterial({ color: LOOK === 'dark' ? 0x4a4744 : 0xe9e4da, roughness: 0.55, clearcoat: 0.3 }),
  )
  plate.position.x = -0.06
  scene.add(plate)
  const clamp = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.16, WID + 0.12, 3, 0.025), new THREE.MeshPhysicalMaterial({ color: oklchColor(0.8, 0.11, 85), metalness: 1, roughness: 0.25 }))
  clamp.position.x = 0.03
  scene.add(clamp)
}

// the ribbon: rose face, cream face, grosgrain ribs across it
function ribTexture(base: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512; c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = base
  g.fillRect(0, 0, 512, 64)
  for (let x = 0; x < 512; x += 3) { g.fillStyle = `rgba(0,0,0,${0.05 + 0.04 * Math.random()})`; g.fillRect(x, 0, 1, 64) }
  g.fillStyle = 'rgba(0,0,0,0.18)'
  g.fillRect(0, 0, 512, 3); g.fillRect(0, 61, 512, 3)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  t.repeat.set(6, 1)
  t.anisotropy = 8
  return t
}
const roseHex = '#' + oklchColor(0.55, 0.19, 18).getHexString()
const creamHex = LOOK === 'dark' ? '#d9d2c2' : '#efe7d4'
const NS = 260, NW = 3
const ribbonGeo = new THREE.BufferGeometry()
const pos = new Float32Array((NS + 1) * NW * 3)
const uv = new Float32Array((NS + 1) * NW * 2)
const idx: number[] = []
for (let i = 0; i <= NS; i++) for (let j = 0; j < NW; j++) {
  uv[2 * (i * NW + j)] = i / NS
  uv[2 * (i * NW + j) + 1] = j / (NW - 1)
  if (i < NS && j < NW - 1) {
    const a = i * NW + j, b = a + NW
    idx.push(a, b, a + 1, a + 1, b, b + 1)
  }
}
ribbonGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
ribbonGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
ribbonGeo.setIndex(idx)
const front = new THREE.Mesh(ribbonGeo, new THREE.MeshPhysicalMaterial({ map: ribTexture(roseHex), roughness: 0.55, sheen: 0.6, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xffd6d6), side: THREE.FrontSide }))
const back = new THREE.Mesh(ribbonGeo, new THREE.MeshPhysicalMaterial({ map: ribTexture(creamHex), roughness: 0.6, sheen: 0.4, sheenRoughness: 0.5, side: THREE.BackSide }))
scene.add(front, back)

// the block: steel-blue lacquer with a brass collar where the ribbon meets it
const BLOCK = 0.5
const block = new THREE.Group()
{
  const body = new THREE.Mesh(
    new RoundedBoxGeometry(BLOCK, BLOCK, BLOCK, 5, 0.07),
    new THREE.MeshPhysicalMaterial({ color: oklchColor(0.4, 0.1, 252), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }),
  )
  body.position.x = BLOCK / 2
  const collar = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.12, WID + 0.08, 3, 0.02), new THREE.MeshPhysicalMaterial({ color: oklchColor(0.8, 0.11, 85), metalness: 1, roughness: 0.25 }))
  collar.position.x = -0.005
  // a mark on one face so its turning is visible
  const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.01, 40), new THREE.MeshPhysicalMaterial({ color: oklchColor(0.85, 0.05, 85), roughness: 0.4 }))
  dot.position.set(BLOCK / 2, BLOCK / 2 + 0.003, 0)
  block.add(body, collar, dot)
}
scene.add(block)

// ── ribbon from the path ────────────────────────────────────────────────────
const qs: THREE.Quaternion[] = Array.from({ length: NS + 1 }, () => new THREE.Quaternion())
const tang: THREE.Vector3[] = Array.from({ length: NS + 1 }, () => new THREE.Vector3())
const cen: THREE.Vector3[] = Array.from({ length: NS + 1 }, () => new THREE.Vector3())
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0)
const v = new THREE.Vector3(), wv = new THREE.Vector3()

function pose(τ: number) {
  for (let i = 0; i <= NS; i++) {
    const [w, x, y, z] = path(τ, i / NS)
    qs[i].set(x, y, z, w).normalize()
    tang[i].copy(X).applyQuaternion(qs[i])
  }
  // centre line: trapezoid integral of R x̂, then the closing correction
  cen[0].set(0, 0, 0)
  for (let i = 1; i <= NS; i++) cen[i].copy(cen[i - 1]).addScaledVector(v.copy(tang[i - 1]).add(tang[i]), 0.5 / NS)
  const corr = v.copy(cen[NS]).sub(X)
  for (let i = 0; i <= NS; i++) {
    const s = i / NS
    cen[i].addScaledVector(corr, -s).multiplyScalar(LEN)
    wv.copy(Y).applyQuaternion(qs[i])
    for (let j = 0; j < NW; j++) {
      const off = (j / (NW - 1) - 0.5) * WID
      const k = 3 * (i * NW + j)
      pos[k] = cen[i].x + off * wv.x
      pos[k + 1] = cen[i].y + off * wv.y
      pos[k + 2] = cen[i].z + off * wv.z
    }
  }
  ribbonGeo.attributes.position.needsUpdate = true
  ribbonGeo.computeVertexNormals()
  ribbonGeo.computeBoundingSphere()
  block.position.copy(cen[NS])
  block.quaternion.copy(qs[NS])
}

// ── controls ────────────────────────────────────────────────────────────────
const CYCLE: Record<Mode, number> = { 1: 18, 0: 20 }
let τ = 0.3
let playing = true
const bar = addBar()
addChips(bar, ['Once', 'Twice'], 1, (i) => { mode = i as Mode; τ = 0 })
addSep(bar)
const setPlay = addPlay(bar, true, (p) => { playing = p })
const scrub = addRange(bar, '', 0, 1, 0.001, τ, (x) => { τ = x; playing = false; setPlay(false) })
scrub.style.width = isNarrow() ? '120px' : '200px'
const readout = document.createElement('div')
readout.className = 'g-readout'
readout.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:84px;text-align:center;white-space:nowrap;pointer-events:none'
document.body.appendChild(readout)

function frameCam() {
  const narrow = isNarrow()
  const d = narrow ? 2.15 / (Math.tan(THREE.MathUtils.degToRad(15)) * camera.aspect) : 6.6
  camera.position.copy(CENTER).add(new THREE.Vector3(0.35, 0.42, 1).normalize().multiplyScalar(d))
  camera.lookAt(CENTER)
}
frameCam()
window.addEventListener('resize', frameCam)

stage.onFrame((_t, dt) => {
  if (playing) { τ = (τ + dt / CYCLE[mode]) % 1; scrub.value = String(τ) }
  pose(τ)
  const ph = PHASES[mode].find((p) => τ < p.until) ?? PHASES[mode][PHASES[mode].length - 1]
  if (readout.textContent !== ph.label) readout.textContent = ph.label
})
stage.start()

;(window as any).__belt = { set: (m: Mode, t: number) => { mode = m; τ = t; playing = false; setPlay(false) } }
