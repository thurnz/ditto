/**
 * Procedural textures for the printed sheets: paper, ink and contact shadow.
 * All drawing is in the sheet's own texture space (SHEET_W × SHEET_H, 8.5 × 5.5 in).
 */
export const SHEET_W = 1100
export const SHEET_H = 712
export const SHADOW_W = 1260
export const SHADOW_H = 872

const INK_DRY = '#7a62c4'
const INK_WET = 'rgba(110,60,240,.55)'
const WASH = '#6a4fd0'

export function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

const ctx = (c: HTMLCanvasElement) => c.getContext('2d')!

function noise(n: number, lo: number, hi: number) {
  const c = canvas(n, n), x = ctx(c), d = x.createImageData(n, n)
  for (let i = 0; i < d.data.length; i += 4) {
    const v = lo + Math.random() * (hi - lo)
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v
    d.data[i + 3] = 255
  }
  x.putImageData(d, 0, 0)
  return c
}

let paperCache: HTMLCanvasElement | null = null
/** Blank paper with fibres, room light and edge thickness. Drawn once, shared by every sheet. */
function paper(): HTMLCanvasElement {
  if (paperCache) return paperCache
  const W = SHEET_W, H = SHEET_H
  const c = canvas(W, H), x = ctx(c)
  x.fillStyle = '#fbf6ea'; x.fillRect(0, 0, W, H)
  const g = x.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(160,140,110,.12)')
  x.fillStyle = g; x.fillRect(0, 0, W, H)
  x.globalCompositeOperation = 'soft-light'; x.globalAlpha = 0.32
  x.fillStyle = x.createPattern(noise(160, 40, 215), 'repeat')!; x.fillRect(0, 0, W, H)
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.lineWidth = 1
  for (let i = 0; i < 900; i++) { // fibres
    const px = Math.random() * W, py = Math.random() * H, a = Math.random() * 6.3, l = 3 + Math.random() * 9
    x.strokeStyle = Math.random() > 0.5 ? 'rgba(120,100,70,.1)' : 'rgba(255,255,255,.5)'
    x.beginPath(); x.moveTo(px, py)
    x.quadraticCurveTo(px + (Math.cos(a + 1) * l) / 2, py + (Math.sin(a + 1) * l) / 2, px + Math.cos(a) * l, py + Math.sin(a) * l)
    x.stroke()
  }
  // the room's light: warmer, a touch dimmer away from the window (upper left)
  x.globalCompositeOperation = 'multiply'
  const L = x.createLinearGradient(0, 0, W, H)
  L.addColorStop(0, '#fffefb'); L.addColorStop(1, '#f7f2ea')
  x.fillStyle = L; x.fillRect(0, 0, W, H)
  x.globalCompositeOperation = 'source-over'
  // edges catch a little grime
  const e = x.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.62)
  e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(90,70,40,.05)')
  x.fillStyle = e; x.fillRect(0, 0, W, H)
  // paper thickness: a hairline of shade on the edges, a lit lip on the near ones
  x.strokeStyle = 'rgba(70,52,34,.45)'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, W - 3, H - 3)
  x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 2
  x.beginPath(); x.moveTo(3, 4); x.lineTo(W - 4, 4); x.stroke()
  return (paperCache = c)
}

function wrap(x: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const t = line ? line + ' ' + word : word
    if (x.measureText(t).width > max && line) { lines.push(line); line = word } else line = t
  }
  lines.push(line)
  return lines
}

export interface SheetCopy {
  text: string
  /** Top-left label, e.g. "No. 042". */
  issue: string
  header: string
  footer: string
}

