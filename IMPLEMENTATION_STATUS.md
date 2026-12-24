# LINE — Implementation Status

## Phase Roadmap

- [x] **Phase 1 — Foundation**
  - Initialized Git repository (`main` branch) and linked `origin` to `https://github.com/DevTamem/Line.git`.
  - Scaffolded Vite + React + TypeScript directly in the root `Line` folder.
  - Installed Tailwind CSS v4 (`@tailwindcss/vite`), `motion`, `lenis`, and `flubber` (with TypeScript ambient declarations in `src/types/flubber.d.ts`).
  - Created empty `public/images/` directory (no placeholder images created).
  - Configured `.gitignore`, `vercel.json`, Google Fonts (`Inter` + `JetBrains Mono`), `src/index.css`, `src/utils/math.ts`, `src/components/SmoothScroll.tsx`, `src/components/chrome/FilmGrain.tsx`, `src/components/chrome/CornerChrome.tsx`, and `src/App.tsx`.
  - **⛔ STOP & WAIT GATE:** Awaiting user to drop raw images into `public/images/` and confirm before starting Phase 2.

- [x] **Phase 2 — Assets**
  - Converted and resized all 5 raw JPEGs to compressed `.webp`:
    - `mountain.webp` (1920×1281, 162.7 KB)
    - `canyon.webp` (1400×933, 149.4 KB)
    - `courtyard.webp` (1400×1750, 136.6 KB)
    - `towers.webp` (1400×1867, 203.6 KB)
    - `blur.webp` (1400×2100, 30.5 KB)
  - Verified transparent alpha on `mountain-ridge.png` (1920×1281, exact 1:1 pixel alignment with `mountain.webp`) and filled 2,174 interior pinhole/speck pixels inside the black ridge.
  - Deleted all 5 raw `.jpg` source files.
  - Extracted 65-point normalized bottom-left ridge silhouette SVG path into `src/data/ridge.ts` (`viewBox="0 0 1000 667.2"`).

- [x] **Phase 3 — Act 01 (Intro)**
  - Built `src/components/acts/Act01Intro.tsx` (`450vh` · `#000000`) with a `3000px × 3000px` 2D camera rig, single continuous SVG `<path>` with smooth quadratic (`Q`) 90° corners, RAF camera lag, micro-zoom travel curve, flashing square vector anchor nodes at corners, responsive mobile scaling, stretching `I` vertical hand-off into Act 02, and `prefers-reduced-motion` static fallback.
- [x] **Phase 4 — Act 02 (The Eye)**
  - Built `src/components/acts/Act02Eye.tsx` (`500vh` · `#000000`) with the 5-stage scroll timeline: vertical drop (`0.00–0.25`), `-90deg` pivot & `1→2.0` zoom anchored at `50% 58%` (`0.25–0.45`), dual-Bézier zero-seam eye morph with mirrored `<clipPath>` (`0.45–0.65`), paused scripted glance right → left → center (`0.65–0.85`), and smooth `0→1` cursor-tracking blend (`0.85–0.90`) with elliptical clamping, 3D pupil parallax, subtle center dilation, autonomous idle blinks, and closing hairline hand-off into Act 03.
- [x] **Phase 5 — Act 03 (The Horizon)**
  - Built `src/components/acts/Act03Horizon.tsx` (`400vh` · `#000000` → `#FFFFFF`) with the flat-line-to-ridge morph (`0.00–0.28`), exact `object-cover`-aligned upward `<clipPath>` peel (`0.26–0.56`), bottom-corner vector anchor micro-motif, 3-layer parallax stack (`mountain.webp` `z-0` / `DEPTH` `z-10` / `mountain-ridge.png` `z-20` with cursor depth drift), and seamless pure-white hand-off into Act 04.
- [x] **Phase 6 — Act 04 (The Pluckable Strings)**
  - Replaced Act 04 ("The Expanding Slit") with **"The Pluckable Strings"**: an interactive, monochrome, physics-driven `380vh` canvas sequence on stark `#FFFFFF` (zero UI, zero audio).
  - Removed the 4 unused gallery images (`canyon.webp`, `courtyard.webp`, `towers.webp`, `blur.webp`) from `public/images/` and deleted `src/data/gallery.ts` (preserving `mountain.webp` and `mountain-ridge.png`).
  - Rebuilt `src/components/acts/Act04Gallery.tsx` on a single DPR-scaled HTML5 `<canvas>` in one RAF loop (zero `useState` in scroll/pointer/RAF loops) with `25` damped-harmonic-oscillator quadratic Bézier strings, graduated top-to-bottom stiffness/damping, mouse & passive touch plucking, one-time center ripple affordance, restrained scroll-velocity response, collapse & vertical black bar exit into Act 05, and reduced-motion static lines + fade.
- [x] **Phase 7 — Act 05 (Outro) & Polish**
  - Built `src/components/acts/Act05Outro.tsx` (`100vh` · `#000000`) with a miniature eye that blinks once and flattens into a hairline, minimal `LINE` wordmark, subtle credit line, and `START AGAIN ↑` trigger calling Lenis `scrollTo(0, { duration: 1.8 })`.
  - Wired all 5 acts in `src/App.tsx` and connected zero-re-render active-act tracking (`01 / 05` → `05 / 05`) inside `src/components/chrome/CornerChrome.tsx`.
  - Audited GPU-only transforms, zero `useState` in scroll/mouse loops, `prefers-reduced-motion` fallbacks, and mobile responsive scaling.
  - Verified production build (`npm run build` / `tsc -b && vite build`).

## Notes & Deviations
- None.
