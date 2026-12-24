import { useEffect, useRef } from 'react';
import { useScroll } from 'motion/react';
import { RIDGE_PROFILE } from '../../data/ridge';
import { clamp, lerp, mapRange } from '../../utils/math';

const { width: RIDGE_W, height: RIDGE_H, ys: RIDGE_YS } = RIDGE_PROFILE;
const FLAT_Y = RIDGE_H / 2;
const POINT_COUNT = RIDGE_YS.length;

// Precomputed x coordinates evenly spaced from 0 to RIDGE_W
const RIDGE_XS: ReadonlyArray<number> = Array.from(
  { length: POINT_COUNT },
  (_, i) => (i / (POINT_COUNT - 1)) * RIDGE_W
);

const INITIAL_FLAT_D = `M 0 ${FLAT_Y.toFixed(1)} L ${RIDGE_W} ${FLAT_Y.toFixed(1)}`;

const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/** Evaluate cubic-bezier(0.22, 1, 0.36, 1) for a heavy, smooth glide */
function easeOutExpoish(x: number): number {
  const t = clamp(x, 0, 1);
  if (t === 0 || t === 1) return t;
  const x1 = 0.22;
  const y1 = 1.0;
  const x2 = 0.36;
  const y2 = 1.0;
  // Solve B_x(u) = t via binary search (10 iterations -> < 0.001 precision)
  let lo = 0;
  let hi = 1;
  let u = t;
  for (let i = 0; i < 10; i++) {
    u = (lo + hi) * 0.5;
    const inv = 1 - u;
    const bx = 3 * inv * inv * u * x1 + 3 * inv * u * u * x2 + u * u * u;
    if (bx < t) lo = u;
    else hi = u;
  }
  const inv = 1 - u;
  return 3 * inv * inv * u * y1 + 3 * inv * u * u * y2 + u * u * u;
}

const DEPTH_SCRIM_GRADIENT =
  'radial-gradient(ellipse 55% 32% at 40% 64%, rgba(0, 0, 0, 0.22) 0%, rgba(0, 0, 0, 0.10) 40%, rgba(0, 0, 0, 0) 75%)';

