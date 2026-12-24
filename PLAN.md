# LINE — Master Execution Plan

## 1. Project Overview
**LINE** is a single-route, continuous scroll-driven interactive web experience styled as a monochrome, After Effects–grade short film. It is **not** a utility, portfolio, or developer tool.

* **Core Concept:** One unbroken thread (the line) guides the entire site—leading the camera through the intro, opening into an eye, morphing into a mountain horizon, splitting into tethered Bézier splines across a gallery, and returning to silence.
* **Core Visual Rule (Zero Chrome):** No navigation bar, no explanatory copy, no buttons/tooltips explaining interactions, and no settings panels. Interactivity must be discovered organically through motion.
* **Palette:** Strict monochrome—pitch black (`#000000`) and stark white (`#FFFFFF`). No accent colors.
* **Typography:** Tight-tracked grotesque sans-serif for oversized display type (e.g., *Inter*, *Syne*, or *Neue Haas*–style web font) paired with a crisp monospace strictly for the tiny scene counter (`01 / 05`).
* **Global Atmosphere:**
  * A fixed, ultra-subtle animated film grain overlay (`pointer-events-none`, low opacity) covering the entire viewport.
  * Fixed corner chrome using `mix-blend-difference` (automatically flips white/black against the canvas): tiny `LINE` wordmark in the top-left, and a hairline progress bar + `01 / 05` scene counter in the bottom-right.

---

## 2. Tech Stack, Repository Setup & Deployment
* **Starting State:** The user has already created an empty local folder named `Line` and an empty remote GitHub repository at `https://github.com/DevTamem/Line.git`.
* **Git Initialization (Phase 1):**
  * Initialize Git inside the local `Line` folder (`git init`, default branch `main`).
  * Link the remote: `git remote add origin https://github.com/DevTamem/Line.git`.
  * Scaffold Vite **directly inside the existing `Line` folder** (do not create a nested `Line/Line` subfolder).
  * Include a standard `.gitignore` (ignoring `node_modules`, `dist`, `.env*`, etc.).
* **Framework:** Vite + React + TypeScript
* **Styling:** Tailwind CSS (v4 via `@tailwindcss/vite` or standard v3 setup)
* **Animation:** `motion` (`motion/react` — `useScroll`, `useTransform`, `useSpring`, `useMotionValue`)
* **Smooth Scroll:** `lenis` (mandatory for silky wheel inertia, synced to a single `requestAnimationFrame` loop)
* **SVG Morphing:** `flubber` (for Act 03 line-to-ridge morph, or equal-point Bézier interpolation)
* **Deployment Target:** Vercel (static Vite build, single `/` route). Add a minimal `vercel.json` rewrite to `/index.html` as a safeguard.

---

## 3. Repository & Folder Structure
```text
Line/
├── public/
│   └── images/
│       ├── mountain.webp          # Base B&W mountain photo (Act 03)
│       ├── mountain-ridge.png     # 1:1 transparent PNG cutout of bottom-left black ridge (Act 03)
│       ├── canyon.webp            # Slot canyon (Act 04 - #1)
│       ├── courtyard.webp         # Circular courtyard (Act 04 - #2)
│       ├── towers.webp            # Twin glass towers (Act 04 - #3)
│       └── blur.webp              # Motion blur white-to-black (Act 04 - #4, MUST BE LAST)
├── src/
│   ├── components/
│   │   ├── acts/
│   │   │   ├── Act01Intro.tsx
│   │   │   ├── Act02Eye.tsx
│   │   │   ├── Act03Horizon.tsx
│   │   │   ├── Act04Gallery.tsx
│   │   │   └── Act05Outro.tsx
│   │   ├── chrome/
│   │   │   ├── CornerChrome.tsx
│   │   │   └── FilmGrain.tsx
│   │   └── SmoothScroll.tsx       # Lenis wrapper + RAF sync
│   ├── data/
│   │   └── gallery.ts             # Gallery photo metadata, crop ratios, stagger offsets, node configs
│   ├── utils/
│   │   └── math.ts                # lerp, clamp, mapRange, ellipticalClamp helpers
│   ├── App.tsx                    # Stacks all 5 acts + tracks active act index
│   ├── main.tsx
│   └── index.css                  # Tailwind directives, font imports, base resets
├── .gitignore
├── index.html                     # Title, meta tags, Google Fonts
├── PLAN.md
├── IMPLEMENTATION_STATUS.md       # Update after completing every phase
├── vercel.json
└── vite.config.ts
```

---

## 4. Asset Preparation & Mapping
Do **not** generate placeholder images or proceed past Phase 1 until the user drops their raw files into `public/images/` and explicitly tells you to resume.

