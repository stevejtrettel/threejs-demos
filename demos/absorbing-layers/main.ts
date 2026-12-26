import { lab, tabs, slider } from '../_shared/studies/lab.ts'
import { plot } from '../_shared/studies/plot.ts'
import { packet } from './quantum.ts'
import { experiment, edge, probe } from './model.ts'
const page = lab({
  title: 'Let waves <em>leave</em>',
  description:
    'Send the same packet into three boundaries. A probe listens for what comes back. Open the mathematics panel to change the damping profile.',
  sidebar:
    tabs('layer', 'Boundary strip', ['Reveal', 'Hide']) +
    tabs('detail', 'Experiment', ['Echo', 'Stretch', 'Quantum']) +
    tabs('gain', 'Echo magnification', ['1×', '10×', '100×']),
  controls:
    slider('angle', 'Angle', 0, 60, 45) +
    slider('width', 'Width', 8, 96, 36, 2) +
    slider('sigma', 'Damping', 0, 1, 0.45, 0.01),
  hint: 'Drag across the plot to scrub',
  math: `<h2>A transparent interface</h2>
  <p>Use a power law for the damping ramp, from linear to quintic.</p>
  ${slider('power', 'Ramp power', 1, 5, 3)}
  <p>Quantum compares a hard wall with abrupt and gradual complex absorbing potentials (CAPs). Crank–Nicolson advances iψₜ = −ψₓₓ/2 − iWψ. The transverse phase factors out. The angle selects normal momentum 0.6 cos θ. The plots show real parts, with the magnitude of the complex echo below. Echo measures amplitude. Reflected probability would require a separate calculation.</p><p>A wall pins pressure to zero. A sponge damps pressure alone at rate 2σ. A perfectly matched layer (PML) stretches the normal coordinate for a harmonic wave with time factor e⁻ⁱʷᵗ.</p>
  <div class="formula">x̃ = x + i ∫ σ(s) ds / ω<br>eⁱᵏˣ → eⁱᵏˣ exp(−k ∫ σ / ω)</div>
  <p>The stretch panel shows imaginary distance at ω = 0.32. The curve integrates the selected ramp. In time, split pressure into normal and transverse contributions and damp both normal pressure and normal velocity at rate σ. Matching their rates preserves the normal impedance.</p>
  <p>These are pressure slices at y = 0 of a transverse cosine mode. The angle sets its central wave vector. Staggered leapfrog advances each run, including a longer reference domain. Echo is the difference at the dashed probe divided by peak incident pressure. Percentages are peak amplitudes over the full recording. Magnification clips large signals. The outer wall, finite grid and grazing components can still return a signal.</p>`,
})
const { value, canvas, el } = page
const { begin, label, line, curve, ctx } = plot(canvas)
let data: ReturnType<typeof experiment> | ReturnType<typeof packet>,
  quantum = false,
  time = 0,
  hidden = false,
  stretch = false,
  gain = 1
function restart() {
  time = 0
  data = (quantum ? packet : experiment)(
    value('angle'),
    value('width'),
    value('sigma'),
    value('power'),
  )
  page.output('angle', value('angle') + '°')
  page.invalidate()
}
page.bind('layer', k => (hidden = !!k))
page.bind('detail', k => {
  stretch = k === 1
  if (quantum !== (k === 2)) {
    quantum = k === 2
    restart()
  }
  el('gain')
    .querySelectorAll('button')
    .forEach(b => (b.disabled = stretch))
})
page.bind('gain', k => (gain = 10 ** k))
for (const id of ['angle', 'width', 'sigma', 'power']) page.input(id).oninput = restart
el('reset').onclick = () => {
  time = 0
  page.invalidate()
}
function scrub(e: PointerEvent) {
  const box = canvas.getBoundingClientRect()
  time =
    Math.min(1, Math.max(0, (((e.clientX - box.left) / box.width) * 640 - 24) / 592)) *
    (data.frames - 1)
  page.toggle(false)
}
canvas.onpointerdown = e => {
  canvas.setPointerCapture(e.pointerId)
  scrub(e)
}
canvas.onpointermove = e => {
  if (canvas.hasPointerCapture(e.pointerId)) scrub(e)
}
const colors = ['#ff9369', '#ffdc86', '#54e4d1']
restart()
page.start(dtReal => {
  begin()
  const { frames, results, end, dt } = data
  time = (time + (dtReal * frames) / 9) % frames
  const j = Math.floor(time),
    length = hidden ? edge : end
  const x = 24 + (592 * edge) / length,
    xp = 24 + (592 * probe) / length
  if (!hidden) {
    ctx.fillStyle = '#23344a'
    ctx.fillRect(x, 0, 616 - x, 401)
    for (let i = edge; i < end; i++) {
      const h = 42 * value('sigma') * ((i - edge) / (end - edge)) ** value('power')
      line(24 + (592 * i) / end, 401, 24 + (592 * i) / end, 401 - h, '#7e99b2')
    }
  }
  ctx.setLineDash([4, 5])
  line(xp, 0, xp, 400, '#768ca2')
  ctx.setLineDash([])
  results.forEach(({ method, snapshots, peak }, i) => {
    const y = 82 + 129 * i,
      c = colors[i]!
    label(method, 24, y - 50, c)
    label((100 * peak).toFixed(3) + '% echo', 616, y - 50, '#d5e1ee', true)
    line(24, y, 616, y)
    curve(snapshots.subarray(j * end, j * end + length), y, 48, c)
  })
  line(0, 402, 640, 402)
  if (stretch) {
    label('Imaginary distance inside the PML', 24, 443)
    const max = (value('width') * value('sigma')) / ((value('power') + 1) * 0.32)
    label(max.toFixed(2), 616, 443, colors[2], true)
    line(24, 598, 616, 598)
    curve(
      Array.from({ length: 201 }, (_, i) => (max * (i / 200) ** (value('power') + 1)) / 75),
      598,
      132,
      colors[2]!,
    )
    label('Interface', 24, 625)
    label('Outer wall', 616, 625, undefined, true)
  } else {
    label('Reflected signal  ·  ' + gain + '×', 24, 443)
    label('Probe at x = ' + probe, 616, 443, undefined, true)
    line(24, 531, 616, 531)
    results.forEach(({ echo }, i) =>
      curve(
        echo.map(x => x * gain),
        531,
        72,
        colors[i]!,
      ),
    )
    line(24 + (592 * j) / (frames - 1), 455, 24 + (592 * j) / (frames - 1), 610, '#f5f6ff')
    label('0', 24, 627)
    label('Time →', 290, 627)
    label(((frames - 1) * dt).toFixed(0), 616, 627, undefined, true)
  }
  el('stats').textContent = 't = ' + (j * dt).toFixed(1)
})
