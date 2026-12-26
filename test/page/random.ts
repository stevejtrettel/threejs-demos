/** Numbers that look random and are the same on every run. */
export function randomNumbers(seed: number) {
  let state = seed >>> 0
  const next = () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 2 ** 32
  }
  return {
    next,
    /** A whole number from 0 to n − 1. */
    below: (n: number) => Math.floor(next() * n),
  }
}
