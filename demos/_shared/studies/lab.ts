// Shared page controls for the PDE studies. No solver or scene ownership.
import './lab.css'
import { button, icon, rings } from './icons.ts'

export function tabs(id: string, title: string, names: string[]) {
  return `<section><div>${title}</div><nav id="${id}" aria-label="${title}">${names.map(name => '<button>' + name + '</button>').join('')}</nav></section>`
}
export function slider(
  id: string,
  title: string,
  min: number,
  max: number,
  value: number,
  step = 1,
) {
  return `<label><span>${title}<output id="${id}Out"></output></span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`
}
export function lab(options: {
  title: string
  description: string
  sidebar: string
  controls: string
  math: string
  hint: string
}) {
  const root = document.createElement('main')
  root.className = 'lab dark'
  root.innerHTML = `
    <header><div class="brand">${rings(7, 0)}Steve Trettel</div>
    <div class="tools">${button('theme', 'sun', 'Light mode')}${button('hide', 'expand', 'Hide controls')}</div></header>
    <section class="intro"><h1>${options.title}</h1><p>${options.description}</p>
    <button id="why">${icon('info')}The mathematics</button>
    <div class="settings">${options.sidebar}</div></section>
    <section class="stage"><canvas id="art" aria-label="${options.hint}"></canvas>
    <div class="info"><span id="hint">${options.hint}</span><span id="stats"></span></div></section>
    <div class="controls">${button('reset', 'reset', 'Restart')}${options.controls}${button('play', 'pause', 'Pause')}</div>
    ${button('show', 'restore', 'Show controls')}
    <dialog><form method="dialog">${button('close', 'close', 'Close')}</form>${options.math}</dialog>
    <div role="status">Preparing study…</div>`
  document.body.append(root)
  document.title = root.querySelector('h1')!.textContent + ' · Steve Trettel'
  const el = (id: string) => root.querySelector<HTMLElement>('#' + id)!
  const input = (id: string) => el(id) as HTMLInputElement
  const value = (id: string) => input(id).valueAsNumber
  const status = root.querySelector<HTMLElement>('[role=status]')!
  const canvas = root.querySelector('canvas')!
  const play = el('play')
  let playing = true,
    dirty = true
  function toggle(on: boolean) {
    playing = on
    play.innerHTML = icon(on ? 'pause' : 'play')
    play.title = on ? 'Pause' : 'Play'
    play.setAttribute('aria-label', play.title)
    dirty = true
  }
  play.onclick = () => toggle(!playing)
  el('why').onclick = () => root.querySelector('dialog')!.showModal()
  el('theme').onclick = () => {
    const dark = root.classList.toggle('dark')
    el('theme').innerHTML = icon(dark ? 'sun' : 'moon')
    el('theme').title = dark ? 'Light mode' : 'Dark mode'
    el('theme').setAttribute('aria-label', el('theme').title)
    dirty = true
  }
  el('show').onclick = el('hide').onclick = () => {
    root.classList.toggle('clean')
    dirty = true
  }
  function select(id: string, index: number) {
    Array.from(el(id).querySelectorAll('button')).forEach((b, j) =>
      b.setAttribute('aria-pressed', String(index === j)),
    )
    dirty = true
  }
  function bind(id: string, change: (index: number) => void, index = 0) {
    select(id, index)
    Array.from(el(id).querySelectorAll('button')).forEach(
      (b, j) =>
        (b.onclick = () => {
          select(id, j)
          change(j)
        }),
    )
  }
  function output(id: string, label = String(value(id))) {
    const s = input(id)
    el(id + 'Out').textContent = label
    s.style.setProperty('--progress', (100 * (value(id) - +s.min)) / (+s.max - +s.min) + '%')
  }
  for (const i of root.querySelectorAll('input')) {
    output(i.id)
    i.addEventListener('input', () => {
      output(i.id)
      dirty = true
    })
  }
  new ResizeObserver(() => (dirty = true)).observe(canvas)
  function start(draw: (seconds: number) => void) {
    let last = 0
    function frame(now: number) {
      const dt = playing && last ? Math.min(0.05, (now - last) / 1000) : 0
      last = now
      if (playing || dirty) {
        dirty = false
        draw(dt)
        status.hidden = true
      }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }
  return {
    root,
    canvas,
    status,
    el,
    input,
    value,
    output,
    bind,
    select,
    start,
    toggle,
    invalidate() {
      dirty = true
    },
  }
}
