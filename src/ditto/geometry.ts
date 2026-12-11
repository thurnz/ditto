/**
 * Measurements taken from the photograph of the machine (plate.webp).
 * Everything is in "stage px": the photo's own 1344 × 756 coordinate space.
 * The stage is scaled as a whole to fit the viewport, so never convert these.
 */
export type Point = readonly [number, number]

export const STAGE = { W: 1344, H: 756 } as const

/** The part of the photo the layout keeps on screen. */
export const FRAME = { x0: 200, x1: 1125, y0: 88, y1: 662 } as const

/** Where the strut overlay (struts.webp) sits, drawn over the sheets: x, y, w, h. */
export const STRUTS = [354, 376, 343, 165] as const

/**
 * Output tray corners for (u, w) = (0,0), (1,0), (1,1), (0,1), where u runs
 * across the tray and w from front to back: front-left, front-right, back-right, back-left.
 */
export const TRAY: readonly Point[] = [[213, 500], [493, 641], [655, 532], [368, 412]]

/** Outline of the visible face of the drum, for clipping its moving marks. */
export const DRUM_OUTLINE: readonly Point[] = [
  [497, 150], [560, 146], [786, 211], [758, 252], [724, 330], [718, 372], [470, 334], [461, 252], [476, 186],
]

/** The drum face as a quad, for placing marks on it: top-left, top-right, bottom-right, bottom-left. */
export const DRUM_QUAD: readonly Point[] = [[495, 150], [785, 215], [722, 378], [462, 330]]

/** Canvas box the drum marks are drawn into: x, y, w, h. */
export const DRUM_BOX = { x: 450, y: 136, w: 350, h: 250 } as const

/** Clip for the sheets layer, so paper disappears under the rollers. */
export const SHEETS_CLIP = 'polygon(60px 280px,680px 483px,698px 489px,702px 756px,60px 756px)'

/** 4-point homography mapping src → dst; returns the 3×3 matrix row-major. */
export function solveHomography(src: readonly Point[], dst: readonly Point[]): number[] {
  const A: number[][] = []
  const b: number[] = []
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i]
    const [X, Y] = dst[i]
    A.push([x, y, 1, 0, 0, 0, -x * X, -y * X]); b.push(X)
    A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]); b.push(Y)
  }
  // Gauss–Jordan elimination with partial pivoting
  for (let i = 0; i < 8; i++) {
    let p = i
    for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r
    ;[A[i], A[p]] = [A[p], A[i]]
    ;[b[i], b[p]] = [b[p], b[i]]
    for (let r = 0; r < 8; r++) {
      if (r === i) continue
      const f = A[r][i] / A[i][i]
      for (let c = i; c < 8; c++) A[r][c] -= f * A[i][c]
      b[r] -= f * b[i]
    }
  }
  return [...b.map((v, i) => v / A[i][i]), 1]
}

/** CSS matrix3d() that maps the local rect (0,0,w,h) onto the quad p[0..3]. */
export function quadTransform(w: number, h: number, p: readonly Point[]): string {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3
  const den = dx1 * dy2 - dx2 * dy1
  const g = (dx3 * dy2 - dx2 * dy3) / den
  const k = (dx1 * dy3 - dx3 * dy1) / den
  const a = x1 - x0 + g * x1, bb = x3 - x0 + k * x3
  const d = y1 - y0 + g * y1, e = y3 - y0 + k * y3
  return `matrix3d(${a / w},${d / w},0,${g / w},${bb / h},${e / h},0,${k / h},0,0,1,0,${x0},${y0},0,1)`
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
