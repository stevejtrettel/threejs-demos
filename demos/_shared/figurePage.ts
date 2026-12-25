/** A plain page for demos made of flat figures: a heading, a row of figures and a row of controls. */
import './figurePage.css'

export function figurePage(title: string, about: string) {
  document.title = title
  const root = document.createElement('main')
  root.className = 'figure-page'
  root.innerHTML = '<header><h1></h1><p></p></header><div class="figures"></div><footer></footer>'
  root.querySelector('h1')!.textContent = title
  root.querySelector('p')!.textContent = about
  document.body.append(root)
  const figures = root.querySelector<HTMLElement>('.figures')!
  const controls = root.querySelector('footer')!

  /** A place for one figure. Its share of the row or column is `grow`. */
  function panel(grow = 1) {
    const host = document.createElement('div')
    host.style.flex = `${grow} 1 0`
    figures.append(host)
    return host
  }
  function labeled(name: string, input: HTMLElement) {
    const wrapper = document.createElement('label')
    wrapper.append(name, input)
    controls.append(wrapper)
    return wrapper
  }
  function slider(name: string, options: { min: number, max: number, step: number, value: number }, change: () => void) {
    const input = document.createElement('input')
    const output = document.createElement('output')
    input.type = 'range'
    for (const key of ['min', 'max', 'step', 'value'] as const) input[key] = String(options[key])
    const show = () => { output.textContent = input.value }
    input.addEventListener('input', () => { show(); change() })
    labeled(name, input).append(output)
    show()
    return {
      get value() { return input.valueAsNumber },
      /** Rounded to the step and kept inside the limits, by the browser. */
      set value(next: number) { input.valueAsNumber = next; show() },
    }
  }
  function select<const T extends string>(name: string, choices: readonly T[], change: () => void) {
    const input = document.createElement('select')
    for (const choice of choices) input.append(new Option(choice))
    input.addEventListener('change', change)
    labeled(name, input)
    return { get value() { return input.value as T } }
  }
  function checkbox(name: string, checked: boolean, change: () => void) {
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.checked = checked
    input.addEventListener('change', change)
    labeled(name, input)
    return { get value() { return input.checked } }
  }
  function text(name: string, value: string, change: () => void) {
    const input = document.createElement('input')
    input.value = value
    input.addEventListener('change', change)
    labeled(name, input)
    return input
  }
  function button(name: string, press: () => void) {
    const input = document.createElement('button')
    input.textContent = name
    input.addEventListener('click', press)
    controls.append(input)
  }
  const readout = document.createElement('output')
  readout.className = 'readout'
  root.append(readout)

  return { figures, panel, slider, select, checkbox, text, button, say(words: string) { readout.textContent = words } }
}