/** Black-on-transparent text with an uneven, worn transfer. */
function inkMask({ text, issue, header, footer }: SheetCopy) {
  const W = SHEET_W, H = SHEET_H
  const c = canvas(W, H), x = ctx(c)
  x.fillStyle = '#000'; x.textBaseline = 'alphabetic'
  x.font = '26px DType, monospace'; x.letterSpacing = '3px'
  x.fillText(issue.toUpperCase(), 90, 92)
  x.textAlign = 'right'; x.fillText(header.toUpperCase(), W - 90, 92)
  x.fillRect(90, 110, W - 180, 2.2)
  x.textAlign = 'left'; x.letterSpacing = '0px'

  // Largest size that fits in 3 lines; long API slips may shrink further and use more lines.
  const maxBlock = 460
  let fs = 118
  let lines: string[] = [text]
  for (; fs >= 36; fs -= 2) {
    x.font = `${fs}px DType, monospace`
    lines = wrap(x, text, W - 200)
    if (lines.length <= 3 && fs >= 50) break
    if (fs < 50 && lines.length * fs * 1.12 <= maxBlock) break
  }
  const lh = fs * 1.12
  const top = (H - lines.length * lh) / 2 + fs * 0.82 + 6
  lines.forEach((l, i) => x.fillText(l, 96, top + i * lh))
  x.font = '24px DType, monospace'; x.letterSpacing = '2px'
  x.fillText(footer, 96, H - 72)

  // uneven transfer: the master runs dry toward one side, and the paper's tooth skips
  x.globalCompositeOperation = 'destination-out'
  const fade = x.createLinearGradient(0, 0, W, 0)
  fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(0.55, 'rgba(0,0,0,.08)'); fade.addColorStop(1, 'rgba(0,0,0,.3)')
  x.fillStyle = fade; x.fillRect(0, 0, W, H)
  for (let i = 0; i < 60; i++) {
    const px = Math.random() * W, py = Math.random() * H, r = 30 + Math.random() * 120
    const g = x.createRadialGradient(px, py, 0, px, py, r)
    g.addColorStop(0, `rgba(0,0,0,${0.06 + Math.random() * 0.16})`); g.addColorStop(1, 'rgba(0,0,0,0)')
    x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2)
  }
  for (let i = 0; i < 9000; i++) {
    x.globalAlpha = 0.2 + Math.random() * 0.5
    const s = 0.8 + Math.random() * 1.6
    x.fillRect(Math.random() * W, Math.random() * H, s, s)
  }
  return c
}

function tint(mask: HTMLCanvasElement, color: string, blur: number, ghost: boolean) {
  const c = canvas(SHEET_W, SHEET_H), x = ctx(c)
  if (ghost) { x.globalAlpha = 0.2; x.filter = `blur(${blur + 1.2}px)`; x.drawImage(mask, 4, 3) }
  x.globalAlpha = 1; x.filter = `blur(${blur}px)`; x.drawImage(mask, 0, 0); x.filter = 'none'
  x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, SHEET_W, SHEET_H)
  return c
}

/**
 * A printed sheet as two canvases: `base` (paper + dried ink) and `wet`
 * (fresh, brighter ink, faded out after printing).
 */
export function renderSheet(copy: SheetCopy) {
  const W = SHEET_W, H = SHEET_H
  const mask = inkMask(copy)
  const base = canvas(W, H), bx = ctx(base)
  bx.drawImage(paper(), 0, 0)
  // the faint purple wash every ditto copy carries
  bx.globalAlpha = 0.05
  for (let i = 0; i < 14; i++) {
    const px = Math.random() * W, py = Math.random() * H, r = 80 + Math.random() * 220
    const g = bx.createRadialGradient(px, py, 0, px, py, r)
    g.addColorStop(0, WASH); g.addColorStop(1, 'rgba(106,79,208,0)')
    bx.fillStyle = g; bx.fillRect(px - r, py - r, r * 2, r * 2)
  }
  bx.globalAlpha = 1; bx.globalCompositeOperation = 'multiply'
  bx.drawImage(tint(mask, INK_DRY, 1.05, true), 0, 0)
  bx.globalCompositeOperation = 'source-over'

  const wet = canvas(W, H)
  ctx(wet).drawImage(tint(mask, INK_WET, 1.1, false), 0, 0)
  return { base, wet }
}

let shadowCache: string | null = null
/** Soft contact shadow under a sheet, as a data URL. Drawn once. */
export function sheetShadow(): string {
  if (shadowCache) return shadowCache
  const c = canvas(SHADOW_W, SHADOW_H), x = ctx(c)
  x.shadowColor = 'rgba(40,28,16,.42)'; x.shadowBlur = 34
  x.fillStyle = 'rgba(40,28,16,.42)'; x.fillRect(80, 80, SHEET_W, SHEET_H)
  return (shadowCache = c.toDataURL())
}
