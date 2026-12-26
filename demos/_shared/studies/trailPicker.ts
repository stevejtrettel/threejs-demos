import { trailStyles, type TrailStyle } from 'kit/three'
import './trailPicker.css'

const shapes = {
  Ribbon: '<path d="M2 10H32V2Z"/>',
  Comet: '<path d="M1 6L28 2Q35 2 35 6T28 10Z"/>',
  Bead: '<path d="M2 5H30V7H2Z"/><circle cx="30" cy="6" r="5"/>',
  Tube: '<path d="M4 8Q15 2 31 5" stroke="currentColor" stroke-width="6" stroke-linecap="round" fill="none"/>',
}
export const trailPicker = `<section class="trailPicker" aria-label="Trail style">${trailStyles
  .map(
    name =>
      `<button data-trail="${name}"><svg viewBox="0 0 36 12" aria-hidden="true">${shapes[name]}</svg>${name}</button>`,
  )
  .join('')}</section>`

export function chooseTrail(root: HTMLElement, update: () => void) {
  const picker = root.querySelector<HTMLElement>('.trailPicker')!
  const buttons = picker.querySelectorAll<HTMLButtonElement>('[data-trail]')
  const param = new URLSearchParams(location.search).get('trail')
  let style: TrailStyle = trailStyles.find(name => name.toLowerCase() === param) ?? 'Comet'
  function show(visible = true) {
    picker.hidden = !visible
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.trail === style)))
    return style
  }
  buttons.forEach(
    b =>
      (b.onclick = () => {
        style = b.dataset.trail as TrailStyle
        update()
      }),
  )
  return {
    show,
    reset() {
      style = 'Comet'
    },
  }
}
