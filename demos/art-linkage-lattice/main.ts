/**
 * art-linkage-lattice — inside ℳ⁴_L, the configuration surface of the four-bar closed chain,
 * repeated without end: the surface lives in the 3-torus, so in θ-space it is triply periodic,
 * and the camera stands inside the lattice.
 *
 * The surface is { R = 1 }, R(θ) = |L − e^{iθ₁} − e^{iθ₂} − e^{iθ₃}|, as in
 * shader-demos/shaders/m4-implicit, but with no box: the field is periodic, so the march runs on.
 * It is exact: each component of ∇R is (X sin θₖ + Y cos θₖ)/R with |·| ≤ 1, so |∇R| ≤ √3 and
 * |R − 1|/√3 is a safe distance to step (sphere tracing with a true bound).
 *
 * Path traced in the fragment shader, progressively: a camera-borne lamp (a small sphere, sampled
 * directly with shadow rays), a glowing fog that gives depth and fills the tunnels with soft light,
 * diffuse + glossy bounces, a thin-lens camera. Samples accumulate in a float texture; Export
 * renders the full size in tiles, each accumulated to the export sample count.
 *
 * Colour: the height of the middle hinge, Im p₂ = sin θ₁ + sin θ₂, with the themes of
 * demos/art-linkage-pair (Pastel, Museum, Plaster). Joint work with Edmund Harriss, Aaron Abrams
 * and Dave Bachmann. Page shell: math-art kit, flat pieces (kit/flat.ts).
 */
import { type LCH, colorControls } from 'math-art-kit/color'
import { type FlatRenderer, type FlatView, mountFlatPiece } from 'math-art-kit/flat'
import { chips, foldLast } from 'math-art-kit/render-panel'
import type { ControlPanel } from 'math-art-kit/studio'

// ── state ─────────────────────────────────────────────────────────────────────

type Theme = 'pastel' | 'museum' | 'plaster'
const state = {
  L: 1.7,
  /** Camera position in θ-space (one cell is 2π across) and direction (yaw, pitch). */
  pos: [-3.0, -2.95, -3.05] as [number, number, number], // near θ = (π, π, π): the roomiest point (R = L + 3)
  yaw: 0.6,
  pitch: 0.25,
  lens: 24, // mm, 35 mm-equivalent (vertical: 24 mm frame height)
  aperture: 0, // thin-lens radius (θ units); 0 = pinhole
  focus: 3,
  fog: 0.03, // per θ unit
  fogColor: [0.95, 0.012, 85] as LCH,
  fogGlow: 0.55,
  lamp: 16,
  lampColor: [0.94, 0.05, 70] as LCH,
  exposure: 1,
  bounces: 4,
  liveSamples: 256,
  exportSamples: 512,
  roughness: 0.35,
  gloss: 0.25,
  band: false,
  bandWidth: 0.012,
  above: [0.6, 0.16, 355] as LCH,
  below: [0.6, 0.13, 205] as LCH,
  line: [0.92, 0.04, 80] as LCH,
  bandColor: [0.42, 0.12, 28] as LCH,
}
let theme: Theme = 'pastel'
const THEMES: Record<Theme, { label: string; apply: () => void }> = {
  pastel: {
    label: 'Pastel',
    apply: () => Object.assign(state, {
      band: false, above: [0.6, 0.16, 355], below: [0.6, 0.13, 205], line: [0.92, 0.04, 80],
      fogColor: [0.95, 0.012, 85], lampColor: [0.94, 0.05, 70], roughness: 0.35, gloss: 0.25,
    }),
  },
  museum: {
    label: 'Museum',
    apply: () => Object.assign(state, {
      band: false, above: [0.7, 0.14, 76], below: [0.38, 0.13, 22], line: [0.54, 0.13, 46],
      fogColor: [0.32, 0.03, 60], lampColor: [0.92, 0.08, 70], roughness: 0.4, gloss: 0.35,
    }),
  },
  plaster: {
    label: 'Plaster',
    apply: () => Object.assign(state, {
      band: true, bandWidth: 0.008, above: [0.93, 0.035, 70], below: [0.9, 0.03, 235], line: [0.95, 0.014, 90], bandColor: [0.42, 0.12, 28],
      fogColor: [0.9, 0.008, 90], lampColor: [0.97, 0.02, 85], roughness: 0.85, gloss: 0.05,
    }),
  },
}

