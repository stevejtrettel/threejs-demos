// Pictures on the unit square whose opposite sides match.
import * as T from 'three-study/webgpu'

const SIZE = 1024
const colors = { a: '#e4572e', b: '#1b7f9c', paper: '#f4ecd8', ink: '#23313a' }

function picture(draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d')!
  // Coordinates from 0 to 1 with y up.
  ctx.setTransform(SIZE, 0, 0, -SIZE, 0, SIZE)
  ctx.fillStyle = colors.paper
  ctx.fillRect(0, 0, 1, 1)
  draw(ctx)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.anisotropy = 16
  return texture
}

/** The loops y = 0 and x = 0. Half of each lies along each of two sides. */
function drawLoops(ctx: CanvasRenderingContext2D) {
  const half = 0.03
  ctx.fillStyle = colors.b
  for (const x of [0, 1]) ctx.fillRect(x - half, 0, 2 * half, 1)
  ctx.fillStyle = colors.a
  for (const y of [0, 1]) ctx.fillRect(0, y - half, 1, 2 * half)
}

function drawSquares(ctx: CanvasRenderingContext2D) {
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      if ((i + j) % 2) continue
      ctx.fillStyle = ((i >> 1) + (j >> 1)) & 1 ? colors.a : colors.b
      ctx.fillRect(i / 8, j / 8, 1 / 8, 1 / 8)
    }
  }
}

/** Vladimir Arnold drew the action of [2 1; 1 1] on the face of a cat. This one
 * sits across the corner of the square, where the torus faces the viewer. */
function drawCat(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = colors.b
  ctx.fillRect(0, 0, 1, 1)
  for (const x of [0, 1]) {
    for (const y of [0, 1]) {
      ctx.save()
      ctx.translate(x, y - 0.05)
      // The way around x is about twice as long in space as the way around y.
      ctx.scale(0.4, 0.8)
      drawFace(ctx)
      ctx.restore()
    }
  }
}

/** A face about the origin, a little less than one unit wide. */
function drawFace(ctx: CanvasRenderingContext2D) {
  const disk = (x: number, y: number, rx: number, ry: number, color: string) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI)
    ctx.fill()
  }
  for (const side of [-1, 1]) {
    ctx.fillStyle = colors.a
    ctx.beginPath()
    ctx.moveTo(0.34 * side, 0.42)
    ctx.lineTo(0.06 * side, 0.22)
    ctx.lineTo(0.36 * side, -0.02)
    ctx.fill()
  }
  disk(0, -0.04, 0.37, 0.32, colors.a)
  ctx.strokeStyle = colors.ink
  ctx.lineWidth = 0.012
  for (const side of [-1, 1]) {
    disk(0.15 * side, 0.03, 0.075, 0.085, colors.paper)
    disk(0.15 * side, 0.03, 0.025, 0.075, colors.ink)
    for (const tilt of [-0.05, 0, 0.05]) {
      ctx.beginPath()
      ctx.moveTo(0.1 * side, -0.14 + tilt / 3)
      ctx.lineTo(0.44 * side, -0.14 + tilt)
      ctx.stroke()
    }
  }
  disk(0, -0.11, 0.04, 0.028, colors.ink)
}

export const patterns = { Loops: drawLoops, Squares: drawSquares, Cat: drawCat }
export type Pattern = keyof typeof patterns
export const patternTexture = (name: Pattern) => picture(patterns[name])
