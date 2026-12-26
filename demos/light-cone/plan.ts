import type { Palette } from '../_shared/studies/palettes.ts'
import { systems, type MeshData } from './model.ts'

export function plan(canvas: HTMLCanvasElement) {
  canvas.width = canvas.height = 660
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(3, 0, 0, -3, 330, 330)
  return (data: MeshData, row: number, palette: Palette, dark: boolean) => {
    const { positions, extent, rays, uv } = data
    const scale = 96 / extent
    ctx.clearRect(-110, -110, 220, 220)
    ctx.lineWidth = 0.7
    ctx.strokeStyle = dark ? '#caeaff33' : '#00334444'
    ctx.beginPath()
    for (let j = -4; j <= 4; ++j) {
      ctx.moveTo(-100, j * 24)
      ctx.lineTo(100, j * 24)
      ctx.moveTo(j * 24, -100)
      ctx.lineTo(j * 24, 100)
    }
    ctx.stroke()
    function point(i: number, j: number) {
      const k = 3 * (i + j * (rays + 1))
      ctx.lineTo(positions[k]! * scale, positions[k + 1]! * scale)
    }
    // Draw actual trajectories nearest to 32 evenly spaced launch angles.
    ctx.lineWidth = 0.9
    ctx.strokeStyle = palette.accent
    ctx.globalAlpha = 0.53
    ctx.beginPath()
    let ray = 0
    for (let i = 0; i < 32; i++) {
      while (ray < rays && uv[2 * ray]! < i / 32 - 1e-7) ray++
      ctx.moveTo(0, 0)
      for (let j = 1; j <= row; j++) point(ray, j)
    }
    ctx.stroke()
    ctx.globalAlpha = 1
    ctx.strokeStyle = palette.curve
    ctx.lineWidth = 2.7
    ctx.beginPath()
    for (let i = 0; i <= rays; i++) point(i, row)
    ctx.stroke()
    function dot(x: number, y: number, r: number, color: string) {
      ctx.beginPath()
      ctx.arc(x * scale, y * scale, r, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
    }
    for (const h of systems[data.system].holes) {
      dot(...h.center, 6, dark ? '#c2d5e2' : '#fdfaf1')
      dot(...h.center, 4.7, '#080f18')
    }
    dot(0, 0, 3.8, palette.curve)
  }
}
