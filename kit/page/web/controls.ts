import { formula, type Formula } from '../core/expression.ts'
import type { Hold } from '../core/engine.ts'
import type { Model, Motion } from '../core/model.ts'
import type { Changeable, Known, Values } from '../core/values.ts'

export interface SliderRange {
  min: number
  max: number
  /** The smallest move. A 200th of the range by default. */
  step?: number
  format?: (value: number) => string
}

export interface SliderOptions extends SliderRange {
  value: number
}

/** A slider for one number inside a state. */
export interface PartOptions<S> extends SliderRange {
  of: Changeable<S>
  read(state: S): number
  write(state: S, value: number): NoInfer<S>
}

/** Buttons that say something about a state, and change it. */
export interface PartChoice<S, T> {
  of: Changeable<S>
  /** The option that describes the state, or null for none. */
  read(state: S): T | null
  write(state: S, option: T): NoInfer<S>
}

export type Controls = ReturnType<typeof makeControls>

/** The row of controls. Each shows what has been asked for, whoever asked, and is marked while the
 * page cannot show it. `report` is told about errors in the author's functions. */
export function makeControls(model: Model, bar: HTMLElement, report: (error: unknown) => void) {
  const refreshers: (() => void)[] = []
  const restarters: (() => void)[] = []

  /** Keep numbers from pushing the page about: their place may grow and never shrinks. Sentences may. */
  function steady(element: HTMLElement) {
    let widest = 0
    refreshers.push(() => {
      const width = element.offsetWidth
      if (width > widest && width < 260) element.style.minWidth = `${(widest = width)}px`
    })
  }
  /** Mark a control that asks for something the page cannot show. A control for part of a state is
   * left alone, because it may be a drag in a picture that asks. */
  function markUnmet(row: HTMLElement, value: Changeable<any>) {
    if (model.isControl(value))
      refreshers.push(() => {
        row.classList.toggle('unmet', !model.met(value))
      })
  }
  function labeled(label: string, ...parts: HTMLElement[]) {
    // A label around buttons would press the first of them.
    const row = document.createElement(parts[0] instanceof HTMLInputElement ? 'label' : 'div')
    row.className = 'control'
    const name = document.createElement('span')
    name.textContent = label
    row.append(name, ...parts)
    bar.append(row)
    return row
  }
  /** Everything from the first movement of an input element to its release is one edit.
   *
   * A browser sends no `change` for text that ends as it began, so leaving the field is a release
   * too. It sends one for every repeat of an arrow key that is held down, so those wait for the key. */
  function following<S>(
    input: HTMLInputElement,
    value: Changeable<S>,
    rule: () => (present: S) => S,
  ) {
    let hold: Hold<S> | undefined
    let keyIsDown = false
    function release() {
      hold?.release()
      hold = undefined
    }
    input.addEventListener('input', () => {
      try {
        const next = rule()
        hold ??= model.take(value)
        hold.move(next)
      } catch (error) {
        report(error)
      }
    })
    input.addEventListener('change', () => {
      if (!keyIsDown) release()
    })
    input.addEventListener('blur', () => {
      keyIsDown = false
      release()
    })
    if (input.type !== 'range') return
    input.addEventListener('keydown', () => {
      keyIsDown = true
    })
    input.addEventListener('keyup', () => {
      keyIsDown = false
      release()
    })
    for (const end of ['pointerup', 'pointercancel']) input.addEventListener(end, release)
  }
  function sliderFor<S>(
    label: string,
    value: Changeable<S>,
    range: SliderRange,
    read: (state: S) => number,
    write: (state: S, x: number) => S,
  ) {
    const { min, max, step = (max - min) / 200 } = range
    const digits = Math.max(0, Math.min(8, -Math.floor(Math.log10(step) + 1e-9)))
    const format = range.format ?? (x => x.toFixed(digits))
    const input = document.createElement('input')
    // Rounding can put the last step just past the end, where the browser would not go. Reaching a
    // little further lets it, and the value is brought back below.
    Object.assign(input, { type: 'range', min, max: max + 1e-6 * step, step })
    const output = document.createElement('output')
    const row = labeled(label, input, output)
    steady(output)
    markUnmet(row, value)
    following(input, value, () => {
      const x = Math.min(max, input.valueAsNumber)
      return present => write(present, x)
    })
    refreshers.push(() => {
      const asked = model.asked(value)
      if (asked === undefined) return
      const x = read(asked)
      input.valueAsNumber = x
      output.value = format(x)
    })
  }
  function checkRange(label: string, { min, max }: SliderRange) {
    if (!(min < max))
      throw new RangeError(`The slider “${label}” needs min < max, not ${min} and ${max}`)
  }

  /** A number between two limits. A value set from anywhere is brought within them. */
  function slider(label: string, options: SliderOptions): Changeable<number>
  /** A second way to change one number of a state, which may also be dragged or move by itself. */
  function slider<S>(label: string, options: PartOptions<S>): void
  function slider(label: string, options: SliderOptions | PartOptions<any>) {
    checkRange(label, options)
    const { min, max } = options
    if (!('of' in options)) {
      const value = model.control(label, options.value, x => Math.max(min, Math.min(max, x)))
      sliderFor(
        label,
        value,
        options,
        x => x,
        (_present, x) => x,
      )
      return value
    }
    const { of, read, write } = options
    // A state can leave the limits by itself. Bringing it back is the author's to do, so say so.
    model.test(of, state => {
      const x = read(state)
      if (!(x >= min && x <= max))
        throw new RangeError(`${label} is ${x}, outside its slider from ${min} to ${max}`)
    })
    sliderFor(label, of, options, read, write)
    return undefined
  }

  /** One of a few words or numbers. The first, unless another is given. */
  function choice<const T extends string | number>(
    label: string,
    options: readonly T[],
    first?: T,
  ): Changeable<T>
  /** Buttons that change a state in one of a few ways. */
  function choice<S, const T extends string | number>(
    label: string,
    options: readonly T[],
    part: PartChoice<S, T>,
  ): void
  function choice(
    label: string,
    options: readonly (string | number)[],
    given: string | number | PartChoice<any, any> = options[0]!,
  ) {
    if (typeof given === 'object') {
      choiceFor(label, options, given)
      return undefined
    }
    const value = model.control(label, given, next => {
      if (!options.includes(next))
        throw new RangeError(`“${next}” is not one of ${options.join(', ')}`)
      return next
    })
    choiceFor(label, options, {
      of: value,
      read: option => option,
      write: (_present, option) => option,
    })
    return value
  }
  function choiceFor<T extends string | number>(
    label: string,
    options: readonly T[],
    { of, read, write }: PartChoice<any, T>,
  ) {
    const group = document.createElement('span')
    group.className = 'choice'
    group.setAttribute('role', 'group')
    group.setAttribute('aria-label', label)
    const buttons = options.map(option => {
      const button = document.createElement('button')
      button.textContent = String(option)
      button.addEventListener('click', () => {
        try {
          of.change(present => write(present, option))
        } catch (error) {
          report(error)
        }
      })
      return button
    })
    group.append(...buttons)
    const row = labeled(label, group)
    markUnmet(row, of)
    refreshers.push(() => {
      const asked = model.asked(of)
      const chosen = asked === undefined ? null : read(asked)
      buttons.forEach((button, i) =>
        button.setAttribute('aria-pressed', String(options[i] === chosen)),
      )
    })
  }

  return {
    slider,
    choice,
    /** A typed function of the named variables. While it cannot be read, the last one that could
     * stays, and the reason is written beside it. */
    formula(label: string, text: string, names: readonly string[]): Changeable<Formula> {
      // One function for each text, so that typing something and taking it back changes nothing.
      const known = new Map<string, Formula>()
      function parsed(text: string) {
        const found = known.get(text) ?? formula(text, names)
        known.set(text, found)
        return found
      }
      const value = model.control(label, parsed(text))
      const input = document.createElement('input')
      Object.assign(input, { type: 'text', spellcheck: false, value: text })
      const reason = document.createElement('small')
      const row = labeled(label, input, reason)
      let typed: Formula | undefined
      restarters.push(() => {
        typed = undefined
      })
      following(input, value, () => {
        reason.textContent = ''
        try {
          typed = parsed(input.value)
        } catch (error) {
          reason.textContent = (error as Error).message
          typed = model.asked(value)!
        }
        return () => typed!
      })
      refreshers.push(() => {
        const asked = model.asked(value)!
        if (asked !== typed) {
          // undo, a button or a new start has changed it
          input.value = asked.text
          reason.textContent = ''
          typed = asked
        }
        row.classList.toggle('unmet', !model.met(value))
      })
      return value
    },
    /** All that a button changes is one edit. It may read any value of the page. */
    button(label: string, press: () => void) {
      const button = document.createElement('button')
      button.textContent = label
      button.addEventListener('click', () => {
        try {
          model.edit(label, press)
        } catch (error) {
          report(error)
        }
      })
      bar.append(button)
    },
    /** The button that starts and stops a motion. */
    motion(motion: Motion) {
      const button = document.createElement('button')
      button.addEventListener('click', () => (motion.running ? motion.stop() : motion.start()))
      bar.append(button)
      refreshers.push(() => {
        button.textContent = `${motion.running ? '❚❚' : '▶'} ${motion.label}`
        button.ariaLabel = `${motion.running ? 'Stop' : 'Run'}: ${motion.label}`
        button.setAttribute('aria-pressed', String(motion.running))
      })
    },
    /** A number or some words. null shows a dash. */
    readout<const I extends readonly Known<any>[]>(
      label: string,
      inputs: I,
      rule: (...inputs: Values<I>) => string | number | null,
    ) {
      const output = document.createElement('strong')
      labeled(label, output)
      steady(output)
      const checked = (...values: Values<I>) => {
        const words = rule(...values)
        if (/\b(NaN|Infinity)\b/.test(String(words)))
          throw new RangeError(`the words are “${words}”`)
        return words
      }
      model.drawing(`readout “${label}”`, inputs, checked, '', words => {
        output.textContent = words === null ? '–' : String(words)
      })
    },
    refresh: () => refreshers.forEach(refresh => refresh()),
    /** Forget words that could not be read. Everything else starts again with the model. */
    restart: () => restarters.forEach(restart => restart()),
  }
}
