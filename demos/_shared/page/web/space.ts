import * as T from 'three-study/webgpu'
import type { Model } from '../core/model.ts'
import type { Changeable, Known, Values } from '../core/values.ts'
import { grabbing, type Grab } from './grab.ts'
import { isMark, type Mark } from './marks.ts'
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
  tools: { invalidate(): void; report(error: unknown): void },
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
      model.drawing(label, inputs, rule as (...inputs: Values<I>) => Drawing3, [], layer(group))
    },
    /** Let the reader drag a value. */
    grab<S, Grip>(value: Changeable<S>, grab: Grab<SpacePointer, S, Grip>) {
      grabs.push(grabbing(model, value, grab, tools.report))
    },
  }
}

interface Slot {
  readonly object: T.Object3D
  /** The mark that made the object, or undefined for an object from the author. */
  readonly maker?: Mark
  readonly room: number
}

/** Make a group show one drawing after another, refilling objects where it can. */
function layer(group: T.Group) {
  let slots: Slot[] = []

  function reusable(slot: Slot | undefined, mark: Mark) {
    return (
      slot?.maker?.kind === mark.kind &&
      slot.maker.material === mark.material &&
      slot.room >= mark.size
    )
  }
  return (drawing: Drawing3) => {
    const items = flatten(drawing)
    const made: Slot[] = []
    let next: Slot[]
    try {
      next = items.map((item, i) => {
        if (!isMark(item)) return { object: item, room: 0 }
        const old = slots[i]
        if (old && reusable(old, item)) {
          item.fill(old.object)
          return old
        }
        const room = 2 ** Math.ceil(Math.log2(Math.max(4, item.size)))
        const slot: Slot = { object: item.make(room), maker: item, room }
        made.push(slot)
        item.fill(slot.object)
        return slot
      })
    } catch (error) {
      for (const { object, maker } of made) maker!.release(object)
      throw error
    }
    const gone = slots.filter(slot => !next.some(({ object }) => object === slot.object))
    slots = next
    group.clear()
    if (next.length) group.add(...next.map(({ object }) => object))
    // A mark can make its object again. An object from the author must last until the page has settled.
    for (const { object, maker } of gone) maker?.release(object)
    return () => {
      for (const { object, maker } of gone) if (!maker) (object as { dispose?(): void }).dispose?.()
    }
  }
}

function flatten(drawing: Drawing3): (Mark | T.Object3D)[] {
  if (drawing === null) return []
  if (Array.isArray(drawing)) return drawing.flatMap(flatten)
  return [drawing as Mark | T.Object3D]
}