/** Bumped on any change: the live picture starts accumulating again. */
let version = 0

// ── colour ───────────────────────────────────────────────────────────────────

/** OKLCH → linear sRGB (clamped). */
function linear([Lc, C, hDeg]: LCH): [number, number, number] {
  const h = (hDeg * Math.PI) / 180
  const a = C * Math.cos(h), b = C * Math.sin(h)
  const l = (Lc + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (Lc - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (Lc - 0.0894841775 * a - 1.291485548 * b) ** 3
  const cl = (x: number) => Math.max(0, Math.min(1, x))
  return [cl(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), cl(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), cl(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)]
}

/** Camera basis from yaw/pitch: right, up, back (the camera looks along −back). */
function basis(): number[] {
  const cy = Math.cos(state.yaw), sy = Math.sin(state.yaw), cp = Math.cos(state.pitch), sp = Math.sin(state.pitch)
  const fwd = [sy * cp, sp, -cy * cp]
  const right = [cy, 0, sy]
  const up = [right[1]! * fwd[2]! - right[2]! * fwd[1]!, right[2]! * fwd[0]! - right[0]! * fwd[2]!, right[0]! * fwd[1]! - right[1]! * fwd[0]!]
  return [...right, ...up, -fwd[0]!, -fwd[1]!, -fwd[2]!] // column-major mat3
}

// ── shaders ──────────────────────────────────────────────────────────────────

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`

const TRACE = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uPrev;
uniform vec2 uRes, uOff;
uniform int uFrame;
uniform float uL;
uniform vec3 uCam;
uniform mat3 uRot;
uniform float uTanHalf, uAperture, uFocus;
uniform float uFog, uFogGlow;
uniform vec3 uFogColor;
uniform float uLamp;
uniform vec3 uLampColor;
uniform int uBounces;
uniform float uRough, uGloss;
uniform vec3 uAbove, uBelow, uLine, uBand;
uniform int uBandOn;
uniform float uBandW;
out vec4 outColor;

const float PI = 3.14159265359;

// ── random (PCG) ──
uint seed;
uint pcg() { seed = seed * 747796405u + 2891336453u; uint w = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u; return (w >> 22u) ^ w; }
float rnd() { return float(pcg()) / 4294967296.0; }

// ── the surface: R = 1 ──
vec2 XY(vec3 p) { return vec2(uL - cos(p.x) - cos(p.y) - cos(p.z), sin(p.x) + sin(p.y) + sin(p.z)); }
float g(vec3 p) { return length(XY(p)) - 1.0; } // |grad| <= sqrt 3
vec3 nrm(vec3 p) {
  vec2 q = XY(p);
  return normalize(vec3(q.x * sin(p.x) + q.y * cos(p.x), q.x * sin(p.y) + q.y * cos(p.y), q.x * sin(p.z) + q.y * cos(p.z)));
}
// sphere trace with the true bound; returns distance or -1
float trace(vec3 ro, vec3 rd, float tmax) {
  float t = 0.0;
  for (int i = 0; i < 700; i++) {
    float d = g(ro + rd * t);
    if (abs(d) < 2e-5) return t;
    t += abs(d) * 0.5773503;
    if (t > tmax) return -1.0;
  }
  return -1.0;
}

// ── colour: height of the middle hinge ──
vec3 albedo(vec3 p) {
  float u = (sin(p.x) + sin(p.y) + 2.0) / 4.0;
  if (uBandOn == 1) {
    float a = abs(u - 0.5);
    if (a < uBandW) return uBand;
    vec3 side = u < 0.5 ? uBelow : uAbove;
    return mix(uLine, side, smoothstep(uBandW * 1.8, 0.5, a));
  }
  float t = clamp((4.0 * u - 2.0) / 1.1, -1.0, 1.0);
  float w = pow(abs(t), 0.8);
  return mix(uLine, t >= 0.0 ? uAbove : uBelow, w);
}

vec3 cosineDir(vec3 n) {
  float a = 2.0 * PI * rnd(), r = sqrt(rnd());
  vec3 t = normalize(abs(n.x) > 0.5 ? cross(n, vec3(0, 1, 0)) : cross(n, vec3(1, 0, 0)));
  vec3 b = cross(n, t);
  return normalize(t * r * cos(a) + b * r * sin(a) + n * sqrt(max(0.0, 1.0 - r * r)));
}
vec3 jitter(vec3 v, float s) {
  vec3 q = vec3(rnd(), rnd(), rnd()) * 2.0 - 1.0;
  return normalize(v + s * q);
}

void main() {
  vec2 px = gl_FragCoord.xy + uOff;
  seed = uint(px.x) * 1973u + uint(px.y) * 9277u + uint(uFrame) * 26699u | 1u;
  pcg(); pcg();

  // camera ray (thin lens)
  vec2 uv = (px + vec2(rnd(), rnd()) - 0.5 * uRes) / uRes.y;
  vec3 dirC = normalize(vec3(uv * 2.0 * uTanHalf, -1.0));
  vec3 ro = uCam, rd = uRot * dirC;
  if (uAperture > 0.0) {
    vec3 focusPt = uCam + rd * (uFocus / -dirC.z);
    float a = 2.0 * PI * rnd(), r = uAperture * sqrt(rnd());
    ro = uCam + uRot * vec3(r * cos(a), r * sin(a), 0.0);
    rd = normalize(focusPt - ro);
  }
  // the lamp rides with the camera: a little up and to the left
  vec3 lampPos = uCam + uRot * vec3(-0.25, 0.35, 0.1);
  const float lampR = 0.12;

  float tmax = uFog > 0.0 ? 6.0 / uFog : 60.0; // beyond: fog only (transmittance < 0.25%)
  vec3 col = vec3(0), thr = vec3(1);
  for (int b = 0; b < 8; b++) {
    if (b > uBounces) break;
    float t = trace(ro, rd, tmax);
    float dist = t < 0.0 ? tmax : t;
    float Tr = exp(-uFog * dist);
    col += thr * (1.0 - Tr) * uFogColor * uFogGlow; // the fog glows: soft light from every direction
    if (t < 0.0) { col += thr * Tr * uFogColor * uFogGlow; break; }
    thr *= Tr;
    vec3 p = ro + rd * t;
    vec3 n = nrm(p);
    if (dot(n, rd) > 0.0) n = -n;
    vec3 alb = albedo(p);
    vec3 po = p + n * 4e-4;

    // direct light from the lamp (a small sphere), with a shadow ray
    vec3 lp = lampPos + lampR * normalize(vec3(rnd(), rnd(), rnd()) * 2.0 - 1.0);
    vec3 ld = lp - po; float ll = length(ld); ld /= ll;
    float cosl = dot(n, ld);
    if (cosl > 0.0 && trace(po, ld, ll) < 0.0) {
      vec3 h = normalize(ld - rd);
      float spec = uGloss * pow(max(dot(n, h), 0.0), mix(400.0, 8.0, uRough));
      col += thr * uLamp * uLampColor * exp(-uFog * ll) / (ll * ll) * cosl * (alb * (1.0 - uGloss) / PI + spec);
    }

    // next bounce: glossy (Fresnel-weighted) or diffuse
    float fres = uGloss + (1.0 - uGloss) * pow(1.0 - max(dot(n, -rd), 0.0), 5.0) * uGloss;
    if (rnd() < fres) {
      rd = jitter(reflect(rd, n), uRough * uRough);
      if (dot(rd, n) < 0.0) rd = reflect(rd, n);
    } else {
      rd = cosineDir(n);
      thr *= alb;
    }
    ro = po;
  }
  vec4 prev = texelFetch(uPrev, ivec2(gl_FragCoord.xy), 0);
  outColor = prev + vec4(col, 1.0);
}`

const SHOW = `#version 300 es
precision highp float;
uniform sampler2D uAcc;
uniform float uExposure;
out vec4 outColor;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec4 a = texelFetch(uAcc, ivec2(gl_FragCoord.xy), 0);
  vec3 c = a.rgb / max(a.a, 1.0) * uExposure;
  c = aces(c);
  c = mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  outColor = vec4(c, 1.0);
}`

// ── renderer ─────────────────────────────────────────────────────────────────

function compile(gl: WebGL2RenderingContext, frag: string): WebGLProgram {
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
    return s
  }
  const p = gl.createProgram()!
  gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT))
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, frag))
  gl.bindAttribLocation(p, 0, 'aPos')
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link')
  return p
}

