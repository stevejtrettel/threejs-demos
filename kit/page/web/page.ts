import '../look/page.css'
import { dress } from '../look/look.ts'
import { makeModel } from '../core/model.ts'
import type { Changeable, Known, Values } from '../core/values.ts'
import { makeChart, type ChartOptions } from './chart.ts'
import { makeControls } from './controls.ts'
import { makeSpace, type SpaceOptions } from './space.ts'

export interface PageOptions {
  title: string
  /** A few words under the title. */
  about?: string
  /** The mathematics behind it, as HTML. A button opens it. */
  notes?: string
}

export type Page = ReturnType<typeof page>

/** The longest time one frame may stand for, in seconds. After a pause, time goes on from there. */
const LONGEST = 0.05

/** One demo: a heading, pictures, controls, and the values that keep them in agreement. */
export function page({ title, about = '', notes }: PageOptions) {
  document.title = title
  const root = document.createElement('main')
  root.className = 'demo-page'
  root.innerHTML = `
    <header><h1></h1><nav></nav><p></p></header>
    <dialog><form method="dialog"><button>Close</button></form></dialog>
    <div class="problem" role="status"></div>
    <section class="pictures"></section>
    <footer><div class="controls"></div></footer>`
  dress(root)
  const part = <T extends Element = HTMLElement>(selector: string) =>
    root.querySelector<T>(selector)!
  part('h1').textContent = title
  part('header p').textContent = about
  const nav = part('nav')
  const undo = iconButton('Undo', 'M6 8.5 2.5 5 6 1.5M2.5 5H10a4.5 4.5 0 0 1 0 9H6')
  const redo = iconButton('Redo', 'm11 8.5 3.5-3.5L11 1.5M14.5 5H7a4.5 4.5 0 0 0 0 9h4')
  const again = iconButton('Start again', 'M14 8.5a5.5 5.5 0 1 1-1.8-4.1M14.5 1.5v3.4h-3.4')
  nav.append(undo, redo, again)
  if (notes) {
    const dialog = part<HTMLDialogElement>('dialog')
    dialog.insertAdjacentHTML('beforeend', notes)
    const open = document.createElement('button')
    open.textContent = 'The mathematics'
    open.addEventListener('click', () => dialog.showModal())
    nav.append(open)
  }
  document.body.append(root)
  const pictures = part('.pictures')
  // Charts stand in a column beside a picture in space, or in a row without one.
  const flat = document.createElement('div')
  flat.className = 'flat'
  pictures.append(flat)
  const problem = part('.problem')

  const views: { render?(): void; resetView(): void }[] = []
  let frame = 0
  let last = 0
  const model = makeModel(invalidate)
  const controls = makeControls(model, part('.controls'), report)

  // Frames. One is asked for when something has changed, and at every refresh while something runs.

  function invalidate() {
    if (!frame) frame = requestAnimationFrame(show)
  }
  function show(now: number) {
    frame = 0
    if (model.running && last) model.tick(Math.min(LONGEST, (now - last) / 1000))
    else model.settle()
    last = model.running ? now : 0
    controls.refresh()
    refreshProblem()
    // Not `disabled`: this runs a frame after a change, and a quick press would be lost.
    undo.ariaDisabled = String(!model.canUndo)
    redo.ariaDisabled = String(!model.canRedo)
    for (const view of views) view.render?.()
    if (model.running) invalidate()
  }

  // Problems

  let told: unknown
  /** A RangeError is something mathematics can say. Anything else is probably a mistake in the
   * code, so the console gets it too, where it can be traced. */
  function report(error: unknown) {
    if (error === told || error instanceof RangeError) return
    told = error
    console.error(error)
  }
  function refreshProblem() {
    const { problem: found, failure } = model
    root.classList.toggle('behind', !!failure)
    problem.textContent = ''
    if (!found) return
    report(found.error)
    const reason = document.createElement('strong')
    reason.textContent = `${found.label}: ${found.message.replace(/\.$/, '')}.`
    const outcome = failure
      ? ' The page waits at the last settings that worked.'
      : ' It was taken back.'
    problem.append(reason, outcome)
  }

  // Undo

  undo.addEventListener('click', () => model.undo())
  redo.addEventListener('click', () => model.redo())
  again.addEventListener('click', reset)
  function reset() {
    model.reset()
    controls.restart()
    for (const view of views) view.resetView()
  }
  function undoWithKeys(event: KeyboardEvent) {
    if (event.key.toLowerCase() !== 'z' || !(event.metaKey || event.ctrlKey)) return
    // A text field has an undo of its own.
    if (event.target instanceof HTMLInputElement && event.target.type === 'text') return
    event.preventDefault()
    event.shiftKey ? model.redo() : model.undo()
  }
  document.addEventListener('keydown', undoWithKeys)

  // Pictures

  function panel(parent: HTMLElement, caption: string, share: number) {
    const panel = document.createElement('figure')
    panel.style.flexGrow = String(share)
    const place = document.createElement('div')
    const words = document.createElement('figcaption')
    words.textContent = caption
    panel.append(place, words)
    parent.append(panel)
    // The column beside a picture in space is as wide as its widest panel asks.
    if (parent === flat)
      flat.style.flexGrow = String(Math.max(share, Number(flat.style.flexGrow) || 0))
    return { panel, place }
  }

  const made = {
    slider: controls.slider,
    choice: controls.choice,
    formula: controls.formula,
    button: controls.button,
    readout: controls.readout,
    step: model.step,
    state: model.state,
    /** Let a state move by itself, with a button to run and stop it. */
    motion<S, const I extends readonly Known<any>[]>(
      label: string,
      state: Changeable<S>,
      inputs: I,
      rule: (state: S, dt: number, ...inputs: Values<I>) => NoInfer<S>,
      options?: { running?: boolean },
    ) {
      const motion = model.motion(label, state, inputs, rule, options)
      controls.motion(motion)
      return motion
    },

    /** A flat chart. */
    chart(options: ChartOptions) {
      const { panel: figure, place } = panel(flat, options.caption ?? '', options.share ?? 1)
      figure.classList.add('chart')
      if (options.height) place.style.maxHeight = `${options.height}px`
      const chart = makeChart(model, place, options, report)
      views.push(chart)
      return chart
    },
    /** An empty place beside the charts for elements of your own. Fill it with `show`. */
    panel({ caption = '', share = 1 }: { caption?: string; share?: number } = {}) {
      return panel(flat, caption, share).place
    },
    /** Put values on something of your own, such as an element or a uniform. If the page has to go
     * back, this is called again with the earlier values. */
    show<const I extends readonly Known<any>[]>(
      label: string,
      inputs: I,
      put: (...inputs: Values<I>) => void,
    ) {
      model.drawing<I, Values<I> | null>(
        label,
        inputs,
        (...values) => values,
        null,
        values => {
          if (values) put(...values)
        },
      )
    },
    /** A picture in space. Wait for it before drawing. */
    async space(options: SpaceOptions = {}) {
      const { panel: figure, place } = panel(pictures, 'Loading…', options.share ?? 2)
      figure.classList.add('space')
      const canvas = document.createElement('canvas')
      place.append(canvas)
      const caption = figure.querySelector('figcaption')!
      try {
        const notes = new Map<string, string>()
        const describe = () => {
          const told = [...notes].map(([label, words]) => `${label}: ${words}`)
          caption.textContent = [options.caption, ...told].filter(Boolean).join(' · ')
        }
        const space = await makeSpace(model, canvas, options, {
          invalidate,
          report,
          note(label, words) {
            if (notes.get(label) === words) return
            if (words) notes.set(label, words)
            else notes.delete(label)
            describe()
          },
        })
        describe()
        views.push(space)
        return space
      } catch (error) {
        caption.textContent = `This picture could not be made: ${error instanceof Error ? error.message : error}`
        throw error
      }
    },

    reset,
    undo: model.undo,
    redo: model.redo,
    /** A value by its label, for the console: demo.find('radius').set(0.3). */
    find: model.find as (label: string) => Changeable<any>,
  }
  Object.assign(window, { demo: made })
  return made
}

/** A small button with a drawing in place of its name. */
function iconButton(name: string, path: string) {
  const button = document.createElement('button')
  button.title = name
  button.ariaLabel = name
  button.innerHTML = `<svg viewBox="0 0 17 16" aria-hidden="true"><path d="${path}"/></svg>`
  return button
}
