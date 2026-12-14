import './study.css'
export const mint = '#72ebd0',
  gold = '#ffd187',
  rose = '#ff869a',
  blue = '#92baff',
  muted = '#7996ac'
export const el = (id: string) => document.getElementById(id)!
export type Pair = [number, number]
export function study(
  opts: {
    title: string
    subtitle: string
    link: string
    back: string
    names: string[]
    panels: string[]
    controls: string
    math: string
  },
  load: (i: number) => number,
  show: (j: number) => void,
) {
  document.title = opts.title + ' · Steve Trettel'
  document.body.innerHTML = `<main><header>${opts.back}<button id="math">The mathematics</button>${opts.link}</header>
 <article><div><h1>${opts.title}</h1><div id="sub">${opts.subtitle}</div></div><div class="tools"><select aria-label="Example" id="choose">${opts.names.map((s) => '<option>' + s + '</option>').join('')}</select>${opts.controls}</div></article>
 <section>${opts.panels.map((s, i) => '<figure><figcaption>' + s + '</figcaption><canvas aria-label="' + s + '" id="plot' + i + '"></canvas><div id="info' + i + '"></div></figure>').join('')}</section>
 <footer><button id="play">Play</button><input aria-label="Branch sample" type="range" id="position" min="0"><output id="index"></output></footer><div id="readout"></div>
 <dialog><form method="dialog"><button>Close</button></form>${opts.math}</dialog></main>`
  const select = el('choose') as HTMLSelectElement,
    slider = el('position') as HTMLInputElement
  let timer = 0
  function stop() {
    clearInterval(timer)
    timer = 0
    el('play').textContent = 'Play'
  }
  function seek(j: number) {
    slider.value = String(j)
    el('index').textContent = +slider.value + 1 + ' / ' + (+slider.max + 1)
    show(+slider.value)
  }
  function reset(fraction = 0.5) {
    stop()
    const count = load(select.selectedIndex)
    slider.max = String(count - 1)
    seek(Math.round(fraction * (count - 1)))
  }
  el('play').onclick = () => {
    if (timer) {
      stop()
      return
    }
    if (slider.value === slider.max) seek(0)
    el('play').textContent = 'Pause'
    timer = window.setInterval(
      () => {
        seek(+slider.value + 1)
        if (slider.value === slider.max) stop()
      },
      Math.max(55, 9000 / (+slider.max || 1)),
    )
  }
  slider.oninput = () => {
    stop()
    seek(+slider.value)
  }
  el('math').onclick = () => {
    stop()
    document.querySelector('dialog')!.showModal()
  }
  select.onchange = () => {
    history.replaceState(null, '', '#' + select.selectedIndex)
    reset()
  }
  function preset() {
    const i = Number(location.hash.slice(1))
    select.selectedIndex = opts.names[i] ? i : 0
    reset()
  }
  preset()
  window.addEventListener('hashchange', preset)
  new ResizeObserver(() => show(+slider.value)).observe(el('plot0'))
  return {
    reset: () => reset(+slider.value / (+slider.max || 1)),
    go: (j: number) => {
      stop()
      seek(j)
    },
  }
}
export function plot(
  i: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  xLabel: string,
  yLabel: string,
  equal = false,
) {
  const c = el('plot' + i) as HTMLCanvasElement
  const w = c.clientWidth,
    h = c.clientHeight,
    d = Math.min(devicePixelRatio, 2)
  c.width = Math.round(w * d)
  c.height = Math.round(h * d)
  const g = c.getContext('2d')!
  g.scale(d, d)
  const sx = (w - 52) / (x1 - x0),
    sy = (h - 78) / (y1 - y0)
  const dx = equal ? Math.min(sx, sy) : sx,
    dy = equal ? dx : sy
  const xy = ([x, y]: Pair): Pair => [
    w / 2 + dx * (x - (x0 + x1) / 2),
    h / 2 - 7 - dy * (y - (y0 + y1) / 2),
  ]
  function line(ps: Pair[], color: string, width = 1.6, dash = false) {
    g.beginPath()
    ps.forEach((p) => g.lineTo(...xy(p)))
    g.lineJoin = 'round'
    g.lineCap = 'round'
    g.lineWidth = width
    g.strokeStyle = color
    g.setLineDash(dash ? [4, 5] : [])
    g.stroke()
    g.setLineDash([])
  }
  function dot(p: Pair, color: string, r = 4) {
    g.beginPath()
    g.arc(...xy(p), r, 0, 2 * Math.PI)
    g.fillStyle = color
    g.fill()
  }
  function mark(p: Pair, color = gold) {
    g.shadowColor = color
    g.shadowBlur = 12
    dot(p, color, 6)
    g.shadowBlur = 0
    dot(p, '#101f2b', 3)
    dot(p, 'white', 1.5)
  }
  g.font = '11px system-ui'
  g.fillStyle = '#a1b6c9'
  g.textAlign = 'center'
  for (let j = 0; j <= 4; j++) {
    const x = x0 + ((x1 - x0) * j) / 4,
      y = y0 + ((y1 - y0) * j) / 4
    line(
      [
        [x, y0],
        [x, y1],
      ],
      '#bfdfff19',
      1,
    )
    line(
      [
        [x0, y],
        [x1, y],
      ],
      '#bfdfff19',
      1,
    )
    if (j % 2 === 0) {
      const [a, b] = xy([x, y])
      g.fillText(String(+x.toFixed(3)), a, xy([0, y0])[1] + 16)
      g.textAlign = 'right'
      g.fillText(String(+y.toFixed(3)), xy([x0, 0])[0] - 4, b + 3, 22)
      g.textAlign = 'center'
    }
  }
  g.fillStyle = '#c8deeb'
  g.font = 'italic 14px Georgia'
  g.fillText(yLabel, w / 2, 15)
  g.fillText(xLabel, w / 2, h - 3)
  return { g, xy, line, dot, mark, w, h }
}