Once resumed, run a script (e.g., Node `sharp` or Python `Pillow`) to:
1. Convert, resize (max width `~2000px` for hero, `~1400px` for gallery), and rename the 5 raw JPEGs into compressed `.webp` files while preserving deep crushed blacks and crisp contrast. Delete the original raw `.jpg` files after verifying the `.webp` outputs.
2. Inspect and clean `mountain-ridge.png` (note: if the user dropped it in as `stefano-zocca-UMLx_wMqnpg-unsplash.png`, rename it to `mountain-ridge.png` first): confirm the background is truly transparent (not solid white), fill any tiny transparent/white pinholes inside the black bottom-left ridge, and keep its exact 1:1 pixel aspect ratio aligned with `mountain.webp`.
3. Extract the normalized SVG path string for the bottom-left mountain ridge silhouette (for Act 03's line-to-ridge morph).

| Expected Raw File (User Drops In) | Target Path | Act | Crop / Role |
| :--- | :--- | :--- | :--- |
| `stefano-zocca-UMLx_wMqnpg-unsplash.jpg` | `public/images/mountain.webp` | Act 03 | Full-bleed viewport cover. Pure black bottom-left ridge, pure white top sky. |
| `mountain-ridge.png` *(or `stefano-zocca-UMLx_wMqnpg-unsplash.png`)* | `public/images/mountain-ridge.png` | Act 03 | Exact 1:1 pixel-aligned transparent PNG cutout of **only** the bottom-left black ridge and pine tree edge. |
| `roberto-shumski-_vhtgLkd_vg-unsplash.jpg` | `public/images/canyon.webp` | Act 04 (#1) | Wide horizontal landscape crop. |
| `joakim-nadell-K67sBVqLLuw-unsplash.jpg` | `public/images/courtyard.webp` | Act 04 (#2) | Tight square or `4:5` portrait crop. Let pure white top bleed into background. |
| `mike-hindle-2ggi8h4AnnI-unsplash.jpg` | `public/images/towers.webp` | Act 04 (#3) | Tall portrait crop. Pitch-black sky creates a heavy monolith anchor. |
| `martin-engel-Y0DzLop6IKk-unsplash.jpg` | `public/images/blur.webp` | Act 04 (#4) | Slim vertical strip or wide ribbon. **Must be last.** Pure white top bleeds into Act 04; pure black bottom sets up Act 05 wipe. |

---

## 5. Scene-by-Scene Engineering Specifications

**Global Scroll Pattern:** Every act uses a tall outer wrapper (e.g., `h-[450vh]`) wrapping a `sticky top-0 h-screen w-full overflow-hidden` stage. Normalized scroll progress (`0.00 → 1.00`) from `useScroll({ target, offset: ["start start", "end end"] })` drives the act.

### Act 01 — The Intro (`450vh` · `#000000`)
* **Copy:** `EVERYTHING` → `STARTS` → `WITH` → `A` → **`LINE`**
* **2D Camera-Rig Architecture:**
  1. Do **not** animate each word's `x/y` independently. Build one oversized world container (e.g., `3000px × 3000px`) inside the sticky viewport.
  2. Place all 5 words and **one single continuous SVG `<path>`** inside the world container.
  3. On scroll (`0 → 1`), draw the path using `strokeDashoffset` and query `path.getPointAtLength(progress * totalLength)` to get the exact live tip `(x, y)`.
  4. Apply an inverse camera transform to the world container: `translate3d(centerX - x, centerY - y, 0)`.
  5. **Camera Lag:** Pass the camera target through a slight spring/lerp lag so the line *leads* and pulls the camera around corners.
* **Path Choreography:**
  * `EVERYTHING` starts centered; line draws underneath.
  * Turns 90° (using subtle `Q` quadratic curves for smooth bends—never razor-sharp snaps that jolt the camera) to reveal `STARTS`, `WITH`, `A`, and finally lands on oversized, bold/italic **`LINE`**.
  * **Micro-Motif:** Briefly flash a tiny crisp square vector anchor node (white outline or filled square with black dot) at each 90° corner as the tip passes.
  * **Micro-Zoom:** Dip camera `scale` subtly (e.g., `1.0 → 1.06 → 0.96`) during fast travel segments for After Effects weight. Pull back slightly when landing on `LINE`.
* **Mobile:** Apply a single responsive scale factor to the world container so the exact same path fits narrow screens without clipping words.
* **Hand-Off to Act 02:** At the end of Act 01, the vertical stroke of the **`I`** in **`LINE`** elongates straight downward off the bottom edge, leaving the word behind and feeding directly into Act 02's vertical drop.

### Act 02 — The Eye (`500vh` · `#000000`)
| Progress | Phase | Behavior |
| :--- | :--- | :--- |
| `0.00 – 0.25` | **The Drop** | Razor-thin vertical SVG line draws straight down from top edge (`0%`) past midpoint (`~65%–70%`) using `pathLength`. |
| `0.25 – 0.45` | **Zoom & Pivot** | Stage wrapper rotates `-90deg` and scales up (`1 → 2.0`), anchored at `transform-origin: 50% 58%` so the vertical line locks cleanly into a centered horizontal line. |
| `0.45 – 0.65` | **Line → Eye** | **Zero-seam morph:** Stack two identical quadratic Bézier paths (`M 0,100 Q 200,100 400,100`). Pull control points apart—top lid to `Q 200,10`, bottom lid to `Q 200,190`. Mirror both curves inside an SVG `<clipPath>` wrapping the iris/pupil group so the eye opens out of the line. |
| `0.65 – 0.85` | **The Glance** | Iris translates **right → left → dead center**. Include brief plateaus in the keyframe stops so it pauses to *look* rather than sliding continuously. |
| `0.85 – 1.00` | **Cursor Tracking & Exit** | Smoothly hand off iris control from scroll to cursor. |

* **Cursor Tracking Details:**
  * **Smooth Blend:** Ramp `trackingWeight` from `0 → 1` over `0.85 → 0.90` (no boolean snap). Feed the blended target through a sluggish spring/lerp so the eye drifts smoothly to find the cursor, and seamlessly returns to the scripted timeline if scrolling back up.
  * **Elliptical Clamping:** Constrain iris offset inside an oval (wider on X than Y) matching the almond cutout.
  * **Micro-Life:** Give the pupil a slightly larger travel multiplier than the iris for subtle 3D eyeball parallax. Add an occasional fast autonomous blink while idle, and optional subtle pupil dilation when the cursor is dead-center.
  * **Mobile/Touch:** Hold center with slow autonomous idle blinks.
* **Hand-Off to Act 03:** As the user scrolls out of Act 02, the eye smoothly closes/flattens back into a flat horizontal hairline.

### Act 03 — The Horizon (`400vh` · `#000000` → `#FFFFFF`)
* **Reveal (Line-to-Ridge Morph):**
  * The flat horizontal hairline from Act 02 bends/morphs on scroll (using `flubber` or equal-point Bézier interpolation) to trace the exact silhouette of the bottom-left black mountain slope from `mountain.webp`.
  * Once locked in shape, use that same ridge path as the bottom edge of an SVG/CSS `<clipPath>` that peels upward to reveal the photo.
  * **Micro-Motif:** Briefly pin two tiny square anchor nodes to the bottom corners as the photo peels open.
* **3-Layer Parallax Stack:**
  * `z-0` **Base Photo (`mountain.webp`):** Scales subtly `1.12 → 1.0` and translates slightly downward on scroll.
  * `z-10` **Display Text (`DEPTH`):** Oversized, tight-tracked, bold stark white text positioned behind the bottom-left ridge. Translates **upward** faster than the background so it physically emerges from behind the trees.
  * `z-20` **Foreground Cutout (`mountain-ridge.png`):** Aligned 1:1 with `mountain.webp` (`object-cover`, identical positioning/scale base). Let it drift subtly with cursor position or scale slightly faster than `z-0` for tangible depth.
* **Hand-Off to Act 04:** The top of `mountain.webp` is blown-out pure white sky. Scrolling past it transitions seamlessly into Act 04's stark `#FFFFFF` canvas with zero hard border.

### Act 04 — The Pluckable Strings (`380vh` · `#FFFFFF` → `#000000`)
* **Concept & Zero UI / Zero Audio:** Stark `#FFFFFF` canvas with `25` razor-thin `#000000` horizontal strings (`1px–1.25px`) rendered on a single `devicePixelRatio`-scaled HTML5 `<canvas>` in one `requestAnimationFrame` loop. No text, no numbers, no labels, no sound toggle, no hover hints. (The 4 earlier gallery WebP photos and `src/data/gallery.ts` were removed.)
* **String Physics (Damped Harmonic Oscillator):**
  * Each string spans edge-to-edge (`0 → width`) as a quadratic Bézier curve (`quadraticCurveTo(cx, restY + dispY, width, restY)`).
  * Pointer/touch sweeps grab and pull strings up to `~64px` (or pluck immediately on fast sweeps), releasing with a velocity impulse into framerate-independent spring oscillation (`force = -stiffness * dispY - damping * velY`), with graduated stiffness/damping from top to bottom for organic wave motion.
  * Passive touch listeners preserve native vertical scrolling; a subtle one-time cascading center ripple at `~0.26` signals tactility without text.
* **Timeline:**
  * `0.00 – 0.08` **The Thread:** Hold stark `#FFFFFF` (seamless hand-off from Act 03's white sky) as a single center black hairline expands smoothly outward from center.
  * `0.08 – 0.26` **Unfold:** Fan the single center line out into `25` evenly spaced strings spanning `12% – 88%` of viewport height.
  * `0.26 – 0.78` **The Playable Hold:** Full interactive plucking + restrained scroll-velocity ripple.
  * `0.78 – 0.90` **Collapse:** Pull all `25` strings back to dead center (`50%`) while damping active vibrations to `0` and disabling plucking.
  * `0.90 – 1.00` **Exit to Act 05:** Expand that single center black line vertically (`1.5px → 100vh`) over `0.90 – 0.97` into solid `#000000`, holding pitch black through `1.00` into Act 05.

### Act 05 — The Outro (`100vh` · `#000000`)
* **Visual:** Complete stillness and silence. Centered minimal **`LINE`** wordmark, a tiny credit line, and an optional miniature version of the eye that blinks once and flattens into a hairline.
* **Action:** A minimal `START AGAIN ↑` trigger that invokes Lenis `scrollTo(0, { duration: 1.8 })` to smoothly glide back to `EVERYTHING` on black with zero color flash.

---

## 6. Performance & Agent Execution Rules
1. **Zero React State in Scroll Loops:** Never call `useState` on scroll or mousemove events. Use Motion's `MotionValue`, `useRef`, and direct DOM `transform` / SVG attribute updates inside `requestAnimationFrame`.
2. **GPU-Only Properties:** Animate strictly `transform`, `opacity`, `clip-path`, and `stroke-dashoffset`. Avoid animating `width`, `height`, `top`, `left`, or `filter: blur()` on large elements.
3. **Reduced Motion:** Respect `prefers-reduced-motion: reduce` by disabling aggressive camera panning/zooming and providing clean static/fade fallbacks.
4. **Update Tracking:** After completing each phase, check it off in `IMPLEMENTATION_STATUS.md` and note any deviations before moving to the next phase.
5. **Keep Phases Isolated & Respect the Gate:** Do not jump ahead and scaffold later acts while building the current phase. You **must** halt at the Stop & Wait Gate after Phase 1.

---

## 7. Phased Build Roadmap
* **Phase 1 — Foundation:** Inside the existing empty `Line` folder, initialize Git (`main` branch) and link `origin` to `https://github.com/DevTamem/Line.git`. Scaffold Vite + React + TypeScript directly in `.`, and install Tailwind CSS, `motion`, `lenis`, and `flubber`. Create the empty `public/images/` directory. Configure `.gitignore`, fonts, `SmoothScroll.tsx`, `FilmGrain.tsx`, `CornerChrome.tsx`, `vercel.json`, and `IMPLEMENTATION_STATUS.md`.
* **⛔ STOP & WAIT GATE:** Immediately after completing Phase 1, **stop execution** and notify the user that `public/images/` is ready. Wait for the user to drop in the 5 raw JPEGs and `mountain-ridge.png` and explicitly confirm before starting Phase 2.
* **Phase 2 — Assets:** Once the user confirms the images are added, automatically run the conversion/cleanup script described in Section 4 (convert & rename JPEGs to `.webp`, clean `mountain-ridge.png`, remove raw `.jpg` files, and extract the ridge SVG path).
* **Phase 3 — Act 01 (Intro):** Build `Act01Intro.tsx` with the 2D camera rig, continuous SVG path, corner anchor flashes, micro-zoom, responsive mobile scaling, and the stretching `I` hand-off.
* **Phase 4 — Act 02 (The Eye):** Build `Act02Eye.tsx` with the 5-stage scroll timeline, dual-Bézier zero-seam eye morph, elliptical cursor tracking blend, pupil parallax, and idle blinks.
* **Phase 5 — Act 03 (The Horizon):** Build `Act03Horizon.tsx` with the line-to-ridge morph, upward `<clipPath>` peel, and 3-layer parallax stack (`mountain.webp` / `DEPTH` / `mountain-ridge.png`).
* **Phase 6 — Act 04 (The Tethered Gallery):** Build `Act04Gallery.tsx` with the 4 staggered photos, fullscreen live-bound Bézier spline overlay, draggable spring-physics anchor nodes, and exit wipe into Act 05.
* **Phase 7 — Act 05 (Outro) & Polish:** Build `Act05Outro.tsx`, wire seamless Lenis restart, connect active act tracking to `CornerChrome.tsx`, audit 60fps performance and mobile viewports, and run `npm run build` to confirm a clean Vercel deployment.
````[cite: 1, 2, 3, 4, 5, 6, 7]