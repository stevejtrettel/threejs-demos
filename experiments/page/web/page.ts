import './page.css'
import { makeModel } from '../core/model.ts'
import type { Changeable, Known, Values } from '../core/values.ts'
import { makeChart, type ChartOptions } from './chart.ts'
import { makeControls } from './controls.ts'
import { makeSpace, type SpaceOptions } from './space.ts'

export interface PageOptions {
  title: string
  /** A few words under the title. */
  about?: string
  /** Whether undo also covers sliders, choices and formulas. True by default. */
  undoSliders?: boolean
  /** Where to put the page. The whole window by default. */
  host?: HTMLElement
}

export type Page = ReturnType<typeof page>

/** The longest time one frame may stand for, in seconds. After a pause, time goes on from there. */
const LONGEST = 0.05

/** One demo: a heading, pictures, controls, and the values that keep them in agreement. */
export function page({ title, about = '', undoSliders = true, host = document.body }: PageOptions) {
  if (host === document.body) document.title = title
  const root = document.createElement('main')
  root.className = 'demo-page'
  root.innerHTML = `
    <header><h1></h1><p></p></header>
    <div class="problem" role="status"></div>
    <section class="pictures"></section>
    <footer><div class="controls"></div><div class="history"><button>Undo</button><button>Redo</button></div></footer>`
  const part = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!
  part('h1').textContent = title
  part('header p').textContent = about
  host.append(root)
  const pictures = part('.pictures')
  const problem = part('.problem')

  const views: { render?(): void, dispose(): void }[] = []
  let frame = 0
  let last = 0
  let disposed = false
  const model = makeModel({ controls: undoSliders }, invalidate)
  const controls = makeControls(model, part('.controls'), report)

  // Frames. One is asked for when something has changed, and at every refresh while something runs.

  function invalidate() {
    if (!frame && !disposed) frame = requestAnimationFrame(show)
  }
  function show(now: number) {
    frame = 0
    if (model.running && last) model.tick(Math.min(LONGEST, (now - last)/1000))
    else model.settle()
    last = model.running ? now : 0
    controls.refresh()
    refreshProblem()
    undo!.disabled = !model.canUndo
    redo!.disabled = !model.canRedo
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
    const outcome = failure ? ' The page stays at the last settings that worked until this is changed.' : ' It was taken back.'
    problem.append(reason, outcome)
  }

  // Undo

  const [undo, redo] = root.querySelectorAll<HTMLButtonElement>('.history button')
  undo!.addEventListener('click', () => model.undo())
  redo!.addEventListener('click', () => model.redo())
  function undoWithKeys(event: KeyboardEvent) {
    if (event.key.toLowerCase() !== 'z' || !(event.metaKey || event.ctrlKey)) return
    // A text field has an undo of its own. With two pages on the screen, the keys go to the one in use.
    if (event.target instanceof HTMLInputElement && event.target.type === 'text') return
    if (host !== document.body && !root.matches(':hover, :focus-within')) return
    event.preventDefault()
    event.shiftKey ? model.redo() : model.undo()
  }
  document.addEventListener('keydown', undoWithKeys)

  // Pictures

  function panel(caption: string, share: number) {
    const panel = document.createElement('figure')
    panel.style.flexGrow = String(share)
    const place = document.createElement('div')
    const words = document.createElement('figcaption')
    words.textContent = caption
    panel.append(place, words)
    pictures.append(panel)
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
    motion<S, const I extends readonly Known<any>[]>(label: string, state: Changeable<S>, inputs: I,
      rule: (state: S, dt: number, ...inputs: Values<I>) => NoInfer<S>, options?: { running?: boolean }) {
      const motion = model.motion(label, state, inputs, rule, options)
      controls.motion(motion)
      return motion
    },

    /** A flat chart. */
    chart(options: ChartOptions) {
      const { panel: figure, place } = panel(options.caption ?? '', options.share ?? 1)
      figure.classList.add('chart')
      if (options.height) place.style.maxHeight = `${options.height}px`
      const chart = makeChart(model, place, options, report)
      views.push(chart)
      return chart
    },
    /** A picture in space. Wait for it before drawing. */
    async space(options: SpaceOptions = {}) {
      const { panel: figure, place } = panel('Loading…', options.share ?? 2)
      figure.classList.add('space')
      const canvas = document.createElement('canvas')
      place.append(canvas)
      const space = await makeSpace(model, canvas, options, { invalidate, report })
      figure.querySelector('figcaption')!.textContent = options.caption ?? ''
      views.push(space)
      return space
    },

    undo: model.undo,
    redo: model.redo,
    /** A value by its label, for the console: demo.find('radius').set(0.3). */
    find: model.find as (label: string) => Changeable<any>,
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', undoWithKeys)
      for (const view of views) view.dispose()
      root.remove()
    },
  }
  Object.assign(window, { demo: made })
  return made
}
