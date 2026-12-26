import { outerSize } from './picture.ts'
import { isFinitePair } from './shapes.ts'
import { panned, zoomed, type Pair, type View, type Window } from './window.ts'

export interface Pointer {
  /** Where it is, in the coordinates of the axes. Outside the window, the nearest place inside. */
  readonly at: Pair
  /** The index of the nearest point within some pixels, or null. Pixels keep it honest under zooming. */
  near(points: readonly Pair[], pixels?: number): number | null
}

/** Something the reader can take hold of. */
export interface Grab<G> {
  /** Say what is under the pointer, or null for nothing. This is also asked while the pointer
   * hovers, to show a hand, so it should only look. */
  press(pointer: Pointer): G | null
  /** Called at the press and at each movement until the release. */
  move(pointer: Pointer, held: G): void
}

export interface WindowControl {
  /** Undefined until the figure has a size. */
  current(): Window | undefined
  moveTo(view: View): void
  /** Return to the view the author set. */
  reset(): void
}

/** Dragging, panning and zooming. The first grab that takes hold has the pointer.
 * Otherwise a drag pushes the picture, if the reader may move it. */
export function followPointer(
  svg: SVGSVGElement,
  control: WindowControl,
  options: { movable: boolean; wheelNeedsKey: boolean },
) {
  const grabs: Grab<unknown>[] = []
  let drag: ((event: PointerEvent) => void) | undefined
  let dragger: number | undefined // the pointer that drags. A second finger has another id
  let startOfPan: Window | undefined

  function pixelOf(event: MouseEvent | Touch, window: Window): Pair {
    const box = svg.getBoundingClientRect()
    // A page may show the figure larger or smaller, as slides do with a CSS transform.
    const scale = outerSize(window).width / box.width
    return [
      scale * (event.clientX - box.left) - window.margin.left,
      scale * (event.clientY - box.top) - window.margin.top,
    ]
  }
  function pointerAt(event: MouseEvent | Touch, window: Window, touch: boolean): Pointer {
    const [u, v] = pixelOf(event, window)
    const inside: Pair = [
      Math.max(0, Math.min(window.width, u)),
      Math.max(0, Math.min(window.height, v)),
    ]
    function near(points: readonly Pair[], pixels = 14) {
      let nearest: number | null = null
      let least = touch ? 2 * pixels : pixels // a finger is less exact than a mouse
      points.forEach((point, i) => {
        const pixel = window.toPixel(point)
        const distance = Math.hypot(pixel[0] - u, pixel[1] - v)
        if (isFinitePair(pixel) && distance <= least) {
          nearest = i
          least = distance
        }
      })
      return nearest
    }
    return { at: window.fromPixel(inside), near }
  }
  function take(pointer: Pointer): ((pointer: Pointer) => void) | undefined {
    for (const grab of grabs) {
      const held = grab.press(pointer)
      if (held !== null && held !== undefined) return next => grab.move(next, held)
    }
    return undefined
  }

  svg.addEventListener('pointerdown', event => {
    const window = control.current()
    if (!window || drag || event.button !== 0) return
    const touch = event.pointerType === 'touch'
    // Shift moves the picture even where something could be grabbed.
    const move = event.shiftKey ? undefined : take(pointerAt(event, window, touch))
    if (move) {
      drag = next => move(pointerAt(next, control.current()!, touch))
    } else if (options.movable) {
      const [u, v] = pixelOf(event, window)
      startOfPan = window
      drag = next => {
        const pixel = pixelOf(next, window)
        control.moveTo(panned(window, [pixel[0] - u, pixel[1] - v]))
      }
    } else return
    dragger = event.pointerId
    svg.setPointerCapture(dragger)
    svg.style.cursor = 'grabbing'
    // Last, because the author's code may throw. The release is then still heard.
    if (move) drag(event)
  })
  svg.addEventListener('pointermove', event => {
    const window = control.current()
    if (drag) {
      if (event.pointerId === dragger) drag(event)
    } else if (window && !event.buttons)
      svg.style.cursor = take(pointerAt(event, window, false)) ? 'grab' : ''
  })
  // The browser has taken over a finger's movement to scroll the page. Undo the little it moved the picture.
  svg.addEventListener('pointercancel', event => {
    if (startOfPan && event.pointerId === dragger) control.moveTo(startOfPan)
  })
  svg.addEventListener('lostpointercapture', event => {
    if (event.pointerId !== dragger) return
    drag = undefined
    startOfPan = undefined
    svg.style.cursor = ''
  })
  // One finger scrolls the article, except when it lands on something that can be dragged.
  svg.addEventListener(
    'touchstart',
    event => {
      const window = control.current()
      if (window && event.touches.length === 1 && take(pointerAt(event.touches[0]!, window, true)))
        event.preventDefault()
    },
    { passive: false },
  )

  if (!options.movable) return grabs
  svg.addEventListener(
    'wheel',
    event => {
      const window = control.current()
      // A pinch on a trackpad arrives as a wheel with ctrlKey set.
      if (!window || (options.wheelNeedsKey && !event.ctrlKey && !event.metaKey)) return
      event.preventDefault()
      const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE
      const distance = Math.max(-60, Math.min(60, event.deltaY * (lines ? 20 : 1)))
      control.moveTo(zoomed(window, pixelOf(event, window), Math.exp(-0.004 * distance)))
    },
    { passive: false },
  )
  svg.addEventListener('dblclick', event => {
    const window = control.current()
    if (window && !take(pointerAt(event, window, false))) control.reset()
  })
  svg.addEventListener('keydown', event => {
    const window = control.current()
    if (!window || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === '0') control.reset()
    else {
      const view = viewAfterKey(event.key, window)
      if (!view) return
      control.moveTo(view)
    }
    event.preventDefault()
  })
  return grabs
}

function viewAfterKey(key: string, window: Window): View | undefined {
  const center: Pair = [window.width / 2, window.height / 2]
  switch (key) {
    case '+':
    case '=':
      return zoomed(window, center, 1.25)
    case '-':
      return zoomed(window, center, 0.8)
    case 'ArrowLeft':
      return panned(window, [40, 0])
    case 'ArrowRight':
      return panned(window, [-40, 0])
    case 'ArrowUp':
      return panned(window, [0, 40])
    case 'ArrowDown':
      return panned(window, [0, -40])
  }
  return undefined
}
