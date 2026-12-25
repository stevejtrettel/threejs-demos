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

export type Controls = ReturnType<typeof makeControls>

/** The row of controls. Each shows what has been asked for, whoever asked, and is marked while the
 * page cannot show it. `report` is told about errors in the author's functions. */
export function makeControls(model: Model, bar: HTMLElement, report: (error: unknown) => void) {
  const refreshers: (() => void)[] = []

  /** Keep words from pushing the page about: their place may grow and never shrinks. */
  function steady(element: HTMLElement) {
    let widest = 0
    refreshers.push(() => {
      const width = element.offsetWidth
      if (width > widest) element.style.minWidth = `${widest = width}px`
    })
  }
  function labeled(label: string, ...parts: HTMLElement[]) {
    const row = document.createElement('label')
    const name = document.createElement('span')
    name.textContent = label
    row.append(name, ...parts)
    bar.append(row)
    return row
  }
  /** Everything from the first movement of an input element to its release is one edit. */
  function following<S>(input: HTMLInputElement, value: Changeable<S>, rule: () => (present: S) => S) {
    let hold: Hold<S> | undefined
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
      hold?.release()
      hold = undefined
    })
  }
  function sliderFor<S>(label: string, value: Changeable<S>, range: SliderRange, read: (state: S) => number, write: (state: S, x: number) => S) {
    const { min, max, step = (max - min)/200 } = range
    const digits = Math.max(0, Math.min(8, -Math.floor(Math.log10(step) + 1e-9)))
    const format = range.format ?? (x => x.toFixed(digits))
    const input = document.createElement('input')
    Object.assign(input, { type: 'range', min, max, step })
    const output = document.createElement('output')
    const row = labeled(label, input, output)
    steady(output)
    following(input, value, () => {
      const x = input.valueAsNumber
      return present => write(present, x)
    })
    refreshers.push(() => {
      const asked = model.asked(value)
      if (asked === undefined) return
      const x = read(asked)
      input.valueAsNumber = x
      output.value = format(x)
      row.classList.toggle('unmet', !model.met(value))
    })
  }
  function checkRange(label: string, { min, max }: SliderRange) {
    if (!(min < max)) throw new RangeError(`The slider “${label}” needs min < max, not ${min} and ${max}`)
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
      sliderFor(label, value, options, x => x, (_present, x) => x)
      return value
    }
    const { of, read, write } = options
    // A state can leave the limits by itself. Bringing it back is the author's to do, so say so.
    model.test(of, state => {
      const x = read(state)
      if (!(x >= min && x <= max)) throw new RangeError(`${label} is ${x}, outside its slider from ${min} to ${max}`)
    })
    sliderFor(label, of, options, read, write)
    return undefined
  }

  return {
    slider,
    choice<const T extends string | number>(label: string, options: readonly T[], value: T = options[0]!): Changeable<T> {
      const choice = model.control<T>(label, value, next => {
        if (!options.includes(next)) throw new RangeError(`“${next}” is not one of ${options.join(', ')}`)
        return next
      })
      const select = document.createElement('select')
      for (const option of options) select.append(new Option(String(option)))
      const row = labeled(label, select)
      select.addEventListener('change', () => choice.set(options[select.selectedIndex]!))
      refreshers.push(() => {
        select.selectedIndex = options.indexOf(model.asked(choice)!)
        row.classList.toggle('unmet', !model.met(choice))
      })
      return choice
    },
    /** A typed function of the named variables. While it cannot be read, the last one that could
     * stays, and the reason is written beside it. */
    formula(label: string, text: string, names: readonly string[]): Changeable<Formula> {
      const value = model.control(label, formula(text, names))
      const input = document.createElement('input')
      Object.assign(input, { type: 'text', spellcheck: false, value: text })
      const reason = document.createElement('small')
      const row = labeled(label, input, reason)
      let typed: Formula | undefined
      following(input, value, () => {
        reason.textContent = ''
        try {
          typed = formula(input.value, names)
        } catch (error) {
          reason.textContent = (error as Error).message
          typed = model.asked(value)!
        }
        return () => typed!
      })
      refreshers.push(() => {
        const asked = model.asked(value)!
        if (asked !== typed) {         // undo, or a button, has changed it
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
        try { model.edit(label, press) } catch (error) { report(error) }
      })
      bar.append(button)
    },
    /** The button that starts and stops a motion. */
    motion(motion: Motion) {
      const button = document.createElement('button')
      button.addEventListener('click', () => motion.running ? motion.stop() : motion.start())
      bar.append(button)
      refreshers.push(() => {
        button.textContent = `${motion.running ? 'Stop' : 'Run'}: ${motion.label}`
        button.setAttribute('aria-pressed', String(motion.running))
      })
    },
    /** A number or some words. null shows a dash. */
    readout<const I extends readonly Known<any>[]>(label: string, inputs: I, rule: (...inputs: Values<I>) => string | number | null) {
      const output = document.createElement('strong')
      labeled(label, output)
      steady(output)
      const checked = (...values: Values<I>) => {
        const words = rule(...values)
        if (/\b(NaN|Infinity)\b/.test(String(words))) throw new RangeError(`the words are “${words}”`)
        return words
      }
      model.drawing(`readout “${label}”`, inputs, checked, '', words => { output.textContent = words === null ? '–' : String(words) })
    },
    refresh: () => refreshers.forEach(refresh => refresh()),
  }
}
