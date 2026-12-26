import './style.css'
import {
  critical,
  det,
  inverse,
  land,
  newton,
  region,
  markerRadius,
  distance,
  type Point,
} from './model.ts'
document.title = 'How many rays? · Steve Trettel'
document.body.innerHTML = `<main>
<header><div><small>GEOMETRIC OPTICS &nbsp; / &nbsp; 01</small><h1>How many <em>rays?</em></h1></div>
<div class="actions"><a id="compare" href="../implicit-curves/">Curve at this height ↗</a><button id="math">The mathematics</button></div></header>
<div class="plots">
<section><h2>Launch plane <span id="count"></span></h2><canvas id="source" tabindex="0" aria-label="Move the Newton seed with arrow keys"></canvas>
<footer><span><b class="plus">●</b> Positive &nbsp; <b class="minus">●</b> Negative</span><span id="result"></span></footer></section>
<section><h2>Screen <span id="coords"></span></h2><canvas id="screen" tabindex="0" aria-label="Move the receiver with arrow keys"></canvas>
<footer><span>Drag · Shift + arrows for fine steps</span><span id="mark"></span></footer></section>
</div>
<div class="controls">
<div>Receiver<nav id="where"><button>Inside</button><button>Fold</button><button>Cusp</button><button>Outside</button></nav></div>
<div>Screen<nav id="view"><button>Light</button><button>Grid</button><button>Both</button></nav></div>
<div>Newton seed · drag on launch plane<nav id="solve"><button>Off</button><button>Full</button><button>Damped</button></nav></div>
<label>Focus a &nbsp; <output id="val"></output><input type="range" id="focus" min=".55" max="1.08" step=".01" value="1"></label>
</div>
<dialog><form method="dialog"><button>Close</button></form>
<h2>A map with three cusps</h2>
<p>Think of a thin phase plate sending parallel rays to a screen. In this idealized model the landing map is the gradient of x³/3 − xy² + a(x² + y²).</p>
<p class="eq">u = x² − y² + 2ax &nbsp; · &nbsp; v = 2(a − x)y</p>
<p>On the gold circle det DF = 4(a² − x² − y²) vanishes. Its image is the caustic. Try Grid to see how the lines fold back. Light bins uniformly distributed launch samples with a small blur. Brightness is compressed for display.</p>
<p>Drag the receiver through a smooth fold. Two preimages of opposite orientation meet, then disappear. At a cusp three coincide. The count shows distinct numerical roots. When roots crowd together, a magnified inset shows their separation. The white center of the receiver determines which side of the gold curve you are on. Shift + arrow keys moves the focused marker in steps of 0.002. Very close roots can be numerically unresolved.</p>
<p>To find them, rotate by a multiple of 120° to keep v away from zero, substitute y = v / (2(a − x)) and split the resulting quartic at its derivative roots. Check each answer against both original equations. The center is handled analytically.</p>
<p>Click the launch plane to try Newton from a single seed. The white path connects the iterates. Damping halves the step until the residual decreases. A small residual near a fold can still leave appreciable position error. Paths beyond the frame are clipped.</p>
</dialog></main>`
const el = (id: string) => document.getElementById(id)!
const canvas = (id: string) => el(id) as HTMLCanvasElement
const left = canvas('source'),
  right = canvas('screen')
const W = 1000,
  launch = 3.7,
  screen = 3.46
const amber = '#ffc377',
  teal = '#63f0df',
  blue = '#88acff'
let a = 1,
  view = 0,
  solve = 0,
  preset = 0,
  seed = { x: 1.88, y: 1.78 },
  target = { x: 0.42, y: 0.35 }
