# The Daily Ditto

An advice generator dressed up as a 1950s spirit duplicator. Press **Print another** and the ditto machine turns its drum, feeds a fresh sheet into the tray still wet with violet ink, and lets it dry. Each sheet carries a new piece of advice from the [Advice Slip API](https://api.adviceslip.com/).

## Features

- **Print on demand:** the button prints one sheet. Press it during a print to queue another turn.
- **Auto-print:** after 7 seconds without interaction, the machine prints a sheet by itself.
- **Issue numbers:** each sheet is numbered by the day of the year, plus one per print ("No. 345").
- **Works offline:** if the API fails or takes longer than 5 seconds, the machine prints from a built-in deck of advice.
- **Accessible:** every print is announced to screen readers, and with `prefers-reduced-motion` set, printing is instant and auto-print is off.

## Getting started

Requires Node.js 20.19+ or 22.12+ (needed by Vite 8).

```sh
npm install
npm run dev       # dev server on http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run lint` | Lint with oxlint |

## Tech stack

Vite 8, React 19, TypeScript 7, Tailwind CSS 4 and oxlint.

## How it works

React renders the static scene: the machine photo, the drum canvas and an empty container for sheets. It then hands those elements to a small framework-free engine in `src/ditto/` that runs the animation with `requestAnimationFrame`:

- Sheets are drawn procedurally on canvas: paper texture, ink, and a wet layer that fades as the ink dries.
- Each sheet is mapped onto the tray in the photo with a 4-point homography and placed with a CSS `matrix3d()` transform.
- Advice is prefetched into a small queue, so text is ready the instant a sheet starts feeding.

Copy and settings (title, auto-print delay, API URL, fallback advice) live in [`src/config.ts`](src/config.ts).

```
src/
  App.tsx          Page shell: header, button, footer, screen-reader live region
  config.ts        Copy and tunables
  components/      React wrapper for the scene, film-grain overlay
  ditto/           Rendering engine: animation loop, geometry, canvas textures
  lib/             Advice API client and issue numbering
  assets/          Fonts and machine images
docs/mockup/       Original HTML design prototype
```

Contributors and coding agents should read [`AGENTS.md`](AGENTS.md) for architecture details and conventions.

## Credits

- Design by [Fritz Mauring](https://www.linkedin.com/in/fritzmauring)
- Advice from the [Advice Slip API](https://api.adviceslip.com/)
- Fonts: [DM Sans](https://fonts.google.com/specimen/DM+Sans) and [Anonymous Pro](https://fonts.google.com/specimen/Anonymous+Pro) (SIL Open Font License), [TeX Gyre Cursor](https://www.gust.org.pl/projects/e-foundry/tex-gyre) (GUST Font License)
