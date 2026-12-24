import { useEffect, useRef } from 'react';
import { useScroll } from 'motion/react';
import { clamp, ellipticalClamp, lerp, mapRange } from '../../utils/math';

const WING_LEFT = -1200;
const WING_RIGHT = 1600;
const FLAT_TOTAL_LENGTH = WING_RIGHT - WING_LEFT; // 2800 SVG units

/**
 * Scripted glance timeline for progress in [0.65, 0.85]:
 * right -> hold -> left -> hold -> dead center
 */
function getScriptedGlanceX(p: number): number {
  if (p <= 0.65) return 0;
  if (p < 0.69) return mapRange(p, 0.65, 0.69, 0, 52); // look right
  if (p < 0.725) return 52; // pause right
  if (p < 0.775) return mapRange(p, 0.725, 0.775, 52, -52); // sweep left
  if (p < 0.81) return -52; // pause left
  if (p < 0.85) return mapRange(p, 0.81, 0.85, -52, 0); // return center
  return 0;
}

export function Act02Eye() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const topLidRef = useRef<SVGPathElement>(null);
  const bottomLidRef = useRef<SVGPathElement>(null);
  const clipPathRef = useRef<SVGPathElement>(null);
  const irisGroupRef = useRef<SVGGElement>(null);
  const pupilGroupRef = useRef<SVGGElement>(null);
  const pupilCoreRef = useRef<SVGCircleElement>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end end'],
  });

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    if (prefersReducedMotion) return;

    const stageContainer = stageContainerRef.current;
    if (!stageContainer) return;

    const isTouchDevice =
      window.matchMedia('(hover: none) and (pointer: coarse)').matches;

    // Normalized pointer position in [-1, 1] relative to stage container (excludes scrollbar)
    const pointer = { nx: 0, ny: 0, active: false };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const w = stageContainer.clientWidth || 1;
      const h = stageContainer.clientHeight || 1;
      pointer.nx = clamp((e.clientX / w) * 2 - 1, -1, 1);
      pointer.ny = clamp((e.clientY / h) * 2 - 1, -1, 1);
      pointer.active = true;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    // Smoothed iris/pupil state (no React state in RAF)
    let smoothIrisX = 0;
    let smoothIrisY = 0;
    let smoothDilation = 1;

    // Autonomous blink scheduler
    let nextBlinkTime = performance.now() + 2600 + Math.random() * 2400;
    let blinkStartTime = -1;
    const BLINK_DURATION = 175;

    let rafId = 0;

    const tick = (now: number) => {
      const p = clamp(scrollYProgress.get(), 0, 1);

      // Use stageContainer.clientWidth / clientHeight (excludes OS scrollbar width)
      const stageW = stageContainer.clientWidth;
      const stageH = stageContainer.clientHeight;
      const baseSvgWidthPx = svgRef.current?.clientWidth || Math.min(stageW * 0.45, 340);
      const pxPerSvgUnit = baseSvgWidthPx / 400;
      const halfVhSvg = (stageH * 0.5) / Math.max(pxPerSvgUnit, 0.1);

      // Arc length at exact top edge (0%) and past midpoint (~68%) along the vertical drop
      const topEdgeLen = clamp(1400 - halfVhSvg, 0, 1400);
      const dropTargetLen = clamp(1400 + halfVhSvg * 0.36, 1400, FLAT_TOTAL_LENGTH);

      // Phase 1 (0.00 - 0.25): Vertical drop from top edge (0%) past midpoint (~68%)
      // Phase 2 (0.25 - 0.45): Rotate 90deg -> 0deg, scale 1.0 -> 2.0 around eye center (200,100),
      //                        and smoothly finish drawing the full horizontal hairline to 100%
      const pivotT = clamp(mapRange(p, 0.25, 0.45, 0, 1), 0, 1);
      const easedPivot =
        pivotT < 0.5
          ? 4 * pivotT * pivotT * pivotT
          : 1 - Math.pow(-2 * pivotT + 2, 3) / 2;

      const rotateDeg = lerp(90, 0, easedPivot);
      const scaleVal = lerp(1, 2.0, easedPivot);

      if (stageRef.current) {
        stageRef.current.style.transform = `rotate(${rotateDeg.toFixed(3)}deg) scale(${scaleVal.toFixed(4)})`;
      }

      if (topLidRef.current) {
        if (p <= 0.0005) {
          // Keep completely hidden at 0.00 so it never pokes upward/overlaps Act01Intro
          topLidRef.current.style.opacity = '0';
          topLidRef.current.style.strokeDasharray = `${FLAT_TOTAL_LENGTH}`;
          topLidRef.current.style.strokeDashoffset = `${FLAT_TOTAL_LENGTH}`;
        } else if (p < 0.45) {
          topLidRef.current.style.opacity = '1';
          let drawnLen: number;
          if (p <= 0.25) {
            const dropT = clamp(mapRange(p, 0.0, 0.25, 0, 1), 0, 1);
            drawnLen = lerp(topEdgeLen, dropTargetLen, dropT);
          } else {
            drawnLen = lerp(dropTargetLen, FLAT_TOTAL_LENGTH, easedPivot);
          }
          topLidRef.current.style.strokeDasharray = `${FLAT_TOTAL_LENGTH}`;
          topLidRef.current.style.strokeDashoffset = `${(FLAT_TOTAL_LENGTH - drawnLen).toFixed(2)}`;
        } else {
          topLidRef.current.style.opacity = '1';
          topLidRef.current.style.strokeDasharray = 'none';
          topLidRef.current.style.strokeDashoffset = '0';
        }
      }

      // Phase 3 (0.45 - 0.65): Line -> Eye morph, hold (0.65 - 0.90), exit close (0.90 - 1.00)
      let openAmount = 0;
      if (p >= 0.45 && p < 0.65) {
        const t = mapRange(p, 0.45, 0.65, 0, 1);
        openAmount = 1 - Math.pow(1 - t, 3); // easeOutCubic
      } else if (p >= 0.65 && p < 0.90) {
        openAmount = 1;
      } else if (p >= 0.90) {
        const t = clamp(mapRange(p, 0.90, 0.99, 0, 1), 0, 1);
        openAmount = 1 - t * t * (3 - 2 * t); // smoothstep close back to flat hairline
      }

      // Autonomous fast idle blink while eye is fully open in tracking/idle zone
      let blinkMultiplier = 1;
      const canBlink = p >= 0.85 && p < 0.895 && openAmount > 0.95;
      if (canBlink) {
        if (blinkStartTime < 0 && now >= nextBlinkTime) {
          blinkStartTime = now;
        }
        if (blinkStartTime >= 0) {
          const elapsed = now - blinkStartTime;
          if (elapsed < BLINK_DURATION) {
            const half = BLINK_DURATION * 0.45;
            if (elapsed < half) {
              blinkMultiplier = 1 - elapsed / half;
            } else {
              blinkMultiplier = (elapsed - half) / (BLINK_DURATION - half);
            }
          } else {
            blinkStartTime = -1;
            nextBlinkTime = now + 2800 + Math.random() * 3200;
          }
        }
      } else {
        blinkStartTime = -1;
      }

      const effectiveOpen = clamp(openAmount * blinkMultiplier, 0, 1);

      const topCtrlY = lerp(100, 10, effectiveOpen);
      const botCtrlY = lerp(100, 190, effectiveOpen);
      const isEyeOpen = Math.abs(topCtrlY - 100) > 0.5;

      // Single continuous line with symmetric wings (-1200..1600) + top lid
      const topD = `M ${WING_LEFT},100 L 0,100 Q 200,${topCtrlY.toFixed(2)} 400,100 L ${WING_RIGHT},100`;
      // Bottom lid arc only (no duplicate wing stroke, hidden when closed to avoid double-thickness pop)
      const botD = `M 0,100 Q 200,${botCtrlY.toFixed(2)} 400,100`;
      const clipD = `M 0,100 Q 200,${topCtrlY.toFixed(2)} 400,100 Q 200,${botCtrlY.toFixed(2)} 0,100 Z`;

      if (topLidRef.current) topLidRef.current.setAttribute('d', topD);
      if (bottomLidRef.current) {
        bottomLidRef.current.setAttribute('d', botD);
        bottomLidRef.current.style.opacity = isEyeOpen ? '1' : '0';
      }
      if (clipPathRef.current) clipPathRef.current.setAttribute('d', clipD);

      // Phase 4 (0.65 - 0.85): Scripted Glance; Phase 5 (0.85 - 0.90): Smooth blend to Cursor Tracking
      const scriptedX = getScriptedGlanceX(p);
      const scriptedY = 0;

      let trackingWeight = 0;
      if (!isTouchDevice && pointer.active) {
        if (p >= 0.85 && p < 0.90) {
          trackingWeight = clamp(mapRange(p, 0.85, 0.89, 0, 1), 0, 1);
        } else if (p >= 0.90) {
          trackingWeight = clamp(mapRange(p, 0.90, 0.95, 1, 0), 0, 1);
        }
      }

      const cursorClamped = ellipticalClamp(
        pointer.nx * 58,
        pointer.ny * 26,
        58,
        24
      );

      const targetX = lerp(scriptedX, cursorClamped.x, trackingWeight);
      const targetY = lerp(scriptedY, cursorClamped.y, trackingWeight);

      const followRate = trackingWeight > 0.05 ? 0.08 : 0.16;
      smoothIrisX = lerp(smoothIrisX, targetX, followRate);
      smoothIrisY = lerp(smoothIrisY, targetY, followRate);

      const centerDist = Math.hypot(pointer.nx, pointer.ny);
      const desiredDilation =
        trackingWeight > 0.3 && centerDist < 0.25
          ? lerp(1.18, 1.0, centerDist / 0.25)
          : 1.0;
      smoothDilation = lerp(smoothDilation, desiredDilation, 0.08);

      if (irisGroupRef.current) {
        irisGroupRef.current.setAttribute(
          'transform',
          `translate(${smoothIrisX.toFixed(2)}, ${smoothIrisY.toFixed(2)})`
        );
      }

      if (pupilGroupRef.current) {
        const px = smoothIrisX * 0.24;
        const py = smoothIrisY * 0.24;
        pupilGroupRef.current.setAttribute(
          'transform',
          `translate(${px.toFixed(2)}, ${py.toFixed(2)})`
        );
      }
      if (pupilCoreRef.current) {
        pupilCoreRef.current.setAttribute('r', (19 * smoothDilation).toFixed(2));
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
      data-act="2"
      className="relative h-[500vh] w-full bg-black text-white"
    >
      {/* Reduced-motion fallback */}
      <div className="hidden h-screen w-full items-center justify-center bg-black px-8 motion-reduce:flex">
        <svg viewBox="0 0 400 200" className="w-full max-w-xl overflow-visible" fill="none">
          <path
            d={`M ${WING_LEFT},100 L 0,100 Q 200,10 400,100 L ${WING_RIGHT},100`}
            stroke="#FFFFFF"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d="M 0,100 Q 200,190 400,100"
            stroke="#FFFFFF"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
          <circle
            cx="200"
            cy="100"
            r="44"
            stroke="#FFFFFF"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
          <circle cx="200" cy="100" r="18" fill="#FFFFFF" />
        </svg>
      </div>

      {/* Sticky Interactive Stage: ONE unified centered SVG inside the rotating/scaling wrapper */}
      <div
        ref={stageContainerRef}
        className="sticky top-0 flex h-screen w-full items-center justify-center overflow-hidden bg-black motion-reduce:hidden"
      >
        <div
          ref={stageRef}
          className="pointer-events-none flex items-center justify-center will-change-transform"
          style={{ transformOrigin: '50% 50%', transform: 'rotate(90deg) scale(1)' }}
        >
          <svg
            ref={svgRef}
            viewBox="0 0 400 200"
            className="w-[min(45vw,340px)] overflow-visible"
            fill="none"
            shapeRendering="geometricPrecision"
          >
            <defs>
              <clipPath id="act02-eye-aperture">
                <path
                  ref={clipPathRef}
                  d="M 0,100 Q 200,100 400,100 Q 200,100 0,100 Z"
                />
              </clipPath>
            </defs>

            {/* Clipped Eye Interior (no flat line running behind the eye) */}
            <g clipPath="url(#act02-eye-aperture)">
              <rect x="0" y="0" width="400" height="200" fill="#000000" />

              {/* Iris & Pupil Group */}
              <g ref={irisGroupRef}>
                <circle
                  cx="200"
                  cy="100"
                  r="48"
                  fill="#000000"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                />
                <circle
                  cx="200"
                  cy="100"
                  r="38"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="0.75"
                  strokeDasharray="2 5"
                  opacity="0.65"
                  vectorEffect="non-scaling-stroke"
                />
                <circle
                  cx="200"
                  cy="100"
                  r="29"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="0.75"
                  opacity="0.4"
                  vectorEffect="non-scaling-stroke"
                />

                {/* Pupil with extra parallax offset */}
                <g ref={pupilGroupRef}>
                  <circle
                    ref={pupilCoreRef}
                    cx="200"
                    cy="100"
                    r="19"
                    fill="#FFFFFF"
                  />
                  <circle cx="200" cy="100" r="10" fill="#000000" />
                  <circle cx="193" cy="93" r="3" fill="#FFFFFF" />
                </g>
              </g>
            </g>

            {/* Unified single line + top lid (uniform 1.5px non-scaling stroke) */}
            <path
              ref={topLidRef}
              d={`M ${WING_LEFT},100 L 0,100 Q 200,100 400,100 L ${WING_RIGHT},100`}
              stroke="#FFFFFF"
              strokeWidth="1.5"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              shapeRendering="geometricPrecision"
              style={{ opacity: 0 }}
            />

            {/* Bottom lid arc only — hidden when closed (opacity 0) for zero double-thickness pop */}
            <path
              ref={bottomLidRef}
              d="M 0,100 Q 200,100 400,100"
              stroke="#FFFFFF"
              strokeWidth="1.5"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              shapeRendering="geometricPrecision"
              style={{ opacity: 0 }}
            />
          </svg>
        </div>
      </div>
    </section>
  );
}