export function Act03Horizon() {
  const sectionRef = useRef<HTMLElement>(null);
  const morphSvgRef = useRef<SVGSVGElement>(null);
  const morphPathRef = useRef<SVGPathElement>(null);
  const wipeContainerRef = useRef<HTMLDivElement>(null);
  const basePhotoRef = useRef<HTMLImageElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const depthTextRef = useRef<HTMLDivElement>(null);
  const ridgeCutoutRef = useRef<HTMLImageElement>(null);
  const leftAnchorRef = useRef<HTMLDivElement>(null);
  const rightAnchorRef = useRef<HTMLDivElement>(null);
  const whiteOutRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end end'],
  });

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    if (prefersReducedMotion) return;

    let rafId = 0;

    const tick = () => {
      const p = clamp(scrollYProgress.get(), 0, 1);

      // 1. The Morph (0.00 - 0.32): flat horizontal line (height/2) -> exact 120-point mountain ridge
      const morphRaw = clamp(mapRange(p, 0.0, 0.32, 0, 1), 0, 1);
      const morphT = easeInOutCubic(morphRaw);

      if (morphPathRef.current) {
        let d = '';
        for (let i = 0; i < POINT_COUNT; i++) {
          const x = RIDGE_XS[i];
          const y = lerp(FLAT_Y, RIDGE_YS[i], morphT);
          d += `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)} `;
        }
        morphPathRef.current.setAttribute('d', d);
      }

      // 2. Line Fade (0.32 - 0.40): fade white hairline smoothly right as the wipe rises past it
      if (morphSvgRef.current) {
        const lineOpacity =
          p < 0.32 ? 1 : clamp(mapRange(p, 0.32, 0.40, 1, 0), 0, 1);
        morphSvgRef.current.style.opacity = lineOpacity.toFixed(3);
      }

      // 3. The Reveal (0.32 - 0.68): smooth upward clip-path: inset(...) wipe behind mountain-ridge.png
      const wipeRaw = clamp(mapRange(p, 0.32, 0.68, 0, 1), 0, 1);
      const wipeT = 1 - Math.pow(1 - wipeRaw, 3); // easeOutCubic
      const topInsetPct = lerp(100, 0, wipeT);

      if (wipeContainerRef.current) {
        wipeContainerRef.current.style.clipPath =
          topInsetPct <= 0.05
            ? 'none'
            : `inset(${topInsetPct.toFixed(3)}% 0% 0% 0%)`;
      }

      // Micro-Motif: Briefly pin two crisp square anchor nodes to bottom corners as the wipe opens
      const anchorOpacity =
        p < 0.31
          ? 0
          : p < 0.38
            ? mapRange(p, 0.31, 0.38, 0, 1)
            : p < 0.62
              ? 1
              : clamp(mapRange(p, 0.62, 0.70, 1, 0), 0, 1);

      if (leftAnchorRef.current) {
        leftAnchorRef.current.style.opacity = anchorOpacity.toFixed(3);
      }
      if (rightAnchorRef.current) {
        rightAnchorRef.current.style.opacity = anchorOpacity.toFixed(3);
      }

      // 4. 3-Layer Parallax (starts strictly after morph locks in at 0.32)
      // During 0.00 - 0.32, both mountain.webp and mountain-ridge.png stay locked at scale(1), translate(0)
      // so the morphed SVG hairline lands dead-on the real pine trees.
      const parallaxT = clamp(mapRange(p, 0.32, 0.92, 0, 1), 0, 1);
      const photoScale = lerp(1.0, 1.07, parallaxT);
      const photoTranslateY = lerp(0, 3.5, parallaxT);
      const syncedTransform = `translate3d(0, ${photoTranslateY.toFixed(3)}%, 0) scale(${photoScale.toFixed(4)})`;

      if (basePhotoRef.current) {
        basePhotoRef.current.style.transform = syncedTransform;
      }
      if (ridgeCutoutRef.current) {
        ridgeCutoutRef.current.style.transform = syncedTransform;
      }

      // z-10 Display Text (`DEPTH`): slow, heavy horizontal glide (x only, zero y) over 0.32 -> 0.72,
      // then locked 100% stationary at x: 0% through the hold (0.72 -> 0.86) and exit fade (0.86 -> 1.00).
      const slideRaw = clamp(mapRange(p, 0.32, 0.72, 0, 1), 0, 1);
      const slideT = easeOutExpoish(slideRaw);
      const textX = p >= 0.72 ? 0 : lerp(-35, 0, slideT);
      const textOpacity =
        p < 0.32
          ? 0
          : p < 0.42
            ? mapRange(p, 0.32, 0.42, 0, 1)
            : p < 0.86
              ? 1
              : clamp(mapRange(p, 0.86, 0.96, 1, 0), 0, 1);

      if (depthTextRef.current) {
        depthTextRef.current.style.opacity = textOpacity.toFixed(3);
        depthTextRef.current.style.transform = `translate3d(${textX.toFixed(3)}%, 0, 0)`;
      }
      if (scrimRef.current) {
        scrimRef.current.style.opacity = textOpacity.toFixed(3);
      }

      // 5. Seamless pure-white sky hand-off into Act 04 (0.86 - 1.00)
      if (whiteOutRef.current) {
        const whiteT = clamp(mapRange(p, 0.86, 1.0, 0, 1), 0, 1);
        whiteOutRef.current.style.opacity = whiteT.toFixed(3);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [scrollYProgress]);

  return (
    <section
      ref={sectionRef}
      data-act="3"
      className="relative h-[480vh] w-full bg-black text-white"
    >
      {/* Reduced-motion fallback */}
      <div className="relative hidden h-screen w-full overflow-hidden bg-white motion-reduce:block">
        <img
          src="/images/mountain.webp"
          alt="Monochrome mountain horizon"
          className="absolute inset-0 z-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[5]"
          style={{ background: DEPTH_SCRIM_GRADIENT }}
        />
        <div className="absolute inset-0 z-10 flex items-center justify-start px-8 sm:px-16">
          <h2 className="font-display text-[18vw] leading-none font-black tracking-[-0.06em] text-white uppercase select-none">
            DEPTH
          </h2>
        </div>
        <img
          src="/images/mountain-ridge.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full object-cover object-center brightness-0"
        />
      </div>

      {/* Sticky Interactive Stage */}
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-black motion-reduce:hidden">
        {/* Upward inset wipe revealing mountain.webp (z-0) + DEPTH (z-10) behind mountain-ridge.png (z-20) */}
        <div
          ref={wipeContainerRef}
          className="absolute inset-0 z-10 h-full w-full overflow-hidden bg-white will-change-[clip-path]"
          style={{ clipPath: 'inset(100% 0% 0% 0%)' }}
        >
          {/* z-0: Base Mountain Photo */}
          <img
            ref={basePhotoRef}
            src="/images/mountain.webp"
            alt="Monochrome mountain horizon"
            className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover object-center will-change-transform select-none"
            decoding="async"
          />

          {/* z-[5]: Soft radial dark scrim strictly between mountain.webp and DEPTH */}
          <div
            ref={scrimRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[5] will-change-[opacity]"
            style={{ background: DEPTH_SCRIM_GRADIENT, opacity: 0 }}
          />

          {/* z-10: Oversized Display Text framed in misty center-left valley (bottom-left quarter/third of D anchored behind ridge) */}
          <div
            ref={depthTextRef}
            className="pointer-events-none absolute bottom-[20%] left-[8%] z-10 will-change-transform select-none"
            style={{ opacity: 0, transform: 'translate3d(-35%, 0, 0)' }}
          >
            <h2 className="font-display text-[clamp(7.5rem,21vw,24rem)] leading-none font-black tracking-[-0.04em] text-white uppercase">
              DEPTH
            </h2>
          </div>
        </div>

        {/* z-20: Foreground Pine-Tree Cutout — pure #000000 (brightness-0) & strictly synced with mountain.webp */}
        <img
          ref={ridgeCutoutRef}
          src="/images/mountain-ridge.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full object-cover object-center brightness-0 will-change-transform select-none"
          decoding="async"
        />

        {/* z-30: Morphing White Hairline locked 1:1 to object-cover object-center via preserveAspectRatio="xMidYMid slice" */}
        <svg
          ref={morphSvgRef}
          viewBox={`0 0 ${RIDGE_W} ${RIDGE_H}`}
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none absolute inset-0 z-30 h-full w-full"
        >
          <path
            ref={morphPathRef}
            d={INITIAL_FLAT_D}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* Micro-Motif: Bottom corner vector anchor squares during photo reveal */}
        <div
          ref={leftAnchorRef}
          className="pointer-events-none absolute bottom-6 left-6 z-40 flex h-3 w-3 items-center justify-center border border-black bg-white will-change-[opacity] sm:bottom-8 sm:left-8"
          style={{ opacity: 0 }}
        >
          <span className="h-1 w-1 bg-black" />
        </div>
        <div
          ref={rightAnchorRef}
          className="pointer-events-none absolute right-6 bottom-6 z-40 flex h-3 w-3 items-center justify-center border border-black bg-white will-change-[opacity] sm:right-8 sm:bottom-8"
          style={{ opacity: 0 }}
        >
          <span className="h-1 w-1 bg-black" />
        </div>

        {/* Seamless pure-white sky transition overlay into Act 04 */}
        <div
          ref={whiteOutRef}
          className="pointer-events-none absolute inset-0 z-50 bg-white will-change-[opacity]"
          style={{ opacity: 0 }}
        />
      </div>
    </section>
  );
}
