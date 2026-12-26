import { lookWith, type LookChanges } from './look.ts'
import type { Drawing } from './marks.ts'
import { composeIn, layers, outerSize, toSVG, windowIn, type Picture } from './picture.ts'
import { followPointer, type Grab } from './pointer.ts'
import type { Shape } from './shapes.ts'
import {
  WIDE,
  type Margin,
  makeWindow,
  resolvable,
  type AxisNames,
  type View,
  type Window,
  type WindowOptions,
} from './window.ts'

export interface FigureOptions extends View, WindowOptions {
  /** Read aloud by a screen reader in place of the picture. */
  title?: string
  /** The axes the reader can move and magnify. Both by default. */
  zoom?: AxisNames | false
  /** The wheel zooms only with Ctrl or ⌘, so that a page can scroll past the figure. True by default. */
  wheelNeedsKey?: boolean
  look?: LookChanges
  /** Called when the reader moves the window, and not when setView does. */
  onView?(view: View): void
}

export interface Figure {
  readonly element: HTMLElement
  /** What is visible now. Undefined until the figure has a size on the page. */
  readonly window: Window | undefined
  /** What could not be drawn. The figure shows the same words. */
  readonly problems: readonly string[]
  /** Replace the whole picture. */
  draw(drawing: Drawing): void
  /** Show another part of the plane, and return here when the reader resets the view.
   * With home: false the reader still returns to the earlier place, as when following another figure. */
  setView(view: Partial<View>, options?: { home?: boolean }): void
  grab<G>(grab: Grab<G>): void
  /** The picture as an SVG document, at the size on the page or another one. */
  render(size?: { width?: number; height?: number }): { svg: string; problems: readonly string[] }
  dispose(): void
}

