import { palettes } from '../../../demos/_shared/studies/palettes.ts'
import url from '../../../demos/falling-triangles/escape.bin?url'
import { stride, warning } from '../../../demos/falling-triangles/compute.ts'
import { archive, fold, fromChart, height, toChart, type Pick } from '../../../demos/falling-triangles/map.ts'
import { orbit as orbitView } from '../../../demos/falling-triangles/orbit.ts'
import { cell, pending, side } from '../../../demos/falling-triangles/survey.ts'
import { background, page } from './page.ts'
import type { tasks } from './triangles.tasks.ts'

const bin = await (await fetch(url)).arrayBuffer(), data = archive(bin)
const work = background<typeof tasks>(() => new Worker(new URL('./triangles.tasks.ts', import.meta.url), { type: 'module' }))

const p = page({ title: 'Falling <i>triangles</i>', about: 'Release three equal masses from rest. Which one escapes? Hover for a short preview, click to pin and keep integrating.' })
const start = p.input<Pick>('start', data.read({ u: 142/512, v: -170/512 })!), pinned = p.input('pinned', false)
const center = p.input<Pick | null>('survey center', null)

// Three background calculations with three lifetimes.
const chart = p.choice('Chart', ['disk', 'triangle'] as const), name = p.choice('Palette', ['Lagoon', 'Iris', 'Ember'] as const)
const theme = p.step('theme', [name], n => { const c = palettes[n].light; return { dark: false, colors: [c.curve, c.stops[1], c.probe] as [string, string, string] } })
const request = p.step('request', [chart, theme], (chart, t) => ({ ...t, chart })), bytes = p.input('archive', bin)
const image = p.task('atlas', [bytes, request], work, 'atlas')
const orbit = p.task('orbit', [start], work, 'orbit', { more: pinned })
const codes = p.task('survey', [center], work, 'survey', { skip: c => c === null })

// The map
const fig = document.createElement('figure'); fig.className = 'plane atlas'; fig.innerHTML = '<canvas width="1000" height="1000"></canvas><figcaption></figcaption>'; p.figures.append(fig)
const canvas = fig.querySelector('canvas')!, g = canvas.getContext('2d')!, d = 900/side
const box = (c: 'disk' | 'triangle') => c === 'disk' ? [900, 900] as const : [450/height, 900] as const
const bitmap = p.step('bitmap', [image], ({ out, w, h }) => { const c = new OffscreenCanvas(w, h); c.getContext('2d')!.putImageData(new ImageData(out as any, w, h), 0, 0); return c })
const where = p.step('where', [start, center, chart], (s, o, c) => { if (o) { const k = 4096*900/side; return [500 + (s.u - o.u)*k, 500 - (s.v - o.v)*k] as const }
  const [x, y] = toChart(s, c), [w, h] = box(c); return [500 + w*(c === 'disk' ? x/2 : 2*x - .5), 500 - h*(c === 'disk' ? y/2 : y/height - .5)] as const })
const base = p.step('map', [bitmap, codes, chart, theme], (b, codes, c, t) => { const [w, h] = box(c)
  const layer = new OffscreenCanvas(1000, 1000), g = layer.getContext('2d')!
  if (!codes) g.drawImage(b, 500 - w/2, 500 - h/2, w, h)
  else codes.forEach((k: number, i: number) => { g.fillStyle = k < 3 ? t.colors[k]! : k === 3 ? '#b3b4ac' : '#dae1de'; g.fillRect(50 + i%side*d, 50 + Math.floor(i/side)*d, d + .5, d + .5) })
  return layer })
p.step('marker', [base, where, pinned], (b, [x, y], pin) => { g.clearRect(0, 0, 1000, 1000); g.drawImage(b, 0, 0)
  for (const [c, w] of [['#0b172a', 11], ['#fff', 5]] as const) { g.beginPath(); g.arc(x, y, pin ? 16 : 12, 0, 7); g.strokeStyle = c; g.lineWidth = w; g.stroke() } })
function read(e: MouseEvent): Pick | null { const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left)*1000/r.width, y = (e.clientY - r.top)*1000/r.height, o = center.value
  if (o) { const i = Math.floor((x - 50)/d), j = Math.floor((y - 50)/d), body = codes.ready && codes.value && i >= 0 && j >= 0 && i < side && j < side ? codes.value[j*side + i]! : pending; return body >= pending ? null : { ...cell(o, i, j), body, time: null } }
  const [w, h] = box(chart.value), a = (x - 500)/w, b = (500 - y)/h, q = chart.value === 'disk' ? fromChart(2*a, 2*b, 'disk') : fromChart((a + .5)/2, (b + .5)*height, 'triangle'); return q && data.read(q) }
const go = (q: Pick | null) => { if (q && (q.u !== start.value.u || q.v !== start.value.v)) start.set(q); return !!q }
canvas.onpointermove = e => { if (!pinned.value) go(read(e)) }
canvas.onclick = e => { const q = read(e); if (pinned.value && q && q.u === start.value.u && q.v === start.value.v) pinned.set(false); else if (go(q)) pinned.set(true) }

// The orbit, drawn by the original view
const stack = document.createElement('figure'); stack.className = 'space'; stack.innerHTML = '<div class="stack"><canvas></canvas><canvas></canvas></div>'; p.figures.append(stack)
const [paths, art] = [...stack.querySelectorAll('canvas')] as [HTMLCanvasElement, HTMLCanvasElement]
const scene = await orbitView(art, paths, p.invalidate); p.onDispose(() => scene.dispose())
p.step('orbit colours', [theme], t => scene.paint(t, false))
let time = 0, limit = 0
p.step('release', [start], () => { time = 0 })
p.step('orbit frame', [orbit], o => { scene.set(o.rows); limit = o.rows.at(-stride) ?? 0; time = Math.min(time, limit) })
p.tick(dt => { time = Math.min(limit, time + dt*limit/14) })
p.onFrame(() => { if (orbit.ready) { const o = orbit.value; scene.draw(time, warning(o.differences, time), o.reason === 'diverged' && time >= limit) } })

p.button('Refine here', () => center.set(center.value ? null : start.value))
p.step('fold', [chart], c => { if (c === 'triangle') queueMicrotask(() => go(data.read(fold(start.value)))) })
p.readout('Survey', [start], s => s.body >= 3 ? 'unresolved' : 'body ' + (s.body + 1) + ' escapes')
p.readout('Live', [start, orbit], (s, o) => { const t = (o.rows.at(-stride) ?? 0).toFixed(1)
  return o.reason === 'escape' ? (s.body < 3 && s.body !== o.body ? 'disagrees with survey' : `body ${o.body + 1} outgoing at t = ${t}`) : o.reason === 'diverged' ? `runs diverge at t = ${t}` : `agreed through t = ${t}` })
p.readout('Refined', [codes], c => c ? c.filter((x: number) => x < pending || x === 255).length + ' / ' + side*side : '—')
Object.assign(window, { p, start, pinned, center, chart, palette: name, orbit, codes, image, data, scene })
if (import.meta.hot) import.meta.hot.dispose(() => p.dispose())
