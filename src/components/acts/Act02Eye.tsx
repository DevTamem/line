import { useEffect, useRef } from 'react';
import { useScroll } from 'motion/react';
import { clamp, ellipticalClamp, lerp, mapRange } from '../../utils/math';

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
  const dropStageRef = useRef<HTMLDivElement>(null);
  const dropPathRef = useRef<SVGPathElement>(null);

  const eyeWrapperRef = useRef<HTMLDivElement>(null);
  const topLidRef = useRef<SVGPathElement>(null);
  const bottomLidRef = useRef<SVGPathElement>(null);
  const clipPathRef = useRef<SVGPathElement>(null);
  const irisGroupRef = useRef<SVGGElement>(null);
  const pupilGroupRef = useRef<SVGGElement>(null);
  const pupilCoreRef = useRef<SVGCircleElement>(null);
  const exitHairlineRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end end'],
  });

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    if (prefersReducedMotion) return;

    const isTouchDevice =
      window.matchMedia('(hover: none) and (pointer: coarse)').matches;

    const dropPath = dropPathRef.current;
    const dropLength = dropPath ? dropPath.getTotalLength() : 700;
    if (dropPath) {
      dropPath.style.strokeDasharray = `${dropLength}`;
      dropPath.style.strokeDashoffset = `${dropLength}`;
    }

    // Normalized pointer position in [-1, 1] relative to viewport center
    const pointer = { nx: 0, ny: 0, active: false };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      pointer.nx = clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1);
      pointer.ny = clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1);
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

      // Phase 1 (0.00 - 0.25): Vertical drop from top edge (0%) down to ~68%
      const dropProgress = clamp(mapRange(p, 0.0, 0.25, 0, 1), 0, 1);
      if (dropPath) {
        dropPath.style.strokeDashoffset = `${dropLength * (1 - dropProgress)}`;
      }

      // Phase 2 (0.25 - 0.45): Rotate -90deg & scale 1 -> 2.0 around transform-origin 50% 58%
      const pivotT = clamp(mapRange(p, 0.25, 0.45, 0, 1), 0, 1);
      // Smooth ease-in-out cubic for cinematic pivot weight
      const easedPivot =
        pivotT < 0.5
          ? 4 * pivotT * pivotT * pivotT
          : 1 - Math.pow(-2 * pivotT + 2, 3) / 2;

      const rotateDeg = lerp(0, -90, easedPivot);
      const scaleVal = lerp(1, 2.0, easedPivot);
      const translateYvh = lerp(0, -8, easedPivot);

      if (dropStageRef.current) {
        const showDrop = p < 0.455;
        dropStageRef.current.style.opacity = showDrop ? '1' : '0';
        dropStageRef.current.style.transform = `translate3d(0, ${translateYvh.toFixed(3)}vh, 0) rotate(${rotateDeg.toFixed(3)}deg) scale(${scaleVal.toFixed(4)})`;
      }

      // Phase 3 (0.45 - 0.65): Line -> Eye morph, plus exit close (0.94 - 1.00)
      let openAmount = 0;
      if (p >= 0.45 && p < 0.65) {
        const t = mapRange(p, 0.45, 0.65, 0, 1);
        openAmount = 1 - Math.pow(1 - t, 3); // easeOutCubic
      } else if (p >= 0.65 && p < 0.94) {
        openAmount = 1;
      } else if (p >= 0.94) {
        const t = mapRange(p, 0.94, 1.0, 0, 1);
        openAmount = 1 - t * t * (3 - 2 * t); // smoothstep close
      }

      // Autonomous fast idle blink while eye is fully open in tracking/idle zone
      let blinkMultiplier = 1;
      const canBlink = p >= 0.85 && p < 0.935 && openAmount > 0.95;
      if (canBlink) {
        if (blinkStartTime < 0 && now >= nextBlinkTime) {
          blinkStartTime = now;
        }
        if (blinkStartTime >= 0) {
          const elapsed = now - blinkStartTime;
          if (elapsed < BLINK_DURATION) {
            // Fast close (first 45%), crisp reopen (remaining 55%)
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

      if (eyeWrapperRef.current) {
        eyeWrapperRef.current.style.opacity = p >= 0.445 ? '1' : '0';
      }

      // Dual quadratic Bezier lids: M 0,100 Q 200,topY 400,100 and M 0,100 Q 200,botY 400,100
      const topCtrlY = lerp(100, 10, effectiveOpen);
      const botCtrlY = lerp(100, 190, effectiveOpen);

      const topD = `M 0,100 Q 200,${topCtrlY.toFixed(2)} 400,100`;
      const botD = `M 0,100 Q 200,${botCtrlY.toFixed(2)} 400,100`;
      const clipD = `M 0,100 Q 200,${topCtrlY.toFixed(2)} 400,100 Q 200,${botCtrlY.toFixed(2)} 0,100 Z`;

      if (topLidRef.current) topLidRef.current.setAttribute('d', topD);
      if (bottomLidRef.current) bottomLidRef.current.setAttribute('d', botD);
      if (clipPathRef.current) clipPathRef.current.setAttribute('d', clipD);

      // Phase 4 (0.65 - 0.85): Scripted Glance; Phase 5 (0.85 - 0.90): Smooth blend to Cursor Tracking
      const scriptedX = getScriptedGlanceX(p);
      const scriptedY = 0;

      // Ramp trackingWeight smoothly 0 -> 1 over 0.85 -> 0.90, then back to 0 as eye closes
      let trackingWeight = 0;
      if (!isTouchDevice && pointer.active) {
        if (p >= 0.85 && p < 0.94) {
          trackingWeight = clamp(mapRange(p, 0.85, 0.90, 0, 1), 0, 1);
        } else if (p >= 0.94) {
          trackingWeight = clamp(mapRange(p, 0.94, 0.98, 1, 0), 0, 1);
        }
      }

      // Elliptical clamping for cursor target (wider on X than Y to match almond aperture)
      const cursorClamped = ellipticalClamp(
        pointer.nx * 58,
        pointer.ny * 26,
        58,
        24
      );

      const targetX = lerp(scriptedX, cursorClamped.x, trackingWeight);
      const targetY = lerp(scriptedY, cursorClamped.y, trackingWeight);

      // Sluggish organic lerp so the eye drifts smoothly to find the cursor
      const followRate = trackingWeight > 0.05 ? 0.08 : 0.16;
      smoothIrisX = lerp(smoothIrisX, targetX, followRate);
      smoothIrisY = lerp(smoothIrisY, targetY, followRate);

      // Subtle pupil dilation when cursor is near dead-center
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

      // Pupil has a 1.24x travel multiplier for subtle 3D eyeball parallax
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

      // Exit hairline extends smoothly across full width as eye flattens (0.95 -> 1.00)
      if (exitHairlineRef.current) {
        const exitT = clamp(mapRange(p, 0.95, 1.0, 0, 1), 0, 1);
        exitHairlineRef.current.style.opacity = exitT > 0.01 ? exitT.toFixed(3) : '0';
        exitHairlineRef.current.style.transform = `translate3d(0, -50%, 0) scaleX(${lerp(0.45, 1, exitT).toFixed(4)})`;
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
        <svg viewBox="0 0 400 200" className="w-full max-w-xl" fill="none">
          <path d="M 0,100 Q 200,10 400,100" stroke="#FFFFFF" strokeWidth="1.5" />
          <path d="M 0,100 Q 200,190 400,100" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="200" cy="100" r="44" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="200" cy="100" r="18" fill="#FFFFFF" />
        </svg>
      </div>

      {/* Sticky Interactive Stage */}
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-black motion-reduce:hidden">
        {/* Stage 1 & 2: Vertical Drop -> Zoom & Pivot (-90deg around 50% 58%) */}
        <div
          ref={dropStageRef}
          className="pointer-events-none absolute inset-0 flex items-start justify-center will-change-transform"
          style={{ transformOrigin: '50% 58%' }}
        >
          <svg
            viewBox="0 0 100 1000"
            preserveAspectRatio="none"
            className="h-screen w-4 overflow-visible"
            fill="none"
          >
            <path
              ref={dropPathRef}
              d="M 50,0 L 50,680"
              stroke="#FFFFFF"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        {/* Stage 3, 4 & 5: Dual-Bezier Zero-Seam Eye */}
        <div
          ref={eyeWrapperRef}
          className="pointer-events-none absolute inset-0 flex items-center justify-center px-6"
          style={{ opacity: 0 }}
        >
          <svg
            viewBox="0 0 400 200"
            className="w-full max-w-[680px] overflow-visible"
            fill="none"
          >
            <defs>
              <clipPath id="act02-eye-aperture">
                <path ref={clipPathRef} d="M 0,100 Q 200,100 400,100 Q 200,100 0,100 Z" />
              </clipPath>
            </defs>

            {/* Clipped Eye Interior */}
            <g clipPath="url(#act02-eye-aperture)">
              {/* Stark black interior */}
              <rect x="0" y="0" width="400" height="200" fill="#000000" />

              {/* Iris & Pupil Group */}
              <g ref={irisGroupRef}>
                {/* Outer white iris ring */}
                <circle
                  cx="200"
                  cy="100"
                  r="48"
                  fill="#000000"
                  stroke="#FFFFFF"
                  strokeWidth="1.6"
                />
                {/* Fine monochrome iris texture ring */}
                <circle
                  cx="200"
                  cy="100"
                  r="38"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="0.6"
                  strokeDasharray="2 5"
                  opacity="0.65"
                />
                <circle
                  cx="200"
                  cy="100"
                  r="29"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="0.75"
                  opacity="0.4"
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
                  {/* Crisp monochrome specular glint */}
                  <circle cx="193" cy="93" r="3" fill="#FFFFFF" />
                </g>
              </g>
            </g>

            {/* Stacked identical dual quadratic Bezier lids */}
            <path
              ref={topLidRef}
              d="M 0,100 Q 200,100 400,100"
              stroke="#FFFFFF"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <path
              ref={bottomLidRef}
              d="M 0,100 Q 200,100 400,100"
              stroke="#FFFFFF"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Full-width horizontal hairline hand-off into Act 03 */}
        <div
          ref={exitHairlineRef}
          className="pointer-events-none absolute top-1/2 left-0 h-px w-full bg-white will-change-transform"
          style={{ opacity: 0, transform: 'translate3d(0, -50%, 0) scaleX(0.45)' }}
        />
      </div>
    </section>
  );
}
