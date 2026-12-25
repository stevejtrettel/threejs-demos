import './page.css'

/** A canvas beside a column of controls and readings. */
export function page(title: string, text: string) {
  document.title = title
  document.body.innerHTML = '<canvas></canvas><aside><h1></h1><p></p><div class="controls"></div><dl></dl></aside>'
  const query = <E extends Element>(selector: string) => document.querySelector<E>(selector)!
  query('h1').textContent = title
  query('p').textContent = text
  const controls = query('.controls')
  const readings = new Map<string, HTMLElement>()

  function choose<V>(label: string, options: readonly V[], initial: V, change: (value: V) => void) {
    const row = document.createElement('div')
    row.append(label)
    for (const option of options) {
      const button = document.createElement('button')
      button.textContent = String(option)
      button.ariaPressed = String(option === initial)
      button.onclick = () => {
        for (const other of row.querySelectorAll('button')) other.ariaPressed = String(other === button)
        change(option)
      }
      row.append(button)
    }
    controls.append(row)
  }
  function toggle(label: string, checked: boolean, change: (on: boolean) => void) {
    const row = document.createElement('label')
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.checked = checked
    box.onchange = () => change(box.checked)
    row.append(box, label)
    controls.append(row)
  }
  function read(name: string, value: string) {
    let cell = readings.get(name)
    if (!cell) {
      const term = document.createElement('dt')
      term.textContent = name
      cell = document.createElement('dd')
      query('dl').append(term, cell)
      readings.set(name, cell)
    }
    cell.textContent = value
  }
  return { canvas: query<HTMLCanvasElement>('canvas'), choose, toggle, read }
}
