import { useEffect, useRef } from 'react';
import { useScroll } from 'motion/react';
import {
  FLAT_HORIZON_Y,
  RIDGE_POINTS,
  RIDGE_VIEWBOX_HEIGHT,
  RIDGE_VIEWBOX_WIDTH,
} from '../../data/ridge';
import { clamp, lerp, mapRange } from '../../utils/math';

export function Act03Horizon() {
  const sectionRef = useRef<HTMLElement>(null);
  const morphPathRef = useRef<SVGPathElement>(null);
  const morphSvgRef = useRef<SVGSVGElement>(null);
  const revealStageRef = useRef<HTMLDivElement>(null);
  const basePhotoRef = useRef<HTMLImageElement>(null);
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

    const pointer = { nx: 0, ny: 0 };
    let smoothPx = 0;
    let smoothPy = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      pointer.nx = clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1);
      pointer.ny = clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let rafId = 0;

    const tick = () => {
      const p = clamp(scrollYProgress.get(), 0, 1);
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      // 1. Line-to-Ridge Morph (0.00 -> 0.28)
      const morphRaw = clamp(mapRange(p, 0.0, 0.28, 0, 1), 0, 1);
      const morphT = morphRaw * morphRaw * (3 - 2 * morphRaw); // smoothstep

      // Build morphed SVG stroke path in viewBox (1000 x 667.2)
      let strokeD = '';
      for (let i = 0; i < RIDGE_POINTS.length; i++) {
        const [rx, ry] = RIDGE_POINTS[i];
        const y = lerp(FLAT_HORIZON_Y, ry, morphT);
        strokeD += `${i === 0 ? 'M' : 'L'} ${rx},${y.toFixed(1)} `;
      }

      if (morphPathRef.current) {
        morphPathRef.current.setAttribute('d', strokeD);
      }

      // Fade the white ridge hairline out gracefully once the photo peels open
      if (morphSvgRef.current) {
        const lineOpacity =
          p < 0.36 ? 1 : clamp(mapRange(p, 0.36, 0.56, 1, 0), 0, 1);
        morphSvgRef.current.style.opacity = lineOpacity.toFixed(3);
      }

      // 2. Upward Peel Clip-Path (0.26 -> 0.56) aligned 1:1 with object-cover
      const peelRaw = clamp(mapRange(p, 0.26, 0.56, 0, 1), 0, 1);
      const peelT = 1 - Math.pow(1 - peelRaw, 3); // easeOutCubic

      if (revealStageRef.current) {
        if (peelT <= 0.001) {
          revealStageRef.current.style.opacity = '0';
        } else {
          revealStageRef.current.style.opacity = '1';
          if (peelT >= 0.999) {
            revealStageRef.current.style.clipPath = 'none';
          } else {
            // Exact object-cover mapping from viewBox (1000 x 667.2) -> viewport px
            const coverScale = Math.max(
              vw / RIDGE_VIEWBOX_WIDTH,
              vh / RIDGE_VIEWBOX_HEIGHT
            );
            const ox = (vw - RIDGE_VIEWBOX_WIDTH * coverScale) * 0.5;
            const oy = (vh - RIDGE_VIEWBOX_HEIGHT * coverScale) * 0.5;

            // Polygon: top edge peels upward from the ridge to y = 0; bottom edge stays at bottom of screen
            // so the revealed photo rises organically out of the ridge silhouette
            const polyPts: string[] = [];
            // Top peeling edge (left -> right)
            for (let i = 0; i < RIDGE_POINTS.length; i += 2) {
              const [rx, ry] = RIDGE_POINTS[i];
              const px = ox + rx * coverScale;
              const ridgeScreenY = oy + ry * coverScale;
              const topY = lerp(ridgeScreenY, -2, peelT);
              polyPts.push(`${px.toFixed(1)}px ${topY.toFixed(1)}px`);
            }
            // Right-most point
            const lastPt = RIDGE_POINTS[RIDGE_POINTS.length - 1];
            const lastX = ox + lastPt[0] * coverScale;
            const lastRidgeY = oy + lastPt[1] * coverScale;
            polyPts.push(
              `${lastX.toFixed(1)}px ${lerp(lastRidgeY, -2, peelT).toFixed(1)}px`
            );
            // Bottom edge right -> left along viewport bottom
            polyPts.push(`${(vw + 2).toFixed(1)}px ${(vh + 2).toFixed(1)}px`);
            polyPts.push(`-2px ${(vh + 2).toFixed(1)}px`);

            revealStageRef.current.style.clipPath = `polygon(${polyPts.join(', ')})`;
          }
        }
      }

      // Micro-Motif: Briefly pin two crisp square anchor nodes to bottom corners during peel
      const anchorOpacity =
        p < 0.24
          ? 0
          : p < 0.34
            ? mapRange(p, 0.24, 0.34, 0, 1)
            : p < 0.52
              ? 1
              : clamp(mapRange(p, 0.52, 0.62, 1, 0), 0, 1);

      if (leftAnchorRef.current) {
        leftAnchorRef.current.style.opacity = anchorOpacity.toFixed(3);
      }
      if (rightAnchorRef.current) {
        rightAnchorRef.current.style.opacity = anchorOpacity.toFixed(3);
      }

      // 3. 3-Layer Parallax Stack (0.28 -> 0.92)
      const parallaxT = clamp(mapRange(p, 0.28, 0.92, 0, 1), 0, 1);

      // Smooth cursor drift for foreground ridge
      smoothPx = lerp(smoothPx, pointer.nx, 0.06);
      smoothPy = lerp(smoothPy, pointer.ny, 0.06);

      // z-0 Base Photo: scales 1.12 -> 1.0 and translates slightly downward
      const baseScale = lerp(1.12, 1.0, parallaxT);
      const baseTranslateY = lerp(-2.5, 4.5, parallaxT);
      if (basePhotoRef.current) {
        basePhotoRef.current.style.transform = `translate3d(0, ${baseTranslateY.toFixed(3)}%, 0) scale(${baseScale.toFixed(4)})`;
      }

      // z-10 Display Text (`DEPTH`): emerges upward from behind the bottom-left ridge
      const textY = lerp(34, -18, parallaxT);
      const textOpacity =
        p < 0.34
          ? 0
          : p < 0.46
            ? mapRange(p, 0.34, 0.46, 0, 1)
            : p < 0.84
              ? 1
              : clamp(mapRange(p, 0.84, 0.95, 1, 0), 0, 1);

      if (depthTextRef.current) {
        depthTextRef.current.style.opacity = textOpacity.toFixed(3);
        depthTextRef.current.style.transform = `translate3d(0, ${textY.toFixed(2)}vh, 0)`;
      }

      // z-20 Foreground Cutout (`mountain-ridge.png`): aligned 1:1 with base photo + subtle depth boost & cursor drift
      const ridgeScale = lerp(1.12, 1.015, parallaxT);
      const ridgeTranslateY = lerp(-2.5, 5.2, parallaxT);
      const driftX = smoothPx * 8;
      const driftY = smoothPy * 4;
      if (ridgeCutoutRef.current) {
        ridgeCutoutRef.current.style.transform = `translate3d(${driftX.toFixed(2)}px, calc(${ridgeTranslateY.toFixed(3)}% + ${driftY.toFixed(2)}px), 0) scale(${ridgeScale.toFixed(4)})`;
      }

      // 4. Seamless pure-white sky hand-off into Act 04 (0.86 -> 1.00)
      if (whiteOutRef.current) {
        const whiteT = clamp(mapRange(p, 0.86, 1.0, 0, 1), 0, 1);
        whiteOutRef.current.style.opacity = whiteT.toFixed(3);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [scrollYProgress]);

  return (
    <section
      ref={sectionRef}
      data-act="3"
      className="relative h-[400vh] w-full bg-black text-white"
    >
      {/* Reduced-motion fallback */}
      <div className="relative hidden h-screen w-full overflow-hidden bg-white motion-reduce:block">
        <img
          src="/images/mountain.webp"
          alt="Monochrome mountain horizon"
          className="absolute inset-0 z-0 h-full w-full object-cover"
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
          className="pointer-events-none absolute inset-0 z-20 h-full w-full object-cover"
        />
      </div>

      {/* Sticky Interactive Stage */}
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-black motion-reduce:hidden">
        {/* 3-Layer Parallax Stack (revealed via upward ridge clip-path) */}
        <div
          ref={revealStageRef}
          className="absolute inset-0 h-full w-full overflow-hidden bg-white will-change-[clip-path,opacity]"
          style={{ opacity: 0 }}
        >
          {/* z-0: Base Mountain Photo */}
          <img
            ref={basePhotoRef}
            src="/images/mountain.webp"
            alt="Monochrome mountain horizon"
            className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover will-change-transform select-none"
            decoding="async"
          />

          {/* z-10: Oversized Display Text emerging from behind the ridge */}
          <div
            ref={depthTextRef}
            className="pointer-events-none absolute inset-x-0 bottom-[14vh] z-10 flex items-end justify-start px-6 will-change-transform select-none sm:px-14"
            style={{ opacity: 0 }}
          >
            <h2 className="font-display text-[21vw] leading-[0.82] font-black tracking-[-0.06em] text-white uppercase sm:text-[17vw]">
              DEPTH
            </h2>
          </div>

          {/* z-20: Foreground Cutout (1:1 pixel aligned with mountain.webp) */}
          <img
            ref={ridgeCutoutRef}
            src="/images/mountain-ridge.png"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 h-full w-full object-cover will-change-transform select-none"
            decoding="async"
          />

          {/* Seamless white sky transition overlay into Act 04 */}
          <div
            ref={whiteOutRef}
            className="pointer-events-none absolute inset-0 z-30 bg-white will-change-[opacity]"
            style={{ opacity: 0 }}
          />
        </div>

        {/* Line-to-Ridge Morphing SVG Overlay (exact 1:1 preserveAspectRatio="xMidYMid slice") */}
        <svg
          ref={morphSvgRef}
          viewBox={`0 0 ${RIDGE_VIEWBOX_WIDTH} ${RIDGE_VIEWBOX_HEIGHT}`}
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none absolute inset-0 z-30 h-full w-full overflow-visible"
          fill="none"
        >
          <path
            ref={morphPathRef}
            d={`M 0,${FLAT_HORIZON_Y} L ${RIDGE_VIEWBOX_WIDTH},${FLAT_HORIZON_Y}`}
            stroke="#FFFFFF"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* Micro-Motif: Bottom corner vector anchor squares during photo peel */}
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
      </div>
    </section>
  );
}
