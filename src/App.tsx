import { useCallback, useRef, useState } from 'react'
import { DittoScene, type DittoSceneHandle } from './components/DittoScene'
import { Grain } from './components/Grain'
import { CONFIG } from './config'
import type { Headline } from './ditto/engine'
import { dayOfYear, formatIssue } from './lib/issue'

const today = dayOfYear()

export default function App() {
  const scene = useRef<DittoSceneHandle>(null)
  const header = useRef<HTMLElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const footer = useRef<HTMLElement>(null)

  const [ready, setReady] = useState(false)
  const [issue, setIssue] = useState(today)
  const [advice, setAdvice] = useState('')
  const [announcement, setAnnouncement] = useState('')

  const onHeadline = useCallback(({ text, number, printed }: Headline) => {
    setIssue(number)
    setAdvice(text)
    if (printed) setAnnouncement(`${formatIssue(number)}: ${text}`)
  }, [])

  const getReserve = useCallback(
    () =>
      (header.current?.offsetHeight ?? 0) +
      (button.current?.offsetHeight ?? 0) +
      (footer.current?.offsetHeight ?? 0) +
      40,
    [],
  )

  const { credit } = CONFIG
  const mailto = `mailto:${credit.email}`

  return (
    <>
      <main className="flex min-h-svh flex-col items-center">
        <div className="flex-1" />
        <header ref={header} className="relative z-4 px-5 pt-[clamp(16px,3vh,32px)] text-center">
          <h1 className="text-[clamp(30px,3vw,44px)] leading-none font-[640] tracking-[-.035em]">{CONFIG.title}</h1>
          <p className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 font-mono text-[11px] leading-[1.4] tracking-[.1em] text-muted uppercase sm:text-[12.5px] sm:tracking-[.14em]">
            <b className="font-normal text-violet">{formatIssue(issue)}</b>
            <i className="hidden h-px w-[22px] bg-muted/40 sm:inline-block" />
            <span>{CONFIG.tagline}</span>
          </p>
        </header>

        <p className="sr-only">{advice}</p>
        <p className="sr-only" aria-live="polite">{announcement}</p>

        <DittoScene
          ref={scene}
          firstNumber={today}
          onHeadline={onHeadline}
          onReady={() => setReady(true)}
          getReserve={getReserve}
        />

        <button
          ref={button}
          type="button"
          disabled={!ready}
          onClick={() => scene.current?.print()}
          className="group relative z-4 inline-flex cursor-pointer items-center gap-2.5 rounded-md bg-plum px-[22px] py-[13px] text-[15px] text-[#f6f2ff] shadow-[0_1px_0_#120d1d,0_10px_22px_-12px_#2b234099] hover:bg-plum-hover active:translate-y-px disabled:cursor-wait disabled:opacity-70 sm:text-base"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="transition-transform duration-500 group-hover:rotate-120">
            <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M12.6 1.6v3.1H9.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{CONFIG.another}</span>
        </button>

        <div className="flex-1" />

        <footer ref={footer} className="relative z-4 px-4 pt-3.5 pb-[18px] text-center font-mono text-[11px] leading-normal tracking-[.12em] text-muted-soft uppercase sm:text-xs">
          {credit.label}{' '}
          <a href={credit.url} className="footer-link" target="_blank" rel="noopener noreferrer">
            {credit.name}
          </a>
          {' · '}
          <a href={mailto} className="footer-link tracking-[.04em] normal-case">{credit.email}</a>
        </footer>
      </main>
      <Grain />
    </>
  )
}
