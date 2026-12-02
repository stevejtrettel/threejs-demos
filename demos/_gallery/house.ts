/**
 * House style for gallery demos (stevejtrettel.site): the site's palette and
 * type, a title block, one pill bar for controls, and the shared lattice
 * texture. Every gallery demo imports from here so they read as one collection.
 *
 * Copied from elliptic-curve-viz/demos/_gallery/house.ts; the studio there is
 * replaced by a small self-contained Stage (no App, so builds stay light).
 *
 * Site tokens are docs/DESIGN.md in sjtSite: warm paper #F7F5F0, soft ink,
 * steel-blue accent; EB Garamond for words, IBM Plex Sans for UI.
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

export type Look = 'paper' | 'dark'

export const lookFromUrl = (): Look => (new URLSearchParams(location.search).get('look') === 'dark' ? 'dark' : 'paper')

const PALETTE = {
  paper: { bg: '#f7f5f0', ink: '#2c2c2c', secondary: '#6b6b6b', accent: '#3d5a80', border: '#ddd9d2', card: 'rgba(247,245,240,0.8)', onAccent: '#fff' },
  dark: { bg: '#1e1d1b', ink: '#d5d3cf', secondary: '#9a9894', accent: '#7a9abb', border: '#383735', card: 'rgba(30,29,27,0.72)', onAccent: '#1e1d1b' },
}

export const palette = (look: Look) => PALETTE[look]

/** Fonts, base CSS, and the shared component classes (.g-title, .g-bar, .g-chip, …). */
export function installHouseStyle(look: Look): void {
  const p = palette(look)
  const fonts = document.createElement('link')
  fonts.rel = 'stylesheet'
  fonts.href = 'https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=IBM+Plex+Sans:wght@400;500&display=swap'
  document.head.appendChild(fonts)

  const css = document.createElement('style')
  css.textContent = `
    body { margin: 0; overflow: hidden; background: ${p.bg}; }
    .g-title { position: fixed; left: 28px; top: 24px; color: ${p.ink}; pointer-events: none; }
    .g-title h1 { margin: 0; font: 500 22px/1.2 'EB Garamond', Georgia, serif; letter-spacing: 0.01em; }
    .g-title p { margin: 4px 0 0; font: italic 16px/1.35 'EB Garamond', Georgia, serif; color: ${p.secondary}; max-width: 32ch; }
    .g-card { background: ${p.card}; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); border: 1px solid ${p.border}; }
    .g-bar { position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%);
      display: flex; align-items: center; gap: 14px; padding: 8px 14px; border-radius: 999px;
      font: 400 13px/1 'IBM Plex Sans', 'Helvetica Neue', sans-serif; color: ${p.ink}; }
    .g-chip { border: 0; background: none; font: inherit; color: ${p.secondary}; padding: 6px 10px; border-radius: 999px; cursor: pointer; white-space: nowrap; }
    .g-chip.on { color: ${p.onAccent}; background: ${p.accent}; }
    .g-sep { width: 1px; height: 18px; background: ${p.border}; }
    .g-play { width: 28px; height: 28px; border-radius: 50%; border: 1px solid ${p.border}; background: none; color: ${p.ink}; cursor: pointer; font-size: 11px; }
    .g-range { -webkit-appearance: none; appearance: none; width: 160px; height: 2px; background: ${p.border}; outline: none; }
    .g-range::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; border-radius: 50%; background: ${p.accent}; cursor: pointer; }
    .g-label { color: ${p.secondary}; font-size: 12px; }
    .g-readout { font: italic 17px/1.3 'EB Garamond', Georgia, serif; color: ${p.ink}; }
    @media (max-width: 640px) {
      .g-bar { flex-wrap: wrap; justify-content: center; border-radius: 16px; width: calc(100% - 32px); box-sizing: border-box; bottom: 16px; }
      .g-title { left: 16px; top: 16px; } }
  `
  document.head.appendChild(css)
}

export function addTitle(title: string, caption: string): void {
  const el = document.createElement('div')
  el.className = 'g-title'
  const h = document.createElement('h1')
  h.textContent = title
  const c = document.createElement('p')
  c.textContent = caption
  el.append(h, c)
  document.body.appendChild(el)
}

/** The bottom pill bar; append controls to it. */
export function addBar(): HTMLDivElement {
  const bar = document.createElement('div')
  bar.className = 'g-bar g-card'
  document.body.appendChild(bar)
  return bar
}