let created = 0
let requestMore: () => void = () => {}
let showStatus: (s: string) => void = () => {}

function createRenderer(gl: WebGL2RenderingContext): FlatRenderer {
  const live = created++ === 0 // the kit makes the viewport's renderer first
  gl.getExtension('EXT_color_buffer_float')
  const trace = compile(gl, TRACE), show = compile(gl, SHOW)
  const vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const U = (p: WebGLProgram) => new Proxy({} as Record<string, WebGLUniformLocation | null>, { get: (_, k: string) => gl.getUniformLocation(p, k) })
  const ut = U(trace), us = U(show)

  let tex: WebGLTexture[] = [], fbo: WebGLFramebuffer[] = [], tw = 0, th = 0
  let n = 0, seen = -1, frame = 0
  function targets(w: number, h: number): void {
    if (w === tw && h === th) return
    for (const t of tex) gl.deleteTexture(t)
    for (const f of fbo) gl.deleteFramebuffer(f)
    tex = []; fbo = []
    for (let i = 0; i < 2; i++) {
      const t = gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, null)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      const f = gl.createFramebuffer()!
      gl.bindFramebuffer(gl.FRAMEBUFFER, f)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
      tex.push(t); fbo.push(f)
    }
    tw = w; th = h
    n = 0
  }
  function clear(): void {
    for (const f of fbo) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
    }
    n = 0
  }
  function pass(view: FlatView): void {
    const src = n % 2, dst = 1 - src
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[dst]!)
    gl.viewport(0, 0, view.w, view.h)
    gl.useProgram(trace)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, tex[src]!)
    gl.uniform1i(ut.uPrev!, 0)
    gl.uniform2f(ut.uRes!, view.fullW, view.fullH)
    gl.uniform2f(ut.uOff!, view.x0, view.y0)
    gl.uniform1i(ut.uFrame!, frame++)
    gl.uniform1f(ut.uL!, state.L)
    gl.uniform3f(ut.uCam!, ...state.pos)
    gl.uniformMatrix3fv(ut.uRot!, false, basis())
    gl.uniform1f(ut.uTanHalf!, 12 / state.lens) // vertical: 24 mm frame
    gl.uniform1f(ut.uAperture!, state.aperture)
    gl.uniform1f(ut.uFocus!, state.focus)
    gl.uniform1f(ut.uFog!, state.fog)
    gl.uniform1f(ut.uFogGlow!, state.fogGlow)
    gl.uniform3f(ut.uFogColor!, ...linear(state.fogColor))
    gl.uniform1f(ut.uLamp!, state.lamp)
    gl.uniform3f(ut.uLampColor!, ...linear(state.lampColor))
    gl.uniform1i(ut.uBounces!, state.bounces)
    gl.uniform1f(ut.uRough!, state.roughness)
    gl.uniform1f(ut.uGloss!, state.gloss)
    gl.uniform3f(ut.uAbove!, ...linear(state.above))
    gl.uniform3f(ut.uBelow!, ...linear(state.below))
    gl.uniform3f(ut.uLine!, ...linear(state.line))
    gl.uniform3f(ut.uBand!, ...linear(state.bandColor))
    gl.uniform1i(ut.uBandOn!, state.band ? 1 : 0)
    gl.uniform1f(ut.uBandW!, state.bandWidth)
    gl.bindVertexArray(vao)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    n++
  }
  function present(view: FlatView): void {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, view.w, view.h)
    gl.useProgram(show)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, tex[n % 2]!)
    gl.uniform1i(us.uAcc!, 0)
    gl.uniform1f(us.uExposure!, state.exposure)
    gl.bindVertexArray(vao)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  return {
    draw(view) {
      targets(view.w, view.h)
      if (live) {
        if (seen !== version) { seen = version; clear() }
        pass(view)
        present(view)
        showStatus(`${n} samples`)
        if (n < state.liveSamples) requestMore()
        return
      }
      // export tile: accumulate the export sample count, then present
      clear()
      for (let k = 0; k < state.exportSamples; k++) {
        pass(view)
        if (k % 4 === 3) gl.finish() // keep each submission short (GPU watchdog)
      }
      present(view)
    },
  }
}

