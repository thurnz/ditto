/**
 * The duplicator scene: an imperative canvas/DOM engine mounted by <DittoScene>.
 *
 * Model: `th` is the drum angle. One full turn (TAU) feeds one sheet from the
 * rollers (lead = LEAD_START) to the front of the tray (lead = LEAD_END).
 * `print()` animates `th` to the end of the next turn; `render()` derives
 * everything (drum marks, the feeding sheet) from `th`.
 */
import { formatIssue } from '../lib/issue'
import {
  DRUM_BOX, DRUM_OUTLINE, DRUM_QUAD, FRAME, TRAY,
  clamp, quadTransform, solveHomography, type Point,
} from './geometry'
import { SHADOW_H, SHADOW_W, SHEET_H, SHEET_W, renderSheet, sheetShadow } from './paper'

const TAU = Math.PI * 2
const TRAY_IN = [11, 8] as const // tray size in inches, for honest rotations
const SW = 8.5 / TRAY_IN[0]
const SL = 5.5 / TRAY_IN[1]
/**
 * Starts with the front edge (and the solid part of its shadow) just behind the
 * roller line in SHEETS_CLIP, so the sheet slides out from under it instead of
 * popping in. The front edge is fully hidden from about 1.37.
 */
const LEAD_START = 1.4
const LEAD_END = 0.055
const MAX_SHEETS = 5

