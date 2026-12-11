# AGENTS.md

Guidance for coding agents working on **The Daily Ditto**.

## What this is

A single-page "advice generator" hero. A photograph of a 1950s spirit duplicator (ditto machine) prints a fresh piece of advice onto a sheet of paper. The sheet feeds out of the rollers into the tray, still wet with violet ink, and the ink dries. New advice comes from the [Advice Slip API](https://api.adviceslip.com/).

- **Design source of truth:** `docs/mockup/The Daily Ditto.html`, a self-contained HTML prototype with fonts and images inlined as base64. Treat it as read-only reference: when behavior or visuals are in doubt, match the mockup.
- **Interactions:**
  - The **Print another** button prints one sheet.
  - After `CONFIG.autoPrintMs` (7 s) with no interaction, one sheet prints by itself.
  - Pressing the button during a print queues another turn.
  - There is **no crank interaction**. The mockup's drag code is disabled there, and leaving it out is a deliberate decision. Don't add it back unless asked.

### Settled decisions

- The issue number is the day of the year plus one per print ("No. 345"). Don't switch it to the API's slip id.
- The two older sheets under today's copy use local fallback lines, so the page load doesn't wait on extra API calls.
- The scene stays hidden and the button disabled until the first slip arrives or its request times out (5 s).

## Stack

| Tool | Notes |
| --- | --- |
| Vite 8 | `@vitejs/plugin-react` |
| React 19 | `ref` is a regular prop, so no `forwardRef` is needed |
| TypeScript 7 | Strict by default. `noUnusedLocals`, `noUnusedParameters` and `erasableSyntaxOnly` are on, so **no `enum`s and no parameter properties** |
| Tailwind CSS 4 | `@tailwindcss/vite`, CSS-first config. **There is no `tailwind.config.js`**: theme tokens live in `@theme` in `src/index.css` |
| oxlint | Configured in `.oxlintrc.json` |

There is no test runner yet. If you add one, use Vitest.

## Commands

```sh
npm install
npm run dev       # dev server on http://localhost:5173
npm run build     # tsc -b && vite build → dist/
npm run lint      # oxlint
npm run preview   # serve dist/
```

Before you finish a change, both `npm run build` and `npm run lint` must pass with no errors.

## Layout

```
src/
  main.tsx              React root (StrictMode)
  App.tsx               Page shell: header, issue number, button, footer, a11y live region
  config.ts             ALL copy and tunables (title, credit, autoPrintMs, API URL, fallback advice)
  index.css             Tailwind import, @font-face, @theme tokens, base styles
  components/
    DittoScene.tsx      React wrapper: DOM skeleton for the machine; boots/destroys the engine
    Grain.tsx           Fixed film-grain SVG overlay
  ditto/                Framework-free rendering engine (no React imports here)
    engine.ts           Animation loop, sheet feeding, layout/scaling, auto-print
    geometry.ts         Photo measurements (stage px), homography, matrix3d helper
    paper.ts            Procedural canvas textures: paper, ink mask, wet/dry ink, shadow
  lib/
    advice.ts           Advice Slip API client and prefetch queue with local fallback
    issue.ts            Day-of-year issue number and "No. 042" formatting
  assets/
    fonts/              DSans.ttf, DMono.ttf, DType.otf (extracted from the mockup)
    images/             plate.webp (machine photo), struts.webp (overlay drawn above sheets)
```

## Architecture

### React shell vs. imperative engine

React renders the static DOM skeleton (stage, plate image, drum canvas, sheets container, struts image). It then hands those elements to `createDitto()` in `src/ditto/engine.ts`. From then on the engine owns them: it creates the sheet DOM nodes, sets transforms and draws to canvases on `requestAnimationFrame`. The engine talks back to React only through callbacks: `onHeadline`, `takeAdvice` and `getReserve`.

Rules:
- **Don't move per-frame state into React state.** Re-rendering at 60 fps would be slow, and React would fight the engine for its DOM nodes.
- **Keep `src/ditto/` free of React.** Anything new the engine needs should arrive through `DittoOptions`.
- `createDitto()` returns `destroy()`, and `destroy()` must undo everything: the rAF loop, timers, the resize listener and the sheet nodes. React StrictMode mounts, unmounts and remounts in dev, so leaked listeners or a doubled engine show up immediately.
- `DittoScene` keeps its latest props in a ref (`latest`), so the effect runs once while the engine still calls the current callbacks.

### Coordinates

Everything in `geometry.ts` and `engine.ts` is in **stage px**, the photo's native 1344 × 756 space. `layout()` scales the whole `#stage` with a single CSS `scale(k)` to fit the viewport minus `getReserve()`, which is the height of the header, button and footer. These constants were measured by hand against `plate.webp`. Don't scale them, round them or "clean them up", or the sheets will stop lining up with the tray.

Sheets are mapped onto the tray plane with a 4-point homography (`solveHomography`) and placed with a CSS `matrix3d()` (`quadTransform`). Physical sizes are in inches: an 8.5 × 5.5 in sheet on an 11 × 8 in tray.

### Print cycle

`th` is the drum angle, and one full turn (`TAU`) prints one sheet. `print()` animates `th` to the end of the next turn, and `render()` derives everything from `th`:
1. When the turn starts, `feed()` calls `takeAdvice()` **synchronously** and creates the sheet.
2. The sheet slides from `LEAD_START` to `LEAD_END` and settles with a small random offset and rotation.
3. At the end of the turn, `finish()` fires `onHeadline({ printed: true })` and fades out the wet ink layer.

At most 5 sheets stay in the DOM.

## Advice API

- **Endpoint:** `GET https://api.adviceslip.com/advice`. The response looks like `{ "slip": { "id": 58, "advice": "..." } }`. CORS is open (`*`), and no key is needed.
- **The API caches for about 2 s** (`cache-control: max-age=2`), so back-to-back requests return the same slip. `lib/advice.ts` handles this:
  - It spaces requests at least 2.1 s apart.
  - It requests with `cache: 'no-store'`.
  - It refetches any slip id it has seen recently.
- **Prefetching is required:** the engine needs text the instant a sheet starts feeding, so `createAdviceSource` keeps a small queue (`depth = 2`):
  - `prime()` waits for the first slip before the scene boots.
  - `take()` returns immediately and refills the queue in the background.
- **Fallback:** when a request fails or times out (5 s), `take()` returns lines from `CONFIG.fallbackAdvice`, shuffled with a seed from the date. The two older decorative sheets under today's copy always use the fallback deck.
- `normalizeAdvice()` maps curly quotes and ellipses to ASCII. **The bundled fonts are subsetted to printable ASCII plus `· – — ’ →`.** Any other character falls back to a system font on the sheet canvas. Normalize new punctuation here rather than swapping fonts.
- Long slips are handled in `paper.ts` (`inkMask`): the font size shrinks until the text fits in 3 lines, and below 50 px more lines are allowed within a height budget. Check long advice visually after you change that logic.

## Styling conventions

- Use Tailwind utilities in JSX. Use the theme tokens from `src/index.css` instead of raw hex values:

  | Kind | Tokens |
  | --- | --- |
  | Colors | `bg-paper`, `text-ink`, `bg-plum`, `hover:bg-plum-hover`, `text-violet`, `text-muted`, `text-muted-soft` |
  | Fonts | `font-sans` (DM Sans), `font-mono` (Anonymous Pro), `font-type` (TeX Gyre Cursor) |

- Arbitrary values (`text-[clamp(...)]`, `tracking-[.14em]`) are fine when you are matching the mockup exactly.
- Positions and sizes in stage px are set as inline `style` from `geometry.ts` constants, not as Tailwind classes, so the numbers have a single source.
- The engine assigns Tailwind classes to the DOM nodes it creates (in `engine.ts`). Tailwind 4 auto-detects classes in `.ts` files, so keep those class strings **complete literals**. Never build one dynamically, such as `` `w-[${n}px]` ``.
- Font family names `DSans`, `DMono` and `DType` are referenced by name in canvas code (`x.font = '26px DType, monospace'`), so don't rename them. The scene waits on `document.fonts.load(...)` before drawing, so canvas text never renders in a fallback font.
- Mobile breakpoint: the mockup used `max-width: 640px`. Here that is written mobile-first, as the base style plus `sm:` overrides.

## Accessibility

- The current advice is mirrored into a visually hidden `<p>`, and each new print is announced through an `aria-live="polite"` region. Canvas text is not readable by screen readers, so **every print must keep updating both**.
- When `prefers-reduced-motion` is set, printing is instant and auto-print is disabled. Keep that behavior.
- Keep visible focus styles (`a:focus-visible` and `button:focus-visible` in `index.css`).

## Gotchas

- `docs/mockup/*.html` is about 260 KB of base64. Don't read it whole; strip the `base64,...` runs first, for example: `sed -E 's/base64,[A-Za-z0-9+\/=]{100,}/base64,<STRIPPED>/g'`.
- Headless Chrome screenshots driven by virtual time (`--virtual-time-budget`) do **not** advance `requestAnimationFrame`, so prints never appear to finish. Verify animations in a real browser or with Playwright using real waits.
- Headless Chrome enforces a minimum window width of about 500 px, so screenshots at "390 px" look cropped. That comes from the tool, not the layout.
- The footer credit (name and email) comes from the mockup and lives in `CONFIG.credit`. Change it only if asked.

## Fonts and licenses

- DM Sans: SIL OFL
- Anonymous Pro: SIL OFL
- TeX Gyre Cursor: GUST Font License

All three were extracted unchanged from the mockup.
