import {
  archive,
  fold,
  fromChart,
  height,
  toChart,
  type Chart,
  type Pick,
  type Point,
} from './map.ts'
import { side, cell, pending, outside, pitch } from './survey.ts'
import type { Theme } from './raster.ts'

export function atlas(
  canvas: HTMLCanvasElement,
  bin: ArrayBuffer,
  change: (p: Pick, live: boolean) => void,
  status: (zoom: number, progress: number | null) => void,
  onPin: (locked: boolean) => void,
) {
  const data = archive(bin)
  const raster = new Worker(new URL('./raster.worker.ts', import.meta.url), { type: 'module' })
  const image = document.createElement('canvas')
  const detail = document.createElement('canvas')
  let chart: Chart = 'disk',
    ready = false,
    detailed = false,
    revision = 0,
    timer = 0
  let theme: Theme,
    zoom = 1,
    dx = 0,
    dy = 0
  const initial = { u: 142 / 512, v: -170 / 512 }
  let selected = data.read(initial)!
  let survey: Worker | undefined, origin: Point | undefined, codes: Uint8Array | undefined
  const ctx = canvas.getContext('2d')!
  const size = 1000
  canvas.width = canvas.height = 1400
  ctx.setTransform(1.4, 0, 0, 1.4, 0, 0)
  const dims = () => (chart === 'disk' ? ([900, 900] as const) : ([450 / height, 900] as const))
  function screen(p: Point) {
    const [x, y] = toChart(p, chart)
    const [w, h] = dims()
    return [
      500 + dx + w * zoom * (chart === 'disk' ? x / 2 : 2 * x - 0.5),
      500 + dy - h * zoom * (chart === 'disk' ? y / 2 : y / height - 0.5),
    ] as const
  }
  function read(x: number, y: number) {
    if (origin && codes) {
      const i = Math.floor(((x - 50) * side) / 900),
        j = Math.floor(((y - 50) * side) / 900)
      if (i < 0 || j < 0 || i >= side || j >= side) return null
      const body = codes[j * side + i]!
      return body >= pending ? null : { ...cell(origin, i, j), body, time: null }
    }
    const [w, h] = dims()
    const a = (x - 500 - dx) / (w * zoom),
      b = (500 + dy - y) / (h * zoom)
    const p =
      chart === 'disk'
        ? fromChart(a * 2, b * 2, chart)
        : fromChart((a + 0.5) / 2, (b + 0.5) * height, chart)
    return p && data.read(p)
  }
  function circle(x: number, y: number, r: number) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * Math.PI)
  }
  // Draw and hit-test the same marker, including in the local survey.
  function marker() {
    if (!origin) return screen(selected)
    const scale = 900 / side / pitch
    return [500 + (selected.u - origin.u) * scale, 500 - (selected.v - origin.v) * scale] as const
  }
  function onMarker(x: number, y: number, type: string) {
    const [mx, my] = marker()
    const radius = Math.max(
      21,
      ((type === 'touch' ? 22 : 14) * size) / canvas.getBoundingClientRect().width,
    )
    return Math.hypot(x - mx, y - my) <= radius
  }
  function draw() {
    if (!theme) return
    const { dark, colors } = theme
    const line = dark ? '#e3efff' : '#1b3348'
    const [w, h] = dims()
    ctx.clearRect(0, 0, size, size)
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(30, 30, 940, 940, 28)
    ctx.clip()
    if (codes && origin) {
      const d = 900 / side
      for (let i = 0; i < codes.length; i++) {
        const code = codes[i]!
        if (code === outside) continue
        ctx.fillStyle =
          code === pending
            ? dark
              ? '#1f2b3c'
              : '#dae1de'
            : code === 3
              ? dark
                ? '#474c60'
                : '#b3b4ac'
              : colors[code]!
        ctx.fillRect(50 + (i % side) * d, 50 + Math.floor(i / side) * d, d + 0.5, d + 0.5)
      }
    } else if (ready) {
      ctx.imageSmoothingEnabled = zoom < 2
      ctx.imageSmoothingQuality = 'high'
      if (detailed) ctx.drawImage(detail, 0, 0, 1000, 1000)
      else
        ctx.drawImage(
          image,
          500 + dx - (w * zoom) / 2,
          500 + dy - (h * zoom) / 2,
          w * zoom,
          h * zoom,
        )
    }
    ctx.restore()
    ctx.save()
    ctx.strokeStyle = line
    ctx.lineWidth = 1.6
    ctx.globalAlpha = 0.55
    if (!origin && zoom === 1 && chart === 'disk') {
      circle(500, 500, 451)
      ctx.stroke()
      for (let i = 0; i < 144; i++) {
        const a = (i * Math.PI) / 72,
          c = Math.cos(a),
          s = Math.sin(a),
          r = i % 12 ? 465 : 477
        ctx.beginPath()
        ctx.moveTo(500 + c * 459, 500 + s * 459)
        ctx.lineTo(500 + c * r, 500 + s * r)
        ctx.stroke()
      }
    }
    if (!origin && zoom === 1 && chart === 'triangle') {
      ctx.fillStyle = line
      ctx.font = 'italic 38px Georgia,serif'
      ctx.textAlign = 'center'
      ctx.globalAlpha = 0.95
      ctx.fillText('L', 500 - w / 2, 39)
      ctx.fillText('E', 500 - w / 2, 990)
      ctx.fillText('B', 500 + w / 2, 990)
    }
    ctx.restore()
    const [x, y] = marker()
    if (x < 30 || x > 970 || y < 30 || y > 970) return
    ctx.save()
    ctx.strokeStyle = '#0b172a'
    ctx.lineWidth = 11
    circle(x, y, 15)
    ctx.stroke()
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 5
    ctx.stroke()
    circle(x, y, locked ? 8 : 3)
    ctx.fillStyle = '#fff'
    ctx.fill()
    ctx.restore()
  }
  function paint(p: Theme) {
    theme = p
    raster.postMessage({ ...p, chart, bin: revision === 0 ? bin : undefined, revision: ++revision })
    scheduleDetail()
    draw()
  }
  function scheduleDetail() {
    clearTimeout(timer)
    detailed = false
    if (zoom > 1)
      timer = window.setTimeout(() => {
        raster.postMessage({ ...theme, chart, revision, view: { zoom, dx, dy } })
      }, 90)
  }
  raster.onmessage = ({ data: r }) => {
    if (r.revision !== revision) return
    if (r.view && (zoom !== r.view.zoom || dx !== r.view.dx || dy !== r.view.dy)) return
    const target = r.view ? detail : image
    target.width = r.w
    target.height = r.h
    target.getContext('2d')!.putImageData(new ImageData(r.out, r.w, r.h), 0, 0)
    if (r.view) detailed = true
    else ready = true
    draw()
  }
  function select(p: Pick) {
    selected = p
    change(p, !!origin)
    draw()
  }
  function local(e: MouseEvent) {
    const rect = canvas.getBoundingClientRect()
    return [
      ((e.clientX - rect.left) * size) / rect.width,
      ((e.clientY - rect.top) * size) / rect.height,
    ] as const
  }
  function constrain() {
    const m = 450 * (zoom - 1)
    dx = Math.min(m, Math.max(-m, dx))
    dy = Math.min(m, Math.max(-m, dy))
    scheduleDetail()
  }
  function magnify(factor: number, at = screen(selected)) {
    if (origin) return
    const z = Math.min(32, Math.max(1, zoom * factor))
    if (z === zoom) return
    dx = ((dx + 500 - at[0]) * z) / zoom + at[0] - 500
    dy = ((dy + 500 - at[1]) * z) / zoom + at[1] - 500
    zoom = z
    constrain()
    status(zoom, null)
    draw()
  }
  let held: { x: number; y: number; left: number; top: number; moved: boolean } | undefined
  let locked = false
  function pin(value: boolean) {
    if (locked === value) return
    locked = value
    canvas.classList.toggle('pinned', value)
    canvas.classList.remove('release')
    onPin(value)
    draw()
  }
  canvas.onpointerdown = e => {
    const [x, y] = local(e)
    canvas.setPointerCapture(e.pointerId)
    held = { x, y, left: dx, top: dy, moved: false }
  }
  canvas.onpointermove = e => {
    const [x, y] = local(e)
    if (locked) canvas.classList.toggle('release', !held && onMarker(x, y, e.pointerType))
    if (held && zoom > 1 && !origin) {
      if (Math.hypot(x - held.x, y - held.y) > 6) held.moved = true
      if (held.moved) {
        dx = held.left + x - held.x
        dy = held.top + y - held.y
        constrain()
        draw()
      }
    } else if (!held && !locked && e.pointerType === 'mouse') {
      const p = read(x, y)
      if (p && (p.u !== selected.u || p.v !== selected.v)) select(p)
    }
  }
  canvas.onpointerup = e => {
    if (held && !held.moved) {
      const [x, y] = local(e)
      if (locked && onMarker(x, y, e.pointerType)) {
        pin(false)
      } else {
        const p = read(x, y)
        if (p) {
          pin(true)
          if (p.u !== selected.u || p.v !== selected.v) select(p)
          canvas.classList.add('release')
        }
      }
    }
    held = undefined
  }
  canvas.onlostpointercapture = () => {
    held = undefined
  }
  canvas.onwheel = e => {
    e.preventDefault()
    magnify(Math.exp(-e.deltaY * 0.002), local(e))
  }
  canvas.onkeydown = e => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    const [x, y] = marker()
    const step = origin ? 900 / side : Math.max(2.5 * zoom, 8)
    const p = read(
      x + step * (Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')),
      y + step * (Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')),
    )
    if (p) {
      pin(true)
      select(p)
    }
  }
  function stop() {
    survey?.terminate()
    survey = undefined
    codes = undefined
    origin = undefined
  }
  function switchChart(next: Chart, reset = false) {
    stop()
    zoom = 1
    dx = dy = 0
    scheduleDetail()
    status(zoom, null)
    if (chart !== next) {
      chart = next
      ready = false
      paint(theme)
    }
    const p = reset ? initial : chart === 'triangle' ? fold(selected) : selected
    if (reset) pin(false)
    select(data.read(p)!)
  }
  function refine() {
    if (origin) {
      switchChart(chart)
      return
    }
    origin = selected
    codes = new Uint8Array(side * side).fill(pending)
    status(zoom, 0)
    select({ ...origin, body: pending, time: null })
    draw()
    survey = new Worker(new URL('./survey.worker.ts', import.meta.url), { type: 'module' })
    survey.onmessage = ({ data: r }) => {
      codes = r.codes
      status(zoom, r.count)
      if (selected.body === pending && codes![(side * side - 1) / 2] !== pending)
        select({ ...selected, body: codes![(side * side - 1) / 2]! })
      draw()
      if (r.count === side * side) survey?.terminate()
    }
    survey.postMessage(origin)
  }
  return {
    paint,
    magnify,
    switchChart,
    refine,
    pin,
    get locked() {
      return locked
    },
    dispose() {
      stop()
      clearTimeout(timer)
      raster.terminate()
    },
  }
}
