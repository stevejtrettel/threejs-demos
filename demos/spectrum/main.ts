import '../_shared/equations/study.css'
import './style.css'
import { exact, splitting, methods, type Options, type spectrum } from './model.ts'
import type { Step } from './block.ts'
document.title = 'Low modes · Discrete Laplacian'
document.body.innerHTML = `<main>
<header><a href="../laplacian/">← Laplacian solves</a><a href="../ddg/">Mesh geometry →</a><button id="why">The mathematics</button><a href="../drum-modes/">Strike a drum →</a></header>
<article><div><h1>Low modes</h1><div id="sub">K u = λ M u</div></div>
<div class="tools">
<select aria-label="Shape" id="shape"><option>Cut drum</option><option selected>Square</option></select>
<select aria-label="Density" id="density"><option>Uniform mass</option><option>Heavy patch</option></select>
<select aria-label="Intervals" id="size">${[32, 64, 128, 256, 512, 1024].map((n) => '<option ' + (n === 128 ? 'selected' : '') + '>' + n + '</option>').join('')}</select>
<select aria-label="Mode count" id="count"><option>3 modes</option><option selected>6 modes</option><option>10 modes</option></select>
<select aria-label="Correction" id="method">${methods.map((m) => '<option>' + m + '</option>').join('')}</select>
<button id="run">Stop</button></div></article>
<p role="status" id="status"></p>
<div id="grid"></div>
<div id="mix" hidden><label>Rotate modes 2 and 3 <input type="range" min="0" max="180" value="0" step="any" id="angle"></label><output id="degrees"></output> <button id="align">Align with mass patch</button><p id="split"></p></div>
<p id="check"></p>
<dialog><form method="dialog"><button>Close</button></form><h2>One block of modes</h2>
<p>Pin the outer rim and all cut sites to zero. K is the positive five-point Laplacian divided by h². M is diagonal. Choose a heavy patch to raise the density from 1 to a peak of 7 near (0.28, 0.60).</p>
<p>Work with v = √M u. The symmetric operator M⁻¹ᐟ² K M⁻¹ᐟ² can be applied without storing a matrix. Start with a reproducible random block and two extra vectors. At each step, minimize the Rayleigh quotients in the span of the current modes, their preconditioned residuals and the previous search directions. Only the projected matrix is diagonalized.</p>
<p>Compare one symmetric geometric multigrid cycle, an inverse solve to relative tolerance 10⁻⁸ (direct sine inversion on the square), and raw residuals. On the heavy membrane the correction is scaled by √M on both sides.</p>
<p>Stop when every requested relative residual ‖Ku − λMu‖ / ‖λMu‖ is at most 10⁻⁶, or after 60 steps. A small residual checks a discrete eigenpair. Refinement tests the grid approximation. Increasing the block size helps check for missed modes.</p>
<p>Each field uses its own maximum amplitude. Teal and gold indicate opposite signs. Eigenvectors can flip sign. On the uniform square, rotate the repeated pair to see how different bases span the same space. The reported residuals refer to the original vectors.</p><p>Align with mass patch chooses the basis predicted for an infinitesimal increase in density. For M = I + εD, take the two orthonormal modes as columns of U. The eigenvalues of −λ UᵀDU give the two slopes. Their eigenvectors select the combinations. Heavy patch reruns the full problem at ε = 1, beyond the linear prediction.</p></dialog></main>`
const el = (id: string) => document.getElementById(id)!
const select = (id: string) => el(id) as HTMLSelectElement
const angle = el('angle') as HTMLInputElement
const status = el('status'),
  gallery = el('grid')