const HT = solveHomography([[0, 0], [1, 0], [1, 1], [0, 1]], TRAY)
/** Tray plane (u across, w front→back, both 0–1) → stage px. */
function trayPoint(u: number, w: number): Point {
  const d = HT[6] * u + HT[7] * w + 1
  return [(HT[0] * u + HT[1] * w + HT[2]) / d, (HT[3] * u + HT[4] * w + HT[5]) / d]
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const dpr = () => Math.min(2, window.devicePixelRatio || 1)

interface Sheet {
  el: HTMLDivElement
  shadow: HTMLImageElement
  wet: HTMLCanvasElement
  shade: HTMLDivElement
  text: string
  n: number
  lead: number
  /** Random settle offsets: across, front-back, rotation. */
  du: number
  dw: number
  rot: number
}

export interface Headline {
  text: string
  number: number
  /** True when a new sheet was just printed (announce it); false for the initial one. */
  printed: boolean
}

export interface DittoOptions {
  elements: {
    scene: HTMLElement
    stage: HTMLElement
    drum: HTMLCanvasElement
    sheets: HTMLElement
  }
  /** Issue number of the sheet on top of the tray at load. */
  firstNumber: number
  /** Called synchronously whenever a new sheet starts to feed. */
  takeAdvice: () => string
  /** Text for the two older copies under today's sheet. */
  olderAdvice: readonly string[]
  sheetHeader: string
  sheetFooter: string
  reducedMotion: boolean
  autoPrintMs: number
  /** Vertical px the rest of the page needs; the scene gets what is left. */
  getReserve: () => number
  onHeadline: (h: Headline) => void
}

export interface Ditto {
  print(): void
  layout(): void
  destroy(): void
}

export function createDitto(opts: DittoOptions): Ditto {
  const { scene, stage, drum, sheets: sheetsEl } = opts.elements
  const reduced = opts.reducedMotion
  const drumCtx = drum.getContext('2d')!
  const sheets: Sheet[] = []

  let scale = 1
  let number = opts.firstNumber
  let th = 0
  let cycleStart = 0
  let current: Sheet | null = null
  let anim: { from: number; to: number; t: number; d: number } | null = null
  let raf = 0
  let last = 0
  let touched = false
  let autoTimer = 0
  let resizeTimer = 0

  /* ---------- sheets ---------- */
  function makeSheet(text: string, n: number): Sheet {
    const { base, wet } = renderSheet({ text, issue: formatIssue(n), header: opts.sheetHeader, footer: opts.sheetFooter })
    const el = document.createElement('div')
    el.className = 'absolute left-0 top-0 h-[712px] w-[1100px] origin-top-left'
    base.className = 'absolute inset-0 h-full w-full'
    wet.className = 'absolute inset-0 h-full w-full transition-opacity duration-[2.6s] ease-[ease]'
    const shade = document.createElement('div')
    shade.className = 'absolute inset-0'
    el.append(base, wet, shade)

    const shadow = new Image()
    shadow.className = 'absolute left-0 top-0 h-[872px] w-[1260px] origin-top-left'
    shadow.src = sheetShadow()
    shadow.alt = ''
    sheetsEl.append(shadow, el)

    const s: Sheet = {
      el, shadow, wet, shade, text, n,
      lead: LEAD_START,
      du: (Math.random() - 0.5) * 0.09,
      dw: (Math.random() - 0.5) * 0.07,
      rot: ((Math.random() - 0.5) * 12 * Math.PI) / 180,
    }
    sheets.push(s)
    while (sheets.length > MAX_SHEETS) {
      const old = sheets.shift()!
      old.el.remove()
      old.shadow.remove()
    }
    return s
  }

  /** Position a sheet on the tray. `settle` 0→1 blends in its random resting offset. */
  function placeSheet(s: Sheet, settle: number) {
    const cu = (0.5 + s.du * settle) * TRAY_IN[0]
    const lead = s.lead + s.dw * settle
    const cw = (lead + SL / 2) * TRAY_IN[1]
    const a = s.rot * settle, ca = Math.cos(a), sa = Math.sin(a)
    const hw = (SW * TRAY_IN[0]) / 2, hl = (SL * TRAY_IN[1]) / 2
    const toStage = (x: number, z: number, ou = 0, ow = 0) =>
      trayPoint((cu + ou + x * ca - z * sa) / TRAY_IN[0], (cw + ow + x * sa + z * ca) / TRAY_IN[1])
    // texture top-left is the back-left of the sheet
    s.el.style.transform = quadTransform(SHEET_W, SHEET_H, [toStage(-hw, hl), toStage(hw, hl), toStage(hw, -hl), toStage(-hw, -hl)])
    // shadow: the same sheet nudged toward the front-right, with a soft margin
    const m = 0.6
    s.shadow.style.transform = quadTransform(SHADOW_W, SHADOW_H, [
      toStage(-hw - m, hl + m, 0.12, -0.16), toStage(hw + m, hl + m, 0.12, -0.16),
      toStage(hw + m, -hl - m, 0.12, -0.16), toStage(-hw - m, -hl - m, 0.12, -0.16),
    ])
    // the machine's shadow falls on the part of the sheet still near the rollers
    const back = lead + SL
    const yAt = (w: number) => ((back - w) / SL) * SHEET_H
    s.shade.style.background = `linear-gradient(to bottom, rgba(34,26,20,.3) ${yAt(1.02)}px, rgba(34,26,20,.12) ${yAt(0.93)}px, rgba(34,26,20,0) ${yAt(0.8)}px)`
  }

  /* ---------- drum: marks slide round its face as it turns ---------- */
  const marks = Array.from({ length: 70 }, () => ({
    a: Math.random(),
    l: 0.04 + Math.random() * 0.28,
    p: Math.random() * TAU,
    light: Math.random() > 0.45,
    o: 0.3 + Math.random() * 0.7,
  }))
  const Q = DRUM_QUAD
  function onDrum(a: number, s: number): Point {
    const t = [Q[0][0] + (Q[1][0] - Q[0][0]) * a, Q[0][1] + (Q[1][1] - Q[0][1]) * a]
    const b = [Q[3][0] + (Q[2][0] - Q[3][0]) * a, Q[3][1] + (Q[2][1] - Q[3][1]) * a]
    return [t[0] + (b[0] - t[0]) * s, t[1] + (b[1] - t[1]) * s]
  }
  function drawDrum(phi: number) {
    const k = scale * dpr()
    const x = drumCtx
    x.setTransform(1, 0, 0, 1, 0, 0)
    x.clearRect(0, 0, drum.width, drum.height)
    x.setTransform(k, 0, 0, k, -DRUM_BOX.x * k, -DRUM_BOX.y * k)
    x.save()
    x.beginPath()
    DRUM_OUTLINE.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)))
    x.closePath()
    x.clip()
    x.lineCap = 'round'
    for (const m of marks) {
      const psi = (((m.p + phi) % TAU) + TAU) % TAU
      if (psi > Math.PI) continue // round the back of the drum
      const s = (1 - Math.cos(psi)) / 2, face = Math.sin(psi)
      const [x0, y0] = onDrum(m.a, s), [x1, y1] = onDrum(Math.min(1, m.a + m.l), s)
      x.strokeStyle = m.light ? `rgba(255,252,245,${0.1 * face * m.o})` : `rgba(30,28,26,${0.09 * face * m.o})`
      x.lineWidth = 0.6 + face * 0.9
      x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke()
    }
    x.restore()
  }

  /* ---------- feeding ---------- */
  function feed() {
    const p = clamp((th - cycleStart) / TAU, 0, 1)
    if (p > 0 && !current) {
      current = makeSheet(opts.takeAdvice(), number + 1)
      current.wet.style.opacity = '1'
    }
    if (current) {
      current.lead = LEAD_START + (LEAD_END - LEAD_START) * p
      placeSheet(current, clamp((p - 0.82) / 0.18, 0, 1))
      if (p >= 1) finish()
    }
  }

  function finish() {
    const s = current!
    current = null
    cycleStart += TAU
    number++
    placeSheet(s, 1)
    requestAnimationFrame(() => { s.wet.style.opacity = '0' }) // ink dries
    opts.onHeadline({ text: s.text, number: s.n, printed: true })
  }

  function render() {
    drawDrum(th * 1.6)
    feed()
  }

  function tick(t: number) {
    raf = 0
    const dt = Math.min(0.1, (t - last) / 1000 || 0.016)
    last = t
    if (anim) {
      anim.t += dt
      const k = clamp(anim.t / anim.d, 0, 1)
      th = anim.from + (anim.to - anim.from) * ease(k)
      if (k >= 1) { th = anim.to; anim = null }
    }
    render()
    if (anim) wake()
  }

  function wake() {
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick) }
  }

  function interact() {
    touched = true
    clearTimeout(autoTimer)
  }

  function print() {
    interact()
    if (reduced) { th = cycleStart + TAU; render(); th = cycleStart; return }
    // pressing again mid-print queues one more turn
    const to = (anim ? anim.to : cycleStart) + TAU
    const from = th
    anim = { from, to, t: 0, d: clamp(((to - from) / TAU) * 1.5, 0.6, 2.6) }
    wake()
  }

  /* ---------- layout: scale the stage to fit what the page leaves ---------- */
  function layout() {
    const vw = document.documentElement.clientWidth
    const vh = window.innerHeight
    const mw = FRAME.x1 - FRAME.x0, mh = FRAME.y1 - FRAME.y0
    const k = Math.max(0.3, Math.min((vw - 20) / mw, (vh - opts.getReserve()) / mh, 1.3))
    scale = k
    scene.style.height = `${mh * k}px`
    stage.style.transform = `scale(${k})`
    stage.style.left = `${vw / 2 - (FRAME.x0 + mw / 2) * k}px`
    stage.style.top = `${-FRAME.y0 * k}px`
    const d = dpr()
    drum.width = DRUM_BOX.w * k * d
    drum.height = DRUM_BOX.h * k * d
    render()
  }

  function onResize() {
    clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(layout, 100)
  }

  /* ---------- boot ---------- */
  layout()
  // the tray already holds today's copy and two older ones
  const older = opts.olderAdvice
  const preset: [string, number][] = [[older[0], number - 2], [older[1], number - 1], [opts.takeAdvice(), number]]
  for (const [text, n] of preset) {
    const s = makeSheet(text, n)
    s.lead = LEAD_END
    s.wet.style.opacity = '0'
    placeSheet(s, 1)
  }
  opts.onHeadline({ text: preset[2][0], number, printed: false })
  if (opts.autoPrintMs && !reduced) {
    autoTimer = window.setTimeout(() => { if (!touched) { print(); touched = false } }, opts.autoPrintMs)
  }
  window.addEventListener('resize', onResize)

  return {
    print,
    layout,
    destroy() {
      cancelAnimationFrame(raf)
      clearTimeout(autoTimer)
      clearTimeout(resizeTimer)
      window.removeEventListener('resize', onResize)
      sheetsEl.replaceChildren()
    },
  }
}
