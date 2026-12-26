import { curve, label, type Drawing } from './marks.ts'
import { textWidth } from './text.ts'
import { MARGIN, type Pair, type Window } from './window.ts'

/** A place on an axis and the text beside it. */
export type Tick = readonly [number, string]
export type Ticks = readonly Tick[] | ((interval: Pair) => readonly Tick[])

export interface AxesOptions {
  /** Names of the axes. */
  x?: string
  y?: string
  /** 'zero' crosses the axes at the origin, or at the nearest edge when the origin is out of view. */
  place?: 'zero' | 'edge'
  /** Faint lines at the ticks of the named axes. */
  grid?: 'x' | 'y' | 'xy'
  /** Round numbers by default. An empty list gives none. */
  xTicks?: Ticks
  yTicks?: Ticks
}

const X_SPACING = 90 // pixels between ticks, roughly
const Y_SPACING = 60
const TICK = 5 // length of a tick in pixels
const MOST_PI = 24 // multiples of π/d in view before they are thinned out

export function axes(options: AxesOptions = {}) {
  return (window: Window): Drawing => {
    const { place = 'zero', grid = '' } = options
    const { x, y, width, height, log } = window
    const origin: Pair = [
      place === 'zero' && !log.x ? clamp(0, x) : x[0],
      place === 'zero' && !log.y ? clamp(0, y) : y[0],
    ]
    const [u0, v0] = window.toPixel(origin)
    const equal = Math.abs((((x[1] - x[0]) / width) * height) / (y[1] - y[0]) - 1) < 1e-6
    const xTicks = choose(options.xTicks, x) ?? roundTicks(x, width / X_SPACING, log.x)
    const yTicks =
      choose(options.yTicks, y) ?? roundTicks(y, height / (equal ? X_SPACING : Y_SPACING), log.y)
    const us = xTicks.map(([t]) => window.toPixel([t, origin[1]])[0])
    const vs = yTicks.map(([t]) => window.toPixel([origin[0], t])[1])
    const segment = (a: Pair, b: Pair): Pair[] => [window.fromPixel(a), window.fromPixel(b)]

    // Ticks point into the window. Numbers may use the margin, if they fit there.
    const down = v0 > height - TICK ? -TICK : TICK
    const left = u0 < TICK ? TICK : -TICK
    const widest = Math.max(0, ...yTicks.map(([, text]) => textWidth(text, 12)))
    const numbersLeft = widest + 7 < u0 + MARGIN.left
    // Where the axes cross, a number would sit on a line.
    const xNumbers = xTicks.filter(([t]) => t !== origin[0] || v0 > height - 20)
    const yNumbers = yTicks.filter(([t]) => t !== origin[1] || (u0 < 34 && numbersLeft))

    return [
      curve(
        [
          ...(grid.includes('x') ? us.map(u => segment([u, 0], [u, height])) : []),
          ...(grid.includes('y') ? vs.map(v => segment([0, v], [width, v])) : []),
        ],
        { role: 'grid' },
      ),
      curve(
        [
          segment([0, v0], [width, v0]),
          segment([u0, 0], [u0, height]),
          ...us.map(u => segment([u, v0], [u, v0 + down])),
          ...vs.map(v => segment([u0, v], [u0 + left, v])),
        ],
        { role: 'axis' },
      ),
      xNumbers.map(([t, text]) => label(text, [t, origin[1]], { role: 'number', side: 's' })),
      yNumbers.map(([t, text]) =>
        label(text, [origin[0], t], { role: 'number', side: numbersLeft ? 'w' : 'e' }),
      ),
      options.x
        ? label(options.x, window.fromPixel([width, v0]), { side: v0 < 24 ? 'sw' : 'nw' })
        : [],
      options.y
        ? label(options.y, window.fromPixel([u0, 0]), { side: u0 > width - 24 ? 'sw' : 'se' })
        : [],
    ]
  }
}

function clamp(t: number, [a, b]: Pair) {
  return Math.max(a, Math.min(b, t))
}

function choose(ticks: Ticks | undefined, interval: Pair): readonly Tick[] | undefined {
  const all = typeof ticks === 'function' ? ticks(interval) : ticks
  return all?.filter(([t]) => t >= interval[0] && t <= interval[1])
}

/** About `count` ticks at multiples of 1, 2 or 5 times a power of ten. On a logarithmic
 * axis they are at powers of ten, unless the interval is too short to contain two. */
export function roundTicks(interval: Pair, count: number, log = false): Tick[] {
  const powers = log ? powersOfTen(interval, count) : []
  if (powers.length > 1) return powers
  const [a, b] = interval
  const step = roundStep((b - a) / Math.max(2, count))
  const first = Math.ceil(a / step - 1e-9)
  const last = Math.floor(b / step + 1e-9)
  const largest = Math.max(Math.abs(a), Math.abs(b))
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => {
    const t = (first + i) * step
    return [t, numberText(t, step, largest)]
  })
}

function powersOfTen([a, b]: Pair, count: number): Tick[] {
  const first = Math.ceil(Math.log10(a) - 1e-9)
  const last = Math.floor(Math.log10(b) + 1e-9)
  const step = Math.max(1, Math.ceil((last - first) / Math.max(2, count)))
  const exponents = Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i)
  return exponents
    .filter(e => e % step === 0)
    .map(e => [10 ** e, e === 0 ? '1' : e === 1 ? '10' : `10^{${signed(e)}}`])
}

function roundStep(raw: number) {
  const power = 10 ** Math.floor(Math.log10(raw))
  const lead = raw / power
  return power * (lead < 1.5 ? 1 : lead < 3.5 ? 2 : lead < 7.5 ? 5 : 10)
}

/** Enough digits to tell neighboring ticks apart. */
function numberText(t: number, step: number, largest: number): string {
  if (t === 0) return '0'
  const finest = Math.floor(Math.log10(step) + 1e-9)
  if (largest < 1e5 && largest >= 1e-3) return signed(t.toFixed(Math.max(0, -finest)))
  const exponent = Math.floor(Math.log10(Math.abs(t)) + 1e-9)
  const digits = (t / 10 ** exponent).toFixed(Math.max(0, exponent - finest))
  return `${signed(digits)}·10^{${signed(exponent)}}`
}

function signed(number: string | number) {
  return String(number).replace('-', '−')
}

/** Ticks at the multiples of π/d, written as such. Pass multiplesOfPi(2) as xTicks.
 * A reader who zooms out sees whole multiples of π, and then every second, fifth or tenth one. */
export function multiplesOfPi(d = 1) {
  return ([a, b]: Pair): Tick[] => {
    const wide = (b - a) / Math.PI
    const step = wide * d <= MOST_PI ? 1 : d * Math.max(1, roundStep(wide / 12))
    const first = Math.ceil((a * d) / Math.PI / step - 1e-9)
    const last = Math.floor((b * d) / Math.PI / step + 1e-9)
    return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => {
      const k = (first + i) * step
      return [(k * Math.PI) / d, piText(k, d)]
    })
  }
}

function piText(k: number, d: number): string {
  if (k === 0) return '0'
  const common = gcd(Math.abs(k), d)
  const over = Math.abs(k) / common
  const under = d / common
  return (k < 0 ? '−' : '') + (over === 1 ? '' : over) + 'π' + (under === 1 ? '' : '/' + under)
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b)
}
