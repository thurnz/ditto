import { dayOfYear } from './issue'

/**
 * Advice comes from the Advice Slip API (https://api.adviceslip.com).
 *
 * Quirks this module works around:
 * - The API caches `/advice` for ~2 s, so two requests close together return
 *   the same slip. Requests are spaced out and repeats are refetched.
 * - The duplicator takes a sheet's text synchronously, at the moment the sheet
 *   starts to feed, so slips are prefetched into a small queue.
 * - When the network fails the queue falls back to a local, date-seeded deck.
 */

interface SlipResponse {
  slip?: { id: number; advice: string }
}

export interface AdviceSource {
  /** Resolves once the first slip has arrived (or the request failed). Never rejects. */
  prime(): Promise<void>
  /** The next piece of advice, immediately. Refills the queue in the background. */
  take(): string
  /** Lines from the local deck, for the decorative copies under today's sheet. */
  fallback(count: number): string[]
}

interface Options {
  url: string
  fallbackLines: readonly string[]
  signal: AbortSignal
  /** How many slips to keep ready. */
  depth?: number
  timeoutMs?: number
}

const API_CACHE_MS = 2100
const RECENT = 30

/** Map punctuation the bundled (subsetted) fonts lack onto ASCII. */
export function normalizeAdvice(text: string): string {
  return text
    .replace(/[“”„]/g, '"')
    .replace(/[‘‚]/g, "'")
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ')
    .trim()
}

/** A shuffle of the local lines, seeded by the date so a day is stable. */
function seededDeck(lines: readonly string[], now = new Date()): string[] {
  let seed = now.getFullYear() * 1000 + dayOfYear(now)
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return lines
    .map((t) => [rnd(), t] as const)
    .sort((a, b) => a[0] - b[0])
    .map((x) => x[1])
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (ms <= 0 || signal.aborted) return resolve()
    const t = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => { clearTimeout(t); resolve() }, { once: true })
  })
}

export async function fetchSlip(url: string, signal: AbortSignal, timeoutMs = 5000) {
  const res = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
  })
  if (!res.ok) throw new Error(`Advice API responded ${res.status}`)
  const data = (await res.json()) as SlipResponse
  if (!data.slip?.advice) throw new Error('Advice API returned no slip')
  return { id: data.slip.id, text: normalizeAdvice(data.slip.advice) }
}

export function createAdviceSource({ url, fallbackLines, signal, depth = 2, timeoutMs }: Options): AdviceSource {
  const deck = seededDeck(fallbackLines)
  let deckIndex = 0
  const nextLocal = () => deck[deckIndex++ % deck.length]

  const ready: string[] = []
  const recent: number[] = []
  let lastFetch = -Infinity
  let filling: Promise<void> | null = null

  /** One fresh slip, or null if the API is unavailable. */
  async function fresh(): Promise<string | null> {
    for (let attempt = 0; attempt < 3 && !signal.aborted; attempt++) {
      await sleep(lastFetch + API_CACHE_MS - performance.now(), signal)
      if (signal.aborted) return null
      lastFetch = performance.now()
      try {
        const slip = await fetchSlip(url, signal, timeoutMs)
        if (recent.includes(slip.id)) continue // served from the API's cache; try again
        recent.push(slip.id)
        if (recent.length > RECENT) recent.shift()
        return slip.text
      } catch (err) {
        if (!signal.aborted) console.warn('[advice] falling back to local deck:', err)
        return null
      }
    }
    return null
  }

  function fill(): Promise<void> {
    filling ??= (async () => {
      while (ready.length < depth && !signal.aborted) {
        const text = await fresh()
        if (text === null) break
        ready.push(text)
      }
    })().finally(() => { filling = null })
    return filling
  }

  return {
    async prime() {
      const text = await fresh()
      if (text !== null) ready.push(text)
      void fill()
    },
    take() {
      const text = ready.shift() ?? nextLocal()
      void fill()
      return text
    },
    fallback(count) {
      return Array.from({ length: count }, (_, i) => deck[(deck.length - 1 - (i % deck.length))])
    },
  }
}