/**
 * Colour as a function of the modulus. A torus is coloured by a gradient
 * between two inks, and both inks drift as τ moves through the fundamental
 * domain: Re τ (the lean) turns the hue, Im τ (the height) deepens the pair.
 * Muted OKLCH throughout, so lightness reads evenly across hues.
 */
export interface Inks { a: string; b: string; hue: number }

export function inksFor(tau: { re: number; im: number }, look: Look): Inks {
  // |Re τ| and Im τ are invariant under both identifications of F's boundary
  // (τ ~ τ ± 1 on the sides, τ ~ −τ̄ on the arc), so this is a colouring of
  // moduli space itself: continuous across every seam.
  const lean = Math.min(0.5, Math.abs(tau.re)) * 2                // 0 rectangular … 1 hexagonal corner
  const height = Math.max(0, Math.min(1, (tau.im - 0.866) / 1.4)) // 0 at ρ, 1 high up
  const hue = 235 + 115 * lean                                    // steel blue → rose
  const L = (look === 'dark' ? 0.62 : 0.52) - 0.06 * height
  const C = 0.17 + 0.04 * height
  return {
    hue,
    a: `oklch(${L} ${C} ${hue})`,
    b: `oklch(${L + 0.2} ${C * 0.85} ${hue + 60})`,
  }
}

/** The pad's swatch for one point of moduli space (lighter, for a background). */
export function swatchFor(tau: { re: number; im: number }, look: Look): string {
  const { hue } = inksFor(tau, look)
  const height = Math.max(0, Math.min(1, (tau.im - 0.866) / 1.4))
  return look === 'dark'
    ? `oklch(${0.38 + 0.06 * height} 0.06 ${hue + 30})`
    : `oklch(${0.84 - 0.12 * height} ${0.08 + 0.04 * height} ${hue + 30})`
}

/**
 * The lattice texture: a gradient a → b → a along ω₂ (the profile curve, so it
 * closes up), with quiet tonal checks — fiberCells × curveCells, both even.
 */
export function latticeTexture(inks: Inks, fiberCells: number, curveCells: number, size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createLinearGradient(0, 0, 0, size)
  grad.addColorStop(0, inks.a)
  grad.addColorStop(0.5, inks.b)
  grad.addColorStop(1, inks.a)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  const cw = size / fiberCells, ch = size / curveCells
  ctx.fillStyle = 'rgba(20, 22, 28, 0.15)'
  for (let i = 0; i < fiberCells; i++)
    for (let j = 0; j < curveCells; j++)
      if ((i + j) % 2) ctx.fillRect(i * cw, j * ch, cw, ch)
  // hairlines on the cell edges: a drawn lattice, not a printed one
  ctx.strokeStyle = 'rgba(20, 22, 28, 0.22)'
  ctx.lineWidth = 1.2
  for (let i = 0; i <= fiberCells; i++) { ctx.beginPath(); ctx.moveTo(i * cw, 0); ctx.lineTo(i * cw, size); ctx.stroke() }
  for (let j = 0; j <= curveCells; j++) { ctx.beginPath(); ctx.moveTo(0, j * ch); ctx.lineTo(size, j * ch); ctx.stroke() }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

/** Even cell counts giving roughly square checks on a ω₁ × ω₂ sheet. */
export function cellsFor(w1Length: number, w2Length: number, base = 8): [number, number] {
  return [base, Math.max(2, 2 * Math.round((base / 2) * (w2Length / w1Length)))]
}

export function glossyMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.25, side: THREE.DoubleSide })
}

/**
 * An OKLCH ink as a three.js colour (linear working space), for materials and
 * instance colours — three's CSS parser does not read oklch(). Out-of-gamut
 * channels are clamped. The CSS string for the same ink is `oklchCss`.
 */
export function oklchColor(L: number, C: number, h: number): THREE.Color {
  const hr = (h * Math.PI) / 180
  const a = C * Math.cos(hr), b = C * Math.sin(hr)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const clamp = (x: number) => Math.min(1, Math.max(0, x))
  return new THREE.Color().setRGB(
    clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    THREE.LinearSRGBColorSpace,
  )
}

export const oklchCss = (L: number, C: number, h: number): string => `oklch(${L} ${C} ${h})`

