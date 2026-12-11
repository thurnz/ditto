/** Film-grain overlay across the whole viewport. */
export function Grain() {
  return (
    <svg aria-hidden="true" className="pointer-events-none fixed inset-0 z-3 h-full w-full opacity-[.08] mix-blend-overlay">
      <filter id="grain-noise">
        <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves={2} stitchTiles="stitch" />
        <feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 .55 0" />
      </filter>
      <rect width="100%" height="100%" filter="url(#grain-noise)" />
    </svg>
  )
}
