export const icons = {
  reset: '<path d="M3 4v6h6"/><path d="M3.5 9a9 9 0 1 1 1.4 9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/>',
  moon: '<path d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  restore: '<path d="M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4"/>',
  settings:
    '<path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/>',
  play: '<path fill="currentColor" d="M7 4.9a.8.8 0 0 1 1.2-.7l11 7.1a.8.8 0 0 1 0 1.4l-11 7.1a.8.8 0 0 1-1.2-.7z"/>',
  pause: '<path stroke-width="4" d="M8 5v14M16 5v14"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.5"/>',
}
export const icon = (name: keyof typeof icons) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`
export const button = (id: string, glyph: keyof typeof icons, title: string) =>
  `<button id="${id}" aria-label="${title}" title="${title}">${icon(glyph)}</button>`

export function rings(n: number, offset: number) {
  const shapes = Array.from(
    { length: n },
    (_, i) =>
      `<ellipse cx="22" cy="22" rx="${7 + offset}" ry="18" transform="rotate(${(180 * i) / n} 22 22) translate(${offset} 0)"/>`,
  ).join('')
  return `<svg viewBox="0 0 44 44" aria-hidden="true">${shapes}</svg>`
}
