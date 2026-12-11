import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import plateUrl from '../assets/images/plate.webp'
import strutsUrl from '../assets/images/struts.webp'
import { CONFIG } from '../config'
import { createDitto, type Ditto, type Headline } from '../ditto/engine'
import { DRUM_BOX, SHEETS_CLIP, STAGE, STRUTS } from '../ditto/geometry'
import { createAdviceSource } from '../lib/advice'

export interface DittoSceneHandle {
  print(): void
}

interface Props {
  ref?: Ref<DittoSceneHandle>
  firstNumber: number
  onHeadline: (h: Headline) => void
  onReady?: () => void
  /** Vertical px the rest of the page needs; the machine is scaled into what remains. */
  getReserve: () => number
}

const FONTS = ['104px DType', '16px DSans', '12px DMono']

function preload(src: string) {
  const img = new Image()
  img.src = src
  return img.decode().catch(() => {})
}

/**
 * The photographed duplicator with its live layers. React owns the DOM skeleton;
 * the engine in src/ditto/engine.ts draws into it and animates it imperatively.
 */
export function DittoScene({ ref, firstNumber, onHeadline, onReady, getReserve }: Props) {
  const sceneRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const drumRef = useRef<HTMLCanvasElement>(null)
  const sheetsRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<Ditto | null>(null)
  const [ready, setReady] = useState(false)

  // The engine outlives renders; let it always call the latest props.
  const latest = useRef({ onHeadline, onReady, getReserve })
  useLayoutEffect(() => { latest.current = { onHeadline, onReady, getReserve } })

  useImperativeHandle(ref, () => ({ print: () => engineRef.current?.print() }), [])

  useEffect(() => {
    const ac = new AbortController()
    const advice = createAdviceSource({
      url: CONFIG.adviceUrl,
      fallbackLines: CONFIG.fallbackAdvice,
      signal: ac.signal,
    })

    Promise.all([
      advice.prime(),
      preload(plateUrl),
      preload(strutsUrl),
      ...FONTS.map((f) => document.fonts.load(f).catch(() => {})),
    ]).then(() => {
      if (ac.signal.aborted) return
      engineRef.current = createDitto({
        elements: {
          scene: sceneRef.current!,
          stage: stageRef.current!,
          drum: drumRef.current!,
          sheets: sheetsRef.current!,
        },
        firstNumber,
        takeAdvice: advice.take,
        olderAdvice: advice.fallback(2),
        sheetHeader: CONFIG.sheetHeader,
        sheetFooter: CONFIG.sheetFooter,
        reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        autoPrintMs: CONFIG.autoPrintMs,
        getReserve: () => latest.current.getReserve(),
        onHeadline: (h) => latest.current.onHeadline(h),
      })
      setReady(true)
      latest.current.onReady?.()
    })

    return () => {
      ac.abort()
      engineRef.current?.destroy()
      engineRef.current = null
    }
  }, [firstNumber])

  return (
    <div
      ref={sceneRef}
      className={`relative z-1 h-[min(60vh,574px)] w-full flex-none overflow-x-clip overflow-y-visible transition-opacity duration-500 ${ready ? 'opacity-100' : 'opacity-0'}`}
    >
      <div className="absolute inset-0 select-none">
        <div
          ref={stageRef}
          className="absolute top-0 left-0 origin-top-left"
          style={{ width: STAGE.W, height: STAGE.H }}
        >
          <img
            src={plateUrl}
            alt="A 1950s spirit duplicator"
            draggable={false}
            className="absolute top-0 left-0 block mask-[radial-gradient(ellipse_50%_50%_at_50%_50%,#000_80%,transparent_100%)]"
            style={{ width: STAGE.W, height: STAGE.H }}
          />
          <canvas
            ref={drumRef}
            aria-hidden="true"
            className="pointer-events-none absolute"
            style={{ left: DRUM_BOX.x, top: DRUM_BOX.y, width: DRUM_BOX.w, height: DRUM_BOX.h }}
          />
          <div
            ref={sheetsRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0"
            style={{ width: STAGE.W, height: STAGE.H, clipPath: SHEETS_CLIP }}
          />
          <img
            src={strutsUrl}
            alt=""
            draggable={false}
            className="pointer-events-none absolute"
            style={{ left: STRUTS[0], top: STRUTS[1], width: STRUTS[2], height: STRUTS[3] }}
          />
        </div>
      </div>
    </div>
  )
}