let status = { set: (_: string) => {} }
showStatus = (s) => status.set(s)

// ── page ─────────────────────────────────────────────────────────────────────

mountFlatPiece({
  title: 'Inside the linkage lattice',
  fileName: () => `linkage-lattice-L${state.L.toFixed(2).replace('.', '_')}`,
  createRenderer,
  attach(canvas, changed) {
    requestMore = changed
    // drag to look around; wheel to move forward and back
    let last: { x: number; y: number } | null = null
    canvas.addEventListener('pointerdown', (e) => { last = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId) })
    canvas.addEventListener('pointermove', (e) => {
      if (!last) return
      state.yaw += (e.clientX - last.x) * 0.004
      state.pitch = Math.max(-1.5, Math.min(1.5, state.pitch - (e.clientY - last.y) * 0.004))
      last = { x: e.clientX, y: e.clientY }
      version++
      changed()
    })
    canvas.addEventListener('pointerup', () => (last = null))
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault()
      const b = basis()
      const step = -Math.sign(e.deltaY) * 0.08
      for (let i = 0; i < 3; i++) state.pos[i] = state.pos[i]! - b[6 + i]! * step
      version++
      changed()
    }, { passive: false })
  },
  controls(panel: ControlPanel, changed: () => void) {
    const bump = () => { version++; changed() }
    const t = panel.tab('Lattice')
    t.section('Surface')
    t.label('', 'Drag the picture to look around; scroll to move forward and back.')
    t.slider('Distance between the pins (L)', { min: 1.2, max: 3.9, step: 0.005, value: state.L }, (v) => ((state.L = v), bump()))
    t.section('Camera')
    ;(['Across (θ₁)', 'Up (θ₂)', 'Deep (θ₃)'] as const).forEach((label, i) =>
      t.slider(label, { min: -Math.PI, max: Math.PI, step: 0.005, value: state.pos[i]! }, (v) => ((state.pos[i] = v), bump())),
    )
    chips(t, 'Lens (mm)', [14, 18, 24, 35, 50, 85].map((mm) => ({ label: `${mm}`, value: mm })), state.lens, (v) => ((state.lens = v), bump()))
    t.slider('Depth of field (aperture)', { min: 0, max: 0.2, step: 0.001, value: state.aperture }, (v) => ((state.aperture = v), bump()))
    t.slider('Focus distance', { min: 0.3, max: 15, step: 0.05, value: state.focus }, (v) => ((state.focus = v), bump()))
    t.section('Light')
    t.slider('Fog (how fast the lattice fades)', { min: 0, max: 0.4, step: 0.002, value: state.fog }, (v) => ((state.fog = v), bump()))
    t.slider('Fog glow', { min: 0, max: 3, step: 0.01, value: state.fogGlow }, (v) => ((state.fogGlow = v), bump()))
    t.slider('Lamp brightness', { min: 0, max: 30, step: 0.1, value: state.lamp }, (v) => ((state.lamp = v), bump()))
    t.slider('Exposure', { min: 0.2, max: 4, step: 0.01, value: state.exposure }, (v) => ((state.exposure = v), changed()))
    t.section('Quality')
    status = t.label('', '')
    t.slider('Samples (live)', { min: 16, max: 4096, step: 16, value: state.liveSamples }, (v) => ((state.liveSamples = v), changed()))
    t.slider('Samples per pixel (export)', { min: 16, max: 4096, step: 16, value: state.exportSamples }, (v) => (state.exportSamples = v))
    t.slider('Bounces', { min: 1, max: 7, step: 1, value: state.bounces }, (v) => ((state.bounces = v), bump()))
    foldLast(t)

    const look = panel.tab('Look')
    function buildLook(): void {
      look.page.replaceChildren()
      look.section('Theme')
      chips(look, '', (Object.keys(THEMES) as Theme[]).map((k) => ({ label: THEMES[k].label, value: k })), theme, (k) => {
        theme = k
        THEMES[k].apply()
        bump()
        buildLook()
      })
      look.section('Surface')
      look.slider('Roughness', { min: 0.02, max: 1, step: 0.01, value: state.roughness }, (v) => ((state.roughness = v), bump()))
      look.slider('Gloss', { min: 0, max: 1, step: 0.01, value: state.gloss }, (v) => ((state.gloss = v), bump()))
      colorControls(look, 'Middle hinge above the base', state.above, bump)
      colorControls(look, 'Middle hinge below the base', state.below, bump)
      colorControls(look, 'Middle hinge on the base line', state.line, bump)
      look.toggle('Height colours as a painted band on the line', state.band, (v) => ((state.band = v), bump()))
      colorControls(look, 'Painted band', state.bandColor, bump)
      look.section('Light')
      colorControls(look, 'Fog colour', state.fogColor, bump)
      colorControls(look, 'Lamp colour', state.lampColor, bump)
    }
    buildLook()
  },
})

export {}
