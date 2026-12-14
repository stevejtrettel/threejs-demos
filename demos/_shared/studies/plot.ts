// Logical coordinates stay fixed as the stage expands or changes pixel density.
export function plot(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  function begin() {
    const w = Math.max(1, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)))
    if (canvas.width !== w || canvas.height !== w) canvas.width = canvas.height = w
    ctx.setTransform(w / 640, 0, 0, w / 640, 0, 0)
    ctx.fillStyle = '#09172a'
    ctx.fillRect(0, 0, 640, 640)
  }
  function label(text: string, x: number, y: number, color = '#a6bdce', right = false) {
    ctx.fillStyle = color
    ctx.textAlign = right ? 'right' : 'left'
    ctx.font = '16px system-ui'
    ctx.fillText(text, x, y)
  }
  function line(x: number, y: number, u: number, v: number, color = '#30445a') {
    ctx.strokeStyle = color
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(u, v)
    ctx.stroke()
  }
  function curve(
    values: ArrayLike<number>,
    y: number,
    h: number,
    color: string,
    width = 592,
    start = 24,
  ) {
    ctx.strokeStyle = color
    ctx.lineWidth = 2
    ctx.beginPath()
    for (let i = 0; i < values.length; i++)
      ctx.lineTo(
        start + (width * i) / (values.length - 1),
        y - h * Math.max(-1, Math.min(1, values[i]!)),
      )
    ctx.stroke()
  }
  return { ctx, begin, label, line, curve }
}
