import './page.css'
import type { Result } from './draw.ts'
import { surfaceView } from './view.ts'

export interface Page {
  title: string
  text: string
  eye: [number, number, number]
  colors: [low: string, high: string]
  spacings: number[]
  /** The worker receives a spacing and returns a Result or an error message. */
  worker: () => Worker
  facts: (result: Result) => Record<string, string | number>
}

export async function surfacePage({ title, text, eye, colors, spacings, worker, facts }: Page) {
  document.title = title
  document.body.innerHTML = `<main class="implicit">
    <aside>
      <h1>${title}</h1>
      ${text}
      <label>Spacing <select>${spacings.map((h) => `<option>${h}</option>`).join('')}</select></label>
      <label><input type="checkbox"> Show triangles</label>
      <p role="status"></p>
      <dl></dl>
    </aside>
    <canvas aria-label="${title}. Drag to orbit, scroll to zoom."></canvas>
  </main>`
  const find = <E extends Element>(selector: string) => document.querySelector<E>(selector)!
  const select = find<HTMLSelectElement>('select')
  const triangles = find<HTMLInputElement>('input')
  const status = find<HTMLElement>('[role=status]')
  const view = await surfaceView(find<HTMLCanvasElement>('canvas'), eye, ...colors)

  let running: Worker | undefined
  function grow() {
    running?.terminate()
    running = worker()
    status.textContent = 'Growing charts…'
    running.onerror = ({ message }) => (status.textContent = message)
    running.onmessage = ({ data }: MessageEvent<Result | string>) => {
      if (typeof data === 'string') {
        status.textContent = data
        return
      }
      status.textContent = ''
      view.show(data)
      find('dl').innerHTML = Object.entries(facts(data))
        .map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`)
        .join('')
    }
    running.postMessage(Number(select.value))
  }
  select.onchange = grow
  triangles.onchange = () => view.showEdges(triangles.checked)
  grow()
}
