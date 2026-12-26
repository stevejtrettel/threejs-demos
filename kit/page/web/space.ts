import * as T from 'three-study/webgpu'
import type { Model } from '../core/model.ts'
import type { Changeable, Known, Values } from '../core/values.ts'
import { grabbing, type Grab } from './grab.ts'
import { isMark, realize, type Mark, type Shown } from './marks.ts'
import { makePointer, type SpacePointer } from './pointer.ts'
import { makeStage, type StageOptions } from './stage.ts'

export interface SpaceOptions extends StageOptions {
  /** Words under the picture. */
  caption?: string
  /** Its share of the width, next to the other pictures. 2 by default. */
  share?: number
}

/** Marks and Three.js objects, in nested lists if you like. null draws nothing. */
export type Drawing3 = Mark | T.Object3D | null | readonly Drawing3[]

export type Space = Awaited<ReturnType<typeof makeSpace>>

/** A picture in space, drawn from the values of a page. */
export async function makeSpace(
  model: Model,
  canvas: HTMLCanvasElement,
  options: SpaceOptions,
  tools: {
    invalidate(): void
    report(error: unknown): void
    /** Say something beside the picture, or take it back. */
    note(label: string, words: string | undefined): void
  },
) {
  const stage = await makeStage(canvas, options, tools.invalidate)
  const drawn = new T.Group()
  stage.scene.add(drawn)
  const grabs: ReturnType<typeof grabbing<SpacePointer, any, any>>[] = []
  followPointer()

  /** A press that takes hold of something drags it. Any other turns the camera. */
  function followPointer() {
    type Drag = { grab: (typeof grabs)[number]; grip: unknown; id: number }
    let drag: Drag | undefined
    const pointer = (event: PointerEvent) => makePointer(event, stage.camera, canvas, drawn)
    function take(event: PointerEvent): Drag | undefined {
      if (!grabs.length) return undefined
      const at = pointer(event)
      for (const grab of grabs) {
        const grip = grab.press(at)
        if (grip !== null) return { grab, grip, id: event.pointerId }
      }
      return undefined
    }
    // The capture phase of the parent comes before the camera's listeners on the canvas.
    const parent = canvas.parentElement!
    parent.addEventListener(
      'pointerdown',
      event => {
        if (event.target !== canvas || event.button !== 0 || drag) return
        drag = take(event)
        if (!drag) return
        event.stopImmediatePropagation()
        canvas.setPointerCapture(event.pointerId)
        canvas.style.cursor = 'grabbing'
        drag.grab.move(pointer(event), drag.grip)
      },
      true,
    )
    parent.addEventListener(
      'pointermove',
      event => {
        if (!drag) {
          if (event.target === canvas && !event.buttons)
            canvas.style.cursor = take(event) ? 'grab' : ''
          return
        }
        event.stopImmediatePropagation()
        if (event.pointerId !== drag.id) return
        // A state may depend on the whole way of the hand, so use the positions between frames too.
        const between = event.getCoalescedEvents?.() ?? []
        for (const position of between.length ? between : [event])
          drag.grab.move(pointer(position), drag.grip)
      },
      true,
    )
    parent.addEventListener(
      'lostpointercapture',
      event => {
        if (!drag || event.pointerId !== drag.id) return
        const { grab } = drag
        drag = undefined
        canvas.style.cursor = ''
        grab.release()
      },
      true,
    )
  }

  return {
    ...stage,
    /** Draw marks and Three.js objects. The label names them in errors and to `press`. An object
     * that leaves the list has its `dispose` called, if it has one, as those of kit/three do. */
    draw<const I extends readonly Known<any>[]>(
      label: string,
      inputs: I,
      rule: (...inputs: Values<I>) => Drawing3,
    ) {
      const group = new T.Group()
      group.name = label
      drawn.add(group)
      model.drawing(
        label,
        inputs,
        rule as (...inputs: Values<I>) => Drawing3,
        [],
        layer(group, note => tools.note(label, note)),
      )
    },
    /** Let the reader drag a value. */
    grab<S, Grip>(value: Changeable<S>, grab: Grab<SpacePointer, S, Grip>) {
      grabs.push(grabbing(model, value, grab, tools.report))
    },
  }
}

interface Slot {
  readonly object: T.Object3D
  /** The mark it shows, or undefined for an object from the author. */
  readonly shown?: Shown
}

/** Make a group show one drawing after another, updating what is there where it can. */
function layer(group: T.Group, tell: (note: string | undefined) => void) {
  let slots: Slot[] = []

  return (drawing: Drawing3) => {
    const items = flatten(drawing)
    const made: Shown[] = []
    let next: Slot[]
    try {
      next = items.map((item, i) => {
        if (!isMark(item)) return { object: item }
        const old = slots[i]?.shown
        const shown = realize(item, old)
        if (shown !== old) made.push(shown)
        return { object: shown.holder, shown }
      })
    } catch (error) {
      for (const { drawing } of made) drawing.dispose()
      throw error
    }
    const gone = slots.filter(slot => !next.some(({ object }) => object === slot.object))
    slots = next
    group.clear()
    if (next.length) group.add(...next.map(({ object }) => object))
    tell(gaps(next))
    // A drawing of a mark can be made again. An object from the author must last until the page has settled.
    for (const { shown } of gone) shown?.drawing.dispose()
    return () => {
      for (const { object, shown } of gone) {
        if (!shown) (object as { dispose?(): void }).dispose?.()
      }
    }
  }
}

/** Say that part of a picture is missing because a function has no value there. */
function gaps(slots: readonly Slot[]) {
  const missing = slots.reduce((sum, { shown }) => sum + (shown?.drawing.issues?.size ?? 0), 0)
  return missing ? `no value at ${missing} of its points` : undefined
}

function flatten(drawing: Drawing3): (Mark | T.Object3D)[] {
  if (drawing === null) return []
  if (Array.isArray(drawing)) return drawing.flatMap(flatten)
  return [drawing as Mark | T.Object3D]
}
