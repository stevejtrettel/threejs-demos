import '../_shared/equations/study.css'
import './style.css'
import type { Request, Row } from './compare.ts'
document.title = 'Discrete Laplacian · Solver study'
document.body.innerHTML = `<main>
<header><a href="../drum-modes/">← Drum modes</a> <a href="../spectrum/">Large eigenproblems →</a> CPU · Float64 <a href="../pressure-flow/">Pressure projection →</a></header>
<article><div><h1>Discrete Laplacian</h1><div id="sub">−Δₕ u = f &nbsp; · &nbsp; u = 0 on the boundary</div></div>
<div class="tools">
<select id="domain" aria-label="Domain"><option>Cut drum</option><option>Square</option></select>
<select id="size" aria-label="Intervals"><option>64</option><option selected>128</option><option>256</option><option>512</option><option>1024</option></select>
<select id="load" aria-label="Load"><option value="manufactured">Known solution</option><option value="point">Point source</option><option value="uniform">Uniform load</option></select>
<button id="run">Run again</button></div></article>
<div class="results"><figure><figcaption>Solution · u</figcaption><canvas aria-label="Computed solution"></canvas><div id="field"></div></figure>
<div class="report"><h2 id="count"></h2>
<div class="scroll"><table><thead><tr><th>Solver</th><th>Setup ms</th><th>Solve ms</th><th>Steps</th><th>MiB</th><th>Residual</th><th>Error</th></tr></thead><tbody></tbody></table></div>
<p id="state" role="status"></p>
<p>Each row uses the same load. Select a solver to inspect its field. Times show the median of three fresh solves after one warm-up. MiB counts reusable solver arrays. Residual and solution error are relative ℓ² norms.</p>
<details><summary>How the comparison works</summary>
<p>The five-point stencil stores no matrix. CSR stores its nonzero coefficients and column indices. CG minimizes the quadratic energy using conjugate directions. All iterative methods target a relative residual of 10⁻⁸, checked with the original stencil.</p>
<p>V-cycle CG uses a multigrid correction on the enclosing square. Masked V-cycle CG respects the drum cut on every level. The discrete sine transform solves the square directly. Sine CG uses that square inverse to precondition the cut problem.</p>
<p>The known solution gives a load by applying the discrete operator. The point source shows one column of its inverse. Uniform load uses h² at each interior site. All fields have a linear color scale from zero to their maximum.</p></details>
</div></div></main>`
const select = (id: string) => document.getElementById(id) as HTMLSelectElement
const body = document.querySelector('tbody')!,
  state = document.getElementById('state')!
let worker: Worker | undefined
function start() {
  worker?.terminate()
  const n = Number(select('size').value),
    hole = !select('domain').selectedIndex,
    source = select('load').value as Request['source']
  body.replaceChildren()
  document.getElementById('count')!.textContent = n + ' × ' + n + ' intervals'
  state.textContent = 'Running in a worker…'
  const canvas = document.querySelector('canvas')!
  canvas.width = canvas.height = n + 1
  document.getElementById('field')!.textContent = ''
  function field(row: Row, tr: HTMLTableRowElement) {
    for (const r of body.rows) r.classList.toggle('selected', r === tr)
    let peak = 0
    for (const v of row.x) peak = Math.max(v, peak)
    const g = canvas.getContext('2d')!,
      pixels = g.createImageData(n + 1, n + 1)
    row.x.forEach((v, i) => {
      const t = Math.max(0, v / (peak || 1)),
        a = Math.min(1, t * 1.7),
        b = Math.max(0, (t - 0.55) / 0.45)
      pixels.data[4 * i] = 9 + 53 * a + 193 * b
      pixels.data[4 * i + 1] = 23 + 174 * a + 33 * b
      pixels.data[4 * i + 2] = 38 + 155 * a - 72 * b
      pixels.data[4 * i + 3] = 255
    })
    g.putImageData(pixels, 0, 0)
    document.getElementById('field')!.textContent = row.method + ' · peak ' + peak.toPrecision(5)
  }
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  worker = w
  w.onerror = (e) => {
    state.textContent = e.message
  }
  w.onmessage = (e: MessageEvent<Row | null>) => {
    if (worker !== w) return
    const r = e.data
    if (!r) {
      w.terminate()
      state.textContent =
        n > 256 ? 'Above 256 intervals the slower baselines are skipped.' : 'Comparison complete.'
      return
    }
    document.getElementById('count')!.textContent = r.active.toLocaleString() + ' unknowns'
    const tr = body.insertRow(),
      button = document.createElement('button')
    button.textContent = r.method
    button.onclick = () => field(r, tr)
    tr.insertCell().append(button)
    for (const s of [
      r.setup.toFixed(2),
      r.ms.toFixed(2),
      r.method === 'Sine inverse' ? '—' : String(r.iterations),
      (r.bytes / 2 ** 20).toFixed(2),
      r.residual.toExponential(1),
      r.error?.toExponential(1) ?? '—',
    ])
      tr.insertCell().textContent = s
    if (r.status !== 'converged') button.textContent += ' · ' + r.status
    if (body.rows.length === 1) field(r, tr)
  }
  w.postMessage({ n, hole, source })
}
document.querySelectorAll('select').forEach((s) => (s.onchange = start))
document.getElementById('run')!.onclick = start
start()
