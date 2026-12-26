export const n = 256
export const recipes = [
  { name: 'Maze', feed: 0.029, kill: 0.057 },
  { name: 'Spots', feed: 0.0367, kill: 0.064 },
  { name: 'Coral', feed: 0.0545, kill: 0.062 },
]
export function seed() {
  let state = 512
  const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 2 ** 32
  const a = new Float32Array(n * n * 2)
  for (let i = 0; i < n * n; i++) a[2 * i] = 1
  for (let k = 0; k < 68; k++) {
    const x = Math.floor(n * rand()),
      y = Math.floor(n * rand()),
      r = 5 + 6 * rand()
    for (let j = -11; j <= 11; j++)
      for (let i = -11; i <= 11; i++) {
        if (i * i + j * j > r * r) continue
        const p = 2 * (((x + i + n) % n) + n * ((y + j + n) % n))
        a[p] = 0.48 + 0.04 * rand()
        a[p + 1] = 0.24 + 0.04 * rand()
      }
  }
  return a
}
// Unit timestep. Axial weights 2/3 and diagonal weights 1/6 give
// isotropic leading spatial error and zero row sums.
export function step(a: Float32Array, b: Float32Array, feed: number, kill: number) {
  for (let y = 0; y < n; y++) {
    const top = ((y + n - 1) % n) * n,
      bot = ((y + 1) % n) * n
    for (let x = 0; x < n; x++) {
      const l = (x + n - 1) % n,
        r = (x + 1) % n,
        i = 2 * (n * y + x)
      const u = a[i]!,
        v = a[i + 1]!,
        reaction = u * v * v
      for (let c = 0; c < 2; c++) {
        const cross =
          a[2 * (n * y + l) + c]! +
          a[2 * (n * y + r) + c]! +
          a[2 * (top + x) + c]! +
          a[2 * (bot + x) + c]!
        const diag =
          a[2 * (top + l) + c]! +
          a[2 * (top + r) + c]! +
          a[2 * (bot + l) + c]! +
          a[2 * (bot + r) + c]!
        const lap = (4 * cross + diag - 20 * a[i + c]!) / 6
        b[i + c] = c
          ? v + 0.08 * lap + reaction - (feed + kill) * v
          : u + 0.16 * lap - reaction + feed * (1 - u)
      }
    }
  }
}
