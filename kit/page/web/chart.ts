import {
  figure,
  type Drawing,
  type Figure,
  type FigureOptions,
  type Mark,
  type Pair,
  type Pointer,
  type View,
} from 'kit/figure'
import { inks } from '../look/look.ts'
import type { Model } from '../core/model.ts'
import type { Changeable, Known, Values } from '../core/values.ts'
import { grabbing, type Grab } from './grab.ts'

export interface ChartOptions extends FigureOptions {
  /** Words under the chart. */
  caption?: string
  /** Its share of the width, next to the other pictures. 1 by default. */
  share?: number
  /** Height in pixels. By default the room there is, up to 460. */
  height?: number
}

export type Chart = ReturnType<typeof makeChart>

/** A flat figure from kit/figure, drawn from the values of a page. */
export function makeChart(
  model: Model,
  host: Element,
  options: ChartOptions,
  report: (error: unknown) => void,
) {
  const flat: Figure = figure(host, { ...options, look: { ...inks, ...options.look } })
  let drawn = false
  /** What starting again goes back to. */
  let home: Partial<View> = { x: options.x, y: options.y }
  return {
    /** The kit's figure, for anything not offered here. */
    figure: flat,
    /** Draw a list of marks from kit/figure, the first at the back. */
    draw<const I extends readonly Known<any>[]>(
      label: string,
      inputs: I,
      rule: (...inputs: Values<I>) => Drawing,
    ) {
      if (drawn)
        throw new Error(`“${label}”: a chart has one drawing. Put all its marks in one list`)
      drawn = true
      const checked = (...values: Values<I>) => {
        const drawing = rule(...values)
        checkMarks(drawing)
        return drawing
      }
      model.drawing(label, inputs, checked, [], drawing => flat.draw(drawing))
    },
    /** Let the visible part of the plane depend on values. */
    window<const I extends readonly Known<any>[]>(
      label: string,
      inputs: I,
      rule: (...inputs: Values<I>) => Partial<View>,
    ) {
      model.drawing(label, inputs, rule, home, view => {
        flat.setView(view)
        home = { ...home, ...view }
      })
    },
    /** Let the reader drag a value. */
    grab<S, Grip>(value: Changeable<S>, grab: Grab<Pointer, S, Grip>) {
      const drag = grabbing(model, value, grab, report)
      flat.grab<Grip>(drag)
      // The kit's figure says nothing of who drags or when it ends, but its events pass through here.
      // Another finger may come and go meanwhile.
      let dragger: number | undefined
      flat.element.addEventListener('pointerdown', event => {
        if (drag.holding) dragger ??= event.pointerId
      })
      flat.element.addEventListener('lostpointercapture', event => {
        if (dragger !== undefined && event.pointerId !== dragger) return
        dragger = undefined
        drag.release()
      })
    },
    resetView: () => flat.setView(home),
  }
}

/** Refuse NaN and infinity in marks made from data. The kit's figure would leave such a point out
 * and note it in the corner. That suits a graph, which depends on what is visible, so parts of a
 * drawing that are functions of the window are left to it. */
function checkMarks(drawing: Drawing) {
  if (typeof drawing === 'function') return
  if (!('mark' in drawing)) return drawing.forEach(checkMarks)
  const bad = coordinatesOf(drawing).find(({ point }) => !point.every(Number.isFinite))
  if (bad)
    throw new RangeError(`point ${bad.number} of a ${drawing.mark} is (${bad.point.join(', ')})`)
}

function coordinatesOf(mark: Mark): { point: Pair; number: number }[] {
  const numbered = (points: readonly Pair[]) => points.map((point, number) => ({ point, number }))
  switch (mark.mark) {
    case 'curve':
      return mark.strokes.flatMap(numbered)
    case 'region':
      return mark.loops.flatMap(numbered)
    case 'points':
      return numbered(mark.points)
    case 'label':
      return numbered([mark.at])
    case 'field':
      return []
  }
}