/** A picture that fills its host element and is redrawn when the host changes size. */
export function figure(host: Element, options: FigureOptions): Figure {
  const { zoom = 'xy', wheelNeedsKey = true, log = '', onView } = options
  const look = lookWith(options.look)
  makeWindow(options, 1, 1, options) // report a bad interval here, not at the first resize

  const element = document.createElement('div')
  element.style.cssText = 'position:relative;width:100%;height:100%;min-height:160px'
  const svg = createSVG('svg')
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', options.title ?? 'Figure')
  svg.tabIndex = 0
  svg.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y;user-select:none;-webkit-user-select:none'
  const background = svg.appendChild(createSVG('g'))
  const body = svg.appendChild(createSVG('svg'))
  const words = svg.appendChild(createSVG('g'))
  const notice = document.createElement('p')
  notice.style.cssText = `position:absolute;left:8px;bottom:4px;margin:0;padding:1px 8px;border-radius:9px;font-size:12px;border:1px solid;color:${look.label!.color};background:${look.background!.color}`
  element.append(svg, notice)
  host.append(element)

  let drawing: Drawing = []
  let home: View = { x: options.x, y: options.y }
  let view = home
  let size: { readonly width: number; readonly height: number } = { width: 0, height: 0 }
  let picture: Picture | undefined
  notify([])

  /** Nothing on the page changes unless the whole picture can be made. */
  function paint(nextView = view, nextDrawing = drawing) {
    if (fits(size)) {
      try {
        const next = composeIn(nextDrawing, margin => windowFor(nextView, margin), look, picture)
        show(next)
        picture = next
      } catch (error) {
        notify([`This could not be drawn: ${error instanceof Error ? error.message : error}`])
        throw error
      }
    }
    view = nextView
    drawing = nextDrawing
  }
  /** The same window object while nothing moves, so that compose can keep shapes. */
  function windowFor(nextView: View, margin: Margin): Window {
    const next = windowIn(size.width, size.height, nextView, options, margin)
    return picture && sameWindow(picture.window, next) ? picture.window : next
  }
  function show(next: Picture) {
    const parts = layers(next, look)
    const { width, height } = outerSize(next.window)
    const { left, top } = next.window.margin
    svg.setAttribute('viewBox', `${-left} ${-top} ${width} ${height}`)
    body.setAttribute('width', String(next.window.width))
    body.setAttribute('height', String(next.window.height))
    update(background, [parts.background])
    update(body, parts.body)
    update(words, parts.words)
    notify(next.problems)
  }
  function notify(problems: readonly string[]) {
    notice.hidden = problems.length === 0
    notice.textContent = problems.join(' · ')
  }

  // Sizes keep their fractions. A rounded one would stretch the picture by part of a pixel.
  const observer = new ResizeObserver(([entry]) => {
    size = entry!.contentRect
    paint()
  })
  observer.observe(element)
  size = element.getBoundingClientRect()

  const axes = zoom || ''
  const grabs = followPointer(
    svg,
    {
      current: () => picture?.window,
      moveTo(next) {
        const moved = {
          x: axes.includes('x') ? next.x : view.x,
          y: axes.includes('y') ? next.y : view.y,
        }
        if (!resolvable(moved.x, log.includes('x')) || !resolvable(moved.y, log.includes('y')))
          return
        paint(moved)
        onView?.(moved)
      },
      reset() {
        paint(home)
        onView?.(home)
      },
    },
    { movable: zoom !== false, wheelNeedsKey },
  )

  return {
    element,
    get window() {
      return picture?.window
    },
    get problems() {
      return picture?.problems ?? []
    },
    draw(next) {
      paint(view, next)
    },
    setView(next, { home: isHome = true } = {}) {
      const wanted = { x: next.x ?? view.x, y: next.y ?? view.y }
      makeWindow(wanted, 1, 1, options)
      paint(wanted)
      // An axis that the author leaves out may have been moved by the reader. That is not its home.
      if (isHome) home = { x: next.x ?? home.x, y: next.y ?? home.y }
    },
    grab(grab) {
      grabs.push(grab as Grab<unknown>)
    },
    render({ width = size.width || 640, height = size.height || 420 } = {}) {
      const at = (margin: Margin) => windowIn(width, height, view, options, margin)
      const next = composeIn(drawing, at, look, picture)
      return { svg: toSVG(next, look), problems: next.problems }
    },
    dispose() {
      observer.disconnect()
      element.remove()
    },
  }
}

function fits({ width, height }: { width: number; height: number }) {
  return width > WIDE.left + WIDE.right && height > WIDE.top + WIDE.bottom
}

function sameWindow(a: Window, b: Window) {
  return (
    a.width === b.width &&
    a.height === b.height &&
    a.margin === b.margin &&
    a.x[0] === b.x[0] &&
    a.x[1] === b.x[1] &&
    a.y[0] === b.y[0] &&
    a.y[1] === b.y[1]
  )
}

const shapeOn = new WeakMap<Element, Shape>()

/** Make the children of a parent match a list of shapes, writing only what changed. */
function update(parent: SVGElement, shapes: readonly Shape[]) {
  shapes.forEach((shape, i) => {
    let child = parent.children[i]
    if (child?.tagName !== shape.tag) {
      const created = createSVG(shape.tag)
      if (child) child.replaceWith(created)
      else parent.append(created)
      child = created
    }
    const old = shapeOn.get(child)
    if (old === shape) return
    for (const [name, value] of Object.entries(shape.attributes)) {
      if (old?.attributes[name] !== value) child.setAttribute(name, value)
    }
    for (const name of Object.keys(old?.attributes ?? {})) {
      if (!(name in shape.attributes)) child.removeAttribute(name)
    }
    if (old?.content !== shape.content) child.innerHTML = shape.content ?? ''
    shapeOn.set(child, shape)
  })
  while (parent.children.length > shapes.length) parent.lastElementChild!.remove()
}

function createSVG<K extends keyof SVGElementTagNameMap>(tag: K): SVGElementTagNameMap[K] {
  return document.createElementNS('http://www.w3.org/2000/svg', tag)
}