let worker: Worker | undefined
function stop() {
  worker?.terminate()
  worker = undefined
  el('run').textContent = 'Run again'
}
function paint(c: HTMLCanvasElement, v: Float64Array, u?: Float64Array, t = 0) {
  const w = Math.sqrt(v.length)
  c.width = c.height = w
  const g = c.getContext('2d')!,
    img = g.createImageData(w, w)
  const a = Math.cos(t),
    b = Math.sin(t)
  const value = (i: number) => a * v[i]! + b * (u?.[i] ?? 0)
  let peak = 0
  for (let i = 0; i < v.length; i++) peak = Math.max(peak, Math.abs(value(i)))
  for (let i = 0; i < v.length; i++) {
    const x = value(i) / (peak || 1),
      s = Math.sqrt(Math.abs(x))
    img.data[4 * i] = 8 + s * (x > 0 ? 246 : 85)
    img.data[4 * i + 1] = 22 + s * (x > 0 ? 175 : 210)
    img.data[4 * i + 2] = 36 + s * (x > 0 ? 65 : 183)
    img.data[4 * i + 3] = 255
  }
  g.putImageData(img, 0, 0)
}
function start() {
  stop()
  const n = +select('size').value,
    hole = !select('shape').selectedIndex,
    weighted = !!select('density').selectedIndex
  const countMenu = select('count')
  for (const opt of countMenu.options) opt.disabled = n >= 1024 && parseInt(opt.text) > 3
  if (n >= 1024) countMenu.selectedIndex = 0
  const count = parseInt(countMenu.value),
    method = methods[select('method').selectedIndex]!
  const opts: Options = { n, count, weighted, hole, method }
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  worker = w
  el('run').textContent = 'Stop'
  gallery.replaceChildren()
  el('check').textContent = ''
  el('mix').hidden = true
  angle.oninput = null
  el('align').onclick = null
  status.textContent = 'Preparing the trial block…'
  w.onerror = (e) => {
    if (worker === w) {
      stop()
      status.textContent = e.message
    }
  }
  w.onmessage = (
    event: MessageEvent<{ step?: Step; result: ReturnType<typeof spectrum>; ms: number }>,
  ) => {
    if (w !== worker) return
    const { step, result: r, ms } = event.data
    if (step) {
      status.textContent =
        'Iteration ' +
        step.iteration +
        ' · largest relative residual ' +
        Math.max(...step.errors).toExponential(2)
      return
    }
    stop()
    const values = exact(n, count)
    status.textContent =
      r.active.toLocaleString() +
      ' unknowns · ' +
      (r.converged ? 'converged' : 'tolerance missed') +
      ' · ' +
      (r.history.length - 1) +
      ' iterations · ' +
      Math.round(ms) +
      ' ms · ' +
      r.corrections +
      ' corrections' +
      (r.inner ? ' · ' + r.inner + ' inner CG steps' : '')
    const canvases = r.modes.map((m, i) => {
      const fig = document.createElement('figure')
      fig.innerHTML =
        '<figcaption>' +
        (i + 1) +
        ' &nbsp; λ = ' +
        m.lambda.toFixed(5) +
        '</figcaption><canvas aria-label="Mode ' +
        (i + 1) +
        '"></canvas><div>Residual ' +
        m.error.toExponential(2) +
        '</div>'
      gallery.append(fig)
      const canvas = fig.querySelector('canvas')!
      paint(canvas, m.field)
      return canvas
    })
    if (!hole && !weighted) {
      const error = Math.max(...r.modes.map((m, i) => Math.abs(m.lambda / values[i]!.value - 1)))
      el('check').textContent =
        'Largest relative eigenvalue error against the discrete sine spectrum · ' +
        error.toExponential(2)
      if (r.converged) {
        el('mix').hidden = false
        angle.value = '0'
        el('degrees').textContent = '0°'
        const split = splitting(n, r.modes[1]!.lambda, r.modes[1]!.field, r.modes[2]!.field)
        el('split').textContent =
          'Predicted slopes dλ/dε at zero patch strength · ' +
          split.slopes.map((x) => x.toFixed(5)).join(' and ')
        el('align').onclick = () => {
          angle.value = String(((split.angle * 180) / Math.PI + 180) % 180)
          rotate()
        }
        angle.oninput = rotate
        function rotate() {
          const t = (+angle.value * Math.PI) / 180
          el('degrees').textContent = (+angle.value).toFixed(1) + '°'
          paint(canvases[1]!, r.modes[1]!.field, r.modes[2]!.field, t)
          paint(canvases[2]!, r.modes[2]!.field, r.modes[1]!.field, -t)
        }
      }
    }
  }
  w.postMessage(opts)
}
el('why').onclick = () => document.querySelector('dialog')!.showModal()
el('run').onclick = () => {
  if (worker) {
    stop()
    status.textContent = 'Stopped'
  } else start()
}
document.querySelectorAll('select').forEach((s) => (s.onchange = start))
start()