/**
 * A light three.js stage in the house look: paper (or dark) background, a soft
 * gradient environment for reflections, warm key / cool fill, ACES tone
 * mapping, orbit controls with a slow drift that stops for good once the user
 * grabs the view. Renders continuously (the gallery demos all animate).
 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly controls: OrbitControls
  private callbacks: Array<(t: number, dt: number) => void> = []
  private clock = new THREE.Clock()
  /** True until the user first touches the camera. */
  drifting = true

  constructor(look: Look, opts: { fov?: number; drift?: number } = {}) {
    const p = palette(look)
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(window.innerWidth, window.innerHeight)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    document.body.appendChild(this.renderer.domElement)
    this.renderer.domElement.style.display = 'block'
    this.renderer.domElement.style.touchAction = 'none'

    this.scene.background = new THREE.Color(p.bg)
    this.camera = new THREE.PerspectiveCamera(opts.fov ?? 35, window.innerWidth / window.innerHeight, 0.01, 200)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.autoRotate = true
    this.controls.autoRotateSpeed = opts.drift ?? 0.45
    this.controls.addEventListener('start', () => { this.controls.autoRotate = false; this.drifting = false })

    // Soft studio: a vertical gradient environment, warm key, cool fill.
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const envScene = new THREE.Scene()
    const top = look === 'dark' ? new THREE.Color(0x5a5856) : new THREE.Color(0xffffff)
    const bottom = look === 'dark' ? new THREE.Color(0x1a1918) : new THREE.Color(0xe4dfd6)
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(10, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: { top: { value: top }, bottom: { value: bottom } },
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float t = pow(clamp(0.5+0.5*vP.y,0.0,1.0), 2.0); gl_FragColor = vec4(mix(bottom, top, t), 1.0); }',
      }),
    )
    envScene.add(sky)
    this.scene.environment = pmrem.fromScene(envScene, 0.02).texture
    this.scene.environmentIntensity = look === 'dark' ? 0.45 : 0.6
    const key = new THREE.DirectionalLight(0xfff1e0, look === 'dark' ? 1.6 : 2.0)
    key.position.set(-3, 5, 3.5)
    const fill = new THREE.DirectionalLight(0xdde8ff, 0.7)
    fill.position.set(4, 2, 1.5)
    const amb = new THREE.HemisphereLight(0xffffff, look === 'dark' ? 0x222222 : 0xe8e2d8, 0.35)
    this.scene.add(key, fill, amb)

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight
      this.camera.updateProjectionMatrix()
      this.renderer.setSize(window.innerWidth, window.innerHeight)
    })
  }

  onFrame(cb: (t: number, dt: number) => void): void { this.callbacks.push(cb) }

  start(): void {
    const loop = () => {
      const dt = Math.min(this.clock.getDelta(), 0.05)
      const t = this.clock.elapsedTime
      for (const cb of this.callbacks) cb(t, dt)
      this.controls.update()
      this.renderer.render(this.scene, this.camera)
      requestAnimationFrame(loop)
    }
    loop()
  }
}

/** Narrow (phone) viewport? */
export const isNarrow = (): boolean => window.innerWidth < 640

/** A pill-bar chip group; returns a setter for the active index. */
export function addChips(bar: HTMLElement, labels: string[], active: number, onPick: (i: number) => void): (i: number) => void {
  const chips = labels.map((label, i) => {
    const b = document.createElement('button')
    b.className = 'g-chip' + (i === active ? ' on' : '')
    b.textContent = label
    b.addEventListener('click', () => { set(i); onPick(i) })
    bar.appendChild(b)
    return b
  })
  const set = (i: number) => chips.forEach((c, j) => c.classList.toggle('on', i === j))
  return set
}

export function addSep(bar: HTMLElement): void {
  const s = document.createElement('span')
  s.className = 'g-sep'
  bar.appendChild(s)
}

export function addRange(bar: HTMLElement, label: string, min: number, max: number, step: number, value: number, onInput: (v: number) => void): HTMLInputElement {
  const wrap = document.createElement('label')
  wrap.style.cssText = 'display:flex;align-items:center;gap:8px'
  const l = document.createElement('span')
  l.className = 'g-label'
  l.textContent = label
  const r = document.createElement('input')
  r.type = 'range'
  r.className = 'g-range'
  r.min = String(min); r.max = String(max); r.step = String(step); r.value = String(value)
  r.addEventListener('input', () => onInput(parseFloat(r.value)))
  wrap.append(l, r)
  bar.appendChild(wrap)
  return r
}

export function addPlay(bar: HTMLElement, playing: boolean, onToggle: (playing: boolean) => void): (p: boolean) => void {
  const b = document.createElement('button')
  b.className = 'g-play'
  let state = playing
  const draw = () => { b.textContent = state ? '❚❚' : '▶'; b.title = state ? 'Pause' : 'Play' }
  draw()
  b.addEventListener('click', () => { state = !state; draw(); onToggle(state) })
  bar.appendChild(b)
  return (p: boolean) => { state = p; draw() }
}
