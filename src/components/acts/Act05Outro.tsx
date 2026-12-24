import { useEffect, useRef } from 'react';
import { useSmoothScroll } from '../SmoothScroll';
import { clamp, ellipticalClamp, lerp } from '../../utils/math';

const EYE_CENTER_Y = 50;
const TOP_OPEN_Y = 10;
const BOT_OPEN_Y = 90;

const MAX_IRIS_X = 29;
const MAX_IRIS_Y = 12;
const PUPIL_PARALLAX = 0.24; // Extra travel multiplier inside iris group (matches Act02Eye)
const FOLLOW_LAMBDA = 5.0; // Frame-rate-independent smoothing rate (slightly sluggish natural drift)

const BLINK_DURATION_MS = 165;
const BLINK_MIN_INTERVAL_MS = 2500;
const BLINK_MAX_INTERVAL_MS = 4500;

function randomBlinkInterval(): number {
  return (
    BLINK_MIN_INTERVAL_MS +
    Math.random() * (BLINK_MAX_INTERVAL_MS - BLINK_MIN_INTERVAL_MS)
  );
}

export function Act05Outro() {
  const sectionRef = useRef<HTMLElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const topLidRef = useRef<SVGPathElement>(null);
  const bottomLidRef = useRef<SVGPathElement>(null);
  const clipRef = useRef<SVGPathElement>(null);
  const irisGroupRef = useRef<SVGGElement>(null);
  const pupilGroupRef = useRef<SVGGElement>(null);
  const { scrollTo } = useSmoothScroll();

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const setEyeOpen = (open: number) => {
      const topY = lerp(EYE_CENTER_Y, TOP_OPEN_Y, open);
      const botY = lerp(EYE_CENTER_Y, BOT_OPEN_Y, open);
      const isEyeOpen = Math.abs(topY - EYE_CENTER_Y) > 0.35;

      const topD = `M 0,50 Q 100,${topY.toFixed(2)} 200,50`;
      const botD = `M 0,50 Q 100,${botY.toFixed(2)} 200,50`;
      const clipD = `M 0,50 Q 100,${topY.toFixed(2)} 200,50 Q 100,${botY.toFixed(2)} 0,50 Z`;

      if (topLidRef.current) topLidRef.current.setAttribute('d', topD);
      if (bottomLidRef.current) {
        bottomLidRef.current.setAttribute('d', botD);
        bottomLidRef.current.style.opacity = isEyeOpen ? '1' : '0';
      }
      if (clipRef.current) clipRef.current.setAttribute('d', clipD);
    };

    const setIrisPosition = (x: number, y: number) => {
      if (irisGroupRef.current) {
        irisGroupRef.current.setAttribute(
          'transform',
          `translate(${x.toFixed(2)}, ${y.toFixed(2)})`
        );
      }
      if (pupilGroupRef.current) {
        const px = x * PUPIL_PARALLAX;
        const py = y * PUPIL_PARALLAX;
        pupilGroupRef.current.setAttribute(
          'transform',
          `translate(${px.toFixed(2)}, ${py.toFixed(2)})`
        );
      }
    };

    // Always start cleanly open and centered
    setEyeOpen(1);
    setIrisPosition(0, 0);

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    if (prefersReducedMotion) {
      return;
    }

    const isTouchDevice = window.matchMedia(
      '(hover: none) and (pointer: coarse)'
    ).matches;

    // Mutable animation state (zero React state updates in pointermove or RAF)
    let isVisible = false;
    let rafId = 0;
    let lastTime = 0;

    let targetX = 0;
    let targetY = 0;
    let smoothIrisX = 0;
    let smoothIrisY = 0;

    let nextBlinkTime = 0;
    let blinkStartTime = -1;

    const resetTargetToCenter = () => {
      targetX = 0;
      targetY = 0;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isTouchDevice || e.pointerType === 'touch') {
        resetTargetToCenter();
        return;
      }
      if (!isVisible) return;

      const svg = svgRef.current;
      if (!svg) return;

      const rect = svg.getBoundingClientRect();
      const centerX = rect.left + rect.width * 0.5;
      const centerY = rect.top + rect.height * 0.5;

      const dx = e.clientX - centerX;
      const dy = e.clientY - centerY;

      const scaleX = Math.max(window.innerWidth * 0.35, 180);
      const scaleY = Math.max(window.innerHeight * 0.35, 140);

      const clamped = ellipticalClamp(
        (dx / scaleX) * MAX_IRIS_X,
        (dy / scaleY) * MAX_IRIS_Y,
        MAX_IRIS_X,
        MAX_IRIS_Y
      );
      targetX = clamped.x;
      targetY = clamped.y;
    };

    const onWindowMouseOut = (e: MouseEvent) => {
      if (!e.relatedTarget) {
        resetTargetToCenter();
      }
    };

    const tick = (now: number) => {
      if (!isVisible) {
        rafId = 0;
        return;
      }

      const dt = lastTime > 0 ? Math.min((now - lastTime) / 1000, 0.1) : 1 / 60;
      lastTime = now;

      // Frame-rate-independent exponential smoothing toward cursor target
      const followFactor = 1 - Math.exp(-FOLLOW_LAMBDA * dt);
      smoothIrisX = lerp(smoothIrisX, targetX, followFactor);
      smoothIrisY = lerp(smoothIrisY, targetY, followFactor);
      setIrisPosition(smoothIrisX, smoothIrisY);

      // Periodic autonomous blink every 2.5s - 4.5s
      let openAmount = 1;
      if (blinkStartTime < 0 && now >= nextBlinkTime) {
        blinkStartTime = now;
      }
      if (blinkStartTime >= 0) {
        const elapsed = now - blinkStartTime;
        if (elapsed < BLINK_DURATION_MS) {
          const closeDuration = BLINK_DURATION_MS * 0.45;
          if (elapsed < closeDuration) {
            openAmount = 1 - elapsed / closeDuration;
          } else {
            openAmount =
              (elapsed - closeDuration) / (BLINK_DURATION_MS - closeDuration);
          }
        } else {
          blinkStartTime = -1;
          nextBlinkTime = now + randomBlinkInterval();
          openAmount = 1;
        }
      }

      setEyeOpen(clamp(openAmount, 0, 1));
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (rafId !== 0) return;
      const now = performance.now();
      lastTime = now;
      blinkStartTime = -1;
      nextBlinkTime = now + randomBlinkInterval();
      setEyeOpen(1);
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      blinkStartTime = -1;
      setEyeOpen(1);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            isVisible = true;
            startLoop();
          } else {
            isVisible = false;
            stopLoop();
            resetTargetToCenter();
          }
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(section);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('mouseout', onWindowMouseOut, { passive: true });
    window.addEventListener('blur', resetTargetToCenter);
    document.documentElement.addEventListener('pointerleave', resetTargetToCenter);

    return () => {
      isVisible = false;
      observer.disconnect();
      stopLoop();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('mouseout', onWindowMouseOut);
      window.removeEventListener('blur', resetTargetToCenter);
      document.documentElement.removeEventListener(
        'pointerleave',
        resetTargetToCenter
      );
    };
  }, []);

  const handleRestart = () => {
    scrollTo(0, { duration: 1.8 });
  };

  return (
    <section
      ref={sectionRef}
      data-act="5"
      className="relative flex h-screen w-full flex-col items-center justify-between bg-black px-6 py-16 text-white select-none sm:py-20"
    >
      {/* Top quiet spacer */}
      <div className="h-4" />

      {/* Center stillness: miniature tracking eye + minimal LINE wordmark */}
      <div className="flex flex-col items-center gap-8">
        <svg
          ref={svgRef}
          viewBox="0 0 200 100"
          className="h-10 w-24 overflow-visible"
          fill="none"
          shapeRendering="geometricPrecision"
          aria-hidden="true"
        >
          <defs>
            <clipPath id="act05-mini-eye">
              <path
                ref={clipRef}
                d="M 0,50 Q 100,10 200,50 Q 100,90 0,50 Z"
              />
            </clipPath>
          </defs>
          <g clipPath="url(#act05-mini-eye)">
            <rect x="0" y="0" width="200" height="100" fill="#000000" />
            <g ref={irisGroupRef}>
              <circle
                cx="100"
                cy="50"
                r="19"
                fill="#000000"
                stroke="#FFFFFF"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
              <g ref={pupilGroupRef}>
                <circle cx="100" cy="50" r="6.5" fill="#FFFFFF" />
              </g>
            </g>
          </g>
          <path
            ref={topLidRef}
            d="M 0,50 Q 100,10 200,50"
            stroke="#FFFFFF"
            strokeWidth="1.5"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            shapeRendering="geometricPrecision"
          />
          <path
            ref={bottomLidRef}
            d="M 0,50 Q 100,90 200,50"
            stroke="#FFFFFF"
            strokeWidth="1.5"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            shapeRendering="geometricPrecision"
          />
        </svg>

        <h2 className="font-display text-4xl font-black tracking-[-0.04em] text-white uppercase sm:text-6xl">
          LINE
        </h2>

        <button
          type="button"
          onClick={handleRestart}
          className="group mt-4 inline-flex cursor-pointer items-center gap-2 font-mono text-[11px] tracking-[0.24em] text-white/75 uppercase transition-opacity duration-300 hover:text-white focus:outline-none focus-visible:underline"
        >
          <span>START AGAIN</span>
          <span
            aria-hidden="true"
            className="inline-block transition-transform duration-300 group-hover:-translate-y-0.5"
          >
            ↑
          </span>
        </button>
      </div>

      {/* Minimal credit line */}
      <p className="font-mono text-[10px] tracking-[0.22em] text-white/40 uppercase">
        A MONOCHROME SHORT FILM
      </p>
    </section>
  );
}