const light = document.createElement('canvas')
light.width = light.height = 640
// Accumulate uniform area on the launch square independently of the inverse solver.
// One jittered sample in each stratum avoids regular grid interference.
function expose() {
  const w = light.width,
    c = light.getContext('2d')!,
    img = c.createImageData(w, w)
  const bins = new Float32Array(w * w),
    n = 1600
  let state = 435
  const jitter = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 2 ** 32
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (((i + jitter()) / n) * 2 - 1) * launch,
        y = (((j + jitter()) / n) * 2 - 1) * launch
      const q = land({ x, y }, a)
      const u = ((1 + q.x / screen) * w) / 2,
        v = ((1 - q.y / screen) * w) / 2
      if (u >= 0 && v >= 0 && u < w && v < w) {
        const k = Math.floor(u) + w * Math.floor(v)
        bins[k] = bins[k]! + 1
      }
    }
  const tmp = bins.slice()
  for (const stride of [1, w]) {
    for (let i = 0; i < bins.length; i++) {
      const coord = stride === 1 ? i % w : Math.floor(i / w)
      let sum = 0,
        total = 0
      for (let k = -3; k <= 3; k++)
        if (coord + k >= 0 && coord + k < w) {
          const weight = [20, 15, 6, 1][Math.abs(k)]!
          sum += weight * bins[i + k * stride]!
          total += weight
        }
      tmp[i] = sum / total
    }
    bins.set(tmp)
  }
  bins.forEach((b, i) => {
    const z = Math.log1p(0.21 * b)
    img.data[4 * i] = 6 + 40 * z * z
    img.data[4 * i + 1] = 19 + 97 * z
    img.data[4 * i + 2] = 38 + 124 * z - 18 * z * z
    img.data[4 * i + 3] = 255
  })
  c.putImageData(img, 0, 0)
}
function draw() {
  const link = el('compare') as HTMLAnchorElement
  link.href = '../implicit-curves/?focus=' + a + '&height=' + target.y
  const rays = inverse(target, a)
  const run = newton(seed, target, a, solve === 2)
  const side = region(target, a)
  const expected = { Inside: 4, Outside: 2, Fold: 3, Cusp: 2 }[side]
  const resolved = rays.length === expected
  el('count').textContent = resolved
    ? rays.length + ' distinct rays'
    : 'Near fold · count unresolved'
  el('coords').textContent = '(' + target.x.toFixed(3) + ', ' + target.y.toFixed(3) + ')'
  el('mark').textContent =
    side === 'Fold'
      ? 'Fold · double root'
      : side === 'Cusp'
        ? 'Cusp · triple root'
        : side + ' caustic'
  el('result').textContent = solve
    ? run.status + ' · ' + (run.path.length - 1) + ' steps · ' + run.err.toExponential(1)
    : 'Gold · critical circle'
  el('val').textContent = a.toFixed(2)
  for (const source of [true, false]) {
    const panel = source ? left : right,
      r = source ? launch : screen
    const c = panel.getContext('2d')!
    const size = Math.max(1, Math.round(panel.clientWidth * Math.min(2, devicePixelRatio)))
    if (panel.width !== size || panel.height !== size) panel.width = panel.height = size
    c.setTransform(size / W, 0, 0, size / W, 0, 0)
    c.fillStyle = '#09172a'
    c.fillRect(0, 0, W, W)
    if (!source && view !== 1) c.drawImage(light, 0, 0, W, W)
    const pos = (p: Point) => [((1 + p.x / r) * W) / 2, ((1 - p.y / r) * W) / 2] as const
    function stroke(points: Point[], color: string, width: number) {
      c.strokeStyle = color
      c.lineWidth = width
      c.beginPath()
      for (const p of points) c.lineTo(...pos(p))
      c.stroke()
    }
    function dot(p: Point, color: string, size: number, fill = true) {
      c.beginPath()
      c.arc(...pos(p), size, 0, 2 * Math.PI)
      c.strokeStyle = fill ? '#09172a' : color
      c.lineWidth = Math.min(4, size * 0.25)
      if (fill) {
        c.fillStyle = color
        c.fill()
      }
      c.stroke()
    }
    const map = (p: Point) => (source ? p : land(p, a))
    if (source || view !== 0) {
      for (let i = -14; i <= 14; i++)
        for (const vertical of [false, true]) {
          const points = Array.from({ length: source ? 2 : 161 }, (_, j) => {
            const t = ((2 * j) / (source ? 1 : 160) - 1) * launch
            return map(vertical ? { x: i / 4, y: t } : { x: t, y: i / 4 })
          })
          stroke(
            points,
            i === 0 ? '#92c8eeaa' : i % 4 === 0 ? '#79b8d675' : '#77adc735',
            i === 0 ? 2.3 : 1.65,
          )
        }
    }
    const boundary = Array.from({ length: 901 }, (_, i) =>
      map(critical((2 * Math.PI * i) / 900, a)),
    )
    c.shadowBlur = 10
    c.shadowColor = '#ffb96199'
    stroke(boundary, amber, 3.5)
    c.shadowBlur = 0
    if (source) {
      if (solve) {
        stroke(run.path, '#ffffffaf', 2.5)
        for (const p of run.path) dot(p, '#fff', 6)
        dot(seed, '#fff', 16, false)
      }
      const scale = W / (2 * r)
      const singular = side === 'Fold' || side === 'Cusp'
      const tint = (p: Point) =>
        singular && Math.abs(det(p, a)) < 1e-6 ? amber : det(p, a) > 0 ? teal : blue
      let gap = Infinity,
        center = { x: 0, y: 0 }
      for (const p of rays) {
        dot(p, tint(p), markerRadius(p, rays, scale))
        for (const q of rays)
          if (q !== p && distance(p, q) < gap) {
            gap = distance(p, q)
            center = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }
          }
      }
      // A detail window preserves the actual positions on the main plot.
      if (gap > 0 && gap * scale < 34) {
        const zoom = 90 / (gap * scale)
        const anchor = {
          x: center.x > 0 ? -r * 0.71 : r * 0.71,
          y: center.y > 0 ? -r * 0.71 : r * 0.71,
        }
        dot(center, '#fff', 36, false)
        const [ax, ay] = pos(anchor)
        c.save()
        c.beginPath()
        c.arc(ax, ay, 118, 0, 2 * Math.PI)
        c.fillStyle = '#09172a'
        c.fill()
        c.strokeStyle = '#a9c1d2'
        c.lineWidth = 2
        c.stroke()
        c.clip()
        const magnify = (p: Point) => ({
          x: anchor.x + (p.x - center.x) * zoom,
          y: anchor.y + (p.y - center.y) * zoom,
        })
        c.beginPath()
        c.arc(...pos(magnify({ x: 0, y: 0 })), a * zoom * scale, 0, 2 * Math.PI)
        c.strokeStyle = amber
        c.lineWidth = 3
        c.stroke()
        for (const p of rays) dot(magnify(p), tint(p), 14)
        c.restore()
        c.font = '26px system-ui'
        c.fillStyle = '#dceaf5'
        c.textAlign = 'center'
        c.fillText('Detail · ' + zoom.toFixed(1) + '×', ax, ay + (ay < W / 2 ? 152 : -133))
      }
    } else {
      dot(target, '#fff', 18, false)
      dot(target, 'white', 3)
    }
  }
}
function select(id: string, k: number) {
  el(id)
    .querySelectorAll('button')
    .forEach((b, i) => b.setAttribute('aria-pressed', String(i === k)))
}
function bind(id: string, change: (k: number) => void) {
  select(id, 0)
  el(id)
    .querySelectorAll('button')
    .forEach(
      (b, i) =>
        (b.onclick = () => {
          select(id, i)
          change(i)
          draw()
        }),
    )
}
function locate() {
  if (preset === 0) target = { x: 0.42 * a * a, y: 0.35 * a * a }
  if (preset === 1 || preset === 2) target = land(critical(preset === 1 ? -0.772 : 0, a), a)
  if (preset === 3) target = { x: -1.82 * a * a, y: 0.32 * a * a }
}
bind('where', i => {
  preset = i
  locate()
})
bind('view', i => (view = i))
bind('solve', i => (solve = i))
for (const panel of [left, right]) {
  const source = panel === left,
    r = source ? launch : screen
  function move(p: Point) {
    const clamp = (x: number) => Math.max(-r, Math.min(r, x))
    const q = { x: clamp(p.x), y: clamp(p.y) }
    if (source) {
      seed = q
      solve = solve || 1
      select('solve', solve)
    } else {
      target = q
      preset = -1
      select('where', -1)
    }
    draw()
  }
  function drag(e: PointerEvent) {
    const box = panel.getBoundingClientRect()
    move({
      x: r * ((2 * (e.clientX - box.left)) / box.width - 1),
      y: r * (1 - (2 * (e.clientY - box.top)) / box.height),
    })
  }
  panel.onpointerdown = e => {
    panel.setPointerCapture(e.pointerId)
    drag(e)
  }
  panel.onpointermove = e => {
    if (panel.hasPointerCapture(e.pointerId)) drag(e)
  }
  panel.onkeydown = e => {
    const p = source ? seed : target,
      k = e.key,
      h = e.shiftKey ? 0.002 : 0.04
    if (!k.startsWith('Arrow')) return
    e.preventDefault()
    move({
      x: p.x + h * (Number(k === 'ArrowRight') - Number(k === 'ArrowLeft')),
      y: p.y + h * (Number(k === 'ArrowUp') - Number(k === 'ArrowDown')),
    })
  }
  new ResizeObserver(draw).observe(panel)
}
const focus = el('focus') as HTMLInputElement
const query = new URLSearchParams(location.search)
if (query.has('focus')) {
  focus.value = query.get('focus')!
  a = focus.valueAsNumber
  locate()
}
let frame = 0
focus.oninput = () => {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    a = focus.valueAsNumber
    locate()
    expose()
    draw()
  })
}
el('math').onclick = () => document.querySelector('dialog')!.showModal()
expose()
draw()
