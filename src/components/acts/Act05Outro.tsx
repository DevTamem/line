import { useEffect, useRef } from 'react';
import { useScroll } from 'motion/react';
import { useSmoothScroll } from '../SmoothScroll';
import { outroText } from '../../data/outroText';
import { clamp, ellipticalClamp, lerp, mapRange } from '../../utils/math';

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

// CSS-driven outline draw timing (seconds)
const INITIAL_DELAY_S = 0.25;
const TOTAL_DRAW_S = 3.3;
const GLYPH_OVERLAP = 0.2;

// Exit-to-line & silent scroll-wrap timeline (0.00 -> 1.00)
const REST_END = 0.3;
const CLOSE_END = 0.65;
const HAIRLINE_FADE_END = 0.88;
const WRAP_THRESHOLD = 0.96;

const OUTRO_TEXT_STYLES = `
  .outro-text-svg[data-state="idle"] .outro-text-group {
    fill-opacity: 0;
    stroke-opacity: 1;
    transition: none;
  }
  .outro-text-svg[data-state="playing"] .outro-text-group {
    fill-opacity: 1;
    stroke-opacity: 0;
    transition:
      fill-opacity 0.7s cubic-bezier(0.16, 1, 0.3, 1) var(--fill-delay, 3.55s),
      stroke-opacity 0.7s cubic-bezier(0.16, 1, 0.3, 1) var(--fill-delay, 3.55s);
  }
  .outro-text-svg[data-state="reduced"] .outro-text-group {
    fill-opacity: 1;
    stroke-opacity: 0;
    transition: none;
  }
  .outro-text-svg[data-state="idle"] .outro-glyph {
    stroke-dashoffset: var(--hidden-offset, 1000);
    transition: none;
  }
  .outro-text-svg[data-state="playing"] .outro-glyph {
    stroke-dashoffset: 0;
    transition: stroke-dashoffset var(--dur, 0.2s) linear var(--delay, 0.25s);
  }
  .outro-text-svg[data-state="reduced"] .outro-glyph {
    stroke-dasharray: none;
    stroke-dashoffset: 0;
    transition: none;
  }
  @media (prefers-reduced-motion: reduce) {
    .outro-text-svg .outro-text-group {
      fill-opacity: 1 !important;
      stroke-opacity: 0 !important;
      transition: none !important;
    }
    .outro-text-svg .outro-glyph {
      stroke-dasharray: none !important;
      stroke-dashoffset: 0 !important;
      transition: none !important;
    }
  }
`;

function randomBlinkInterval(): number {
  return (
    BLINK_MIN_INTERVAL_MS +
    Math.random() * (BLINK_MAX_INTERVAL_MS - BLINK_MIN_INTERVAL_MS)
  );
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

export function Act05Outro() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const textSvgRef = useRef<SVGSVGElement>(null);
  const textGroupRef = useRef<SVGGElement>(null);
  const wordmarkRef = useRef<HTMLHeadingElement>(null);
  const creditRef = useRef<HTMLParagraphElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const topLidRef = useRef<SVGPathElement>(null);
  const bottomLidRef = useRef<SVGPathElement>(null);
  const clipRef = useRef<SVGPathElement>(null);
  const irisGroupRef = useRef<SVGGElement>(null);
  const pupilGroupRef = useRef<SVGGElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const glyphRefs = useRef<Array<SVGPathElement | null>>([]);
  const isWrappingRef = useRef(false);

  const { scrollTo, stop, start } = useSmoothScroll();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end end'],
  });

  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    if (!section || !stage) return;

    let wrapTimer = 0;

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

    const setTextFadeOpacity = (alpha: number) => {
      const str = alpha.toFixed(3);
      if (textSvgRef.current) textSvgRef.current.style.opacity = str;
      if (wordmarkRef.current) wordmarkRef.current.style.opacity = str;
      if (creditRef.current) creditRef.current.style.opacity = str;
    };

    // Always start the eye cleanly open, centered, and full opacity
    setEyeOpen(1);
    setIrisPosition(0, 0);
    setTextFadeOpacity(1);
    if (svgRef.current) svgRef.current.style.opacity = '1';

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const triggerSilentWrap = (onBeforeJump?: () => void) => {
      if (isWrappingRef.current) return;
      isWrappingRef.current = true;

      // Instant pitch-black veil prevents any single-frame flash of Acts 02-04
      if (veilRef.current) {
        veilRef.current.style.transition = 'none';
        veilRef.current.style.opacity = '1';
      }

      onBeforeJump?.();
      stop();
      scrollTo(0, { immediate: true, force: true });
      window.scrollTo(0, 0);

      // Hold ~300ms so residual trackpad inertia dies before resuming Lenis
      wrapTimer = window.setTimeout(() => {
        wrapTimer = 0;
        start();
        isWrappingRef.current = false;

        if (veilRef.current) {
          veilRef.current.style.transition = 'opacity 250ms ease-out';
          veilRef.current.style.opacity = '0';
        }
      }, 300);
    };

    if (prefersReducedMotion) {
      textSvgRef.current?.setAttribute('data-state', 'reduced');

      const applyReducedExit = (rawP: number) => {
        const p = clamp(rawP, 0, 1);
        if (p <= REST_END) {
          setTextFadeOpacity(1);
          if (svgRef.current) svgRef.current.style.opacity = '1';
          return;
        }
        const fadeT = smoothstep(
          clamp(mapRange(p, REST_END, HAIRLINE_FADE_END, 0, 1), 0, 1)
        );
        const alpha = 1 - fadeT;
        setTextFadeOpacity(alpha);
        if (svgRef.current) svgRef.current.style.opacity = alpha.toFixed(3);

        if (p >= WRAP_THRESHOLD) {
          triggerSilentWrap();
        }
      };

      applyReducedExit(scrollYProgress.get());
      const unsubReduced = scrollYProgress.on('change', applyReducedExit);

      return () => {
        unsubReduced();
        if (wrapTimer !== 0) {
          window.clearTimeout(wrapTimer);
          start();
          isWrappingRef.current = false;
        }
      };
    }

    // Measure each glyph path's exact length ONCE on mount and assign CSS variables
    const rawGlyphs: Array<{
      el: SVGPathElement | null;
      len: number;
      start: number;
      end: number;
    }> = [];
    let cursor = 0;
    let prevLen = 0;

    for (let i = 0; i < outroText.glyphs.length; i++) {
      const el = glyphRefs.current[i];
      const len = el ? Math.max(el.getTotalLength(), 1) : 1;
      const startPos = i === 0 ? 0 : cursor - prevLen * GLYPH_OVERLAP;
      const endPos = startPos + len;
      rawGlyphs.push({ el, len, start: startPos, end: endPos });
      cursor = endPos;
      prevLen = len;
    }

    const totalSpan =
      rawGlyphs.length > 0 ? rawGlyphs[rawGlyphs.length - 1].end : 1;
    for (let i = 0; i < rawGlyphs.length; i++) {
      const { el, len, start: glyphStart } = rawGlyphs[i];
      if (!el) continue;
      const delay = INITIAL_DELAY_S + (glyphStart / totalSpan) * TOTAL_DRAW_S;
      const dur = (len / totalSpan) * TOTAL_DRAW_S;
      const hiddenOffset = len + 2;

      el.style.strokeDasharray = `${len.toFixed(2)} ${(len + 4).toFixed(2)}`;
      el.style.setProperty('--len', len.toFixed(2));
      el.style.setProperty('--hidden-offset', hiddenOffset.toFixed(2));
      el.style.setProperty('--delay', `${delay.toFixed(3)}s`);
      el.style.setProperty('--dur', `${dur.toFixed(3)}s`);
    }

    if (textGroupRef.current) {
      textGroupRef.current.style.setProperty(
        '--fill-delay',
        `${(INITIAL_DELAY_S + TOTAL_DRAW_S).toFixed(3)}s`
      );
    }

    textSvgRef.current?.setAttribute('data-state', 'idle');

    let textPlaying = false;
    let playTriggerRaf = 0;

    const triggerTextPlay = () => {
      if (textPlaying || playTriggerRaf !== 0) return;
      // Wait a single frame after settling before starting CSS transitions
      playTriggerRaf = window.requestAnimationFrame(() => {
        playTriggerRaf = 0;
        if (!isVisible) return;
        textPlaying = true;
        textSvgRef.current?.setAttribute('data-state', 'playing');
      });
    };

    const resetOutroText = () => {
      if (playTriggerRaf !== 0) {
        window.cancelAnimationFrame(playTriggerRaf);
        playTriggerRaf = 0;
      }
      textPlaying = false;
      textSvgRef.current?.setAttribute('data-state', 'idle');
    };

    const isTouchDevice = window.matchMedia(
      '(hover: none) and (pointer: coarse)'
    ).matches;

    // Cache eye center rect on mount, resize, and intersection entry (zero getBoundingClientRect in pointermove/RAF)
    let eyeCenterX = window.innerWidth * 0.5;
    let eyeCenterY = window.innerHeight * 0.5;
    let scaleX = Math.max(window.innerWidth * 0.35, 180);
    let scaleY = Math.max(window.innerHeight * 0.35, 140);

    const updateEyeBounds = () => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      eyeCenterX = rect.left + rect.width * 0.5;
      eyeCenterY = rect.top + rect.height * 0.5;
      scaleX = Math.max(window.innerWidth * 0.35, 180);
      scaleY = Math.max(window.innerHeight * 0.35, 140);
    };
    updateEyeBounds();

    // Mutable animation state (zero React state updates in scroll, pointermove, or RAF)
    let isVisible = false;
    let rafId = 0;
    let lastTime = 0;
    let exitProgress = clamp(scrollYProgress.get(), 0, 1);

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

    const applyExitVisuals = (rawP: number) => {
      const p = clamp(rawP, 0, 1);
      exitProgress = p;

      if (p <= REST_END) {
        // 0.00 - 0.30: Rest zone — everything fully visible & alive
        setTextFadeOpacity(1);
        if (svgRef.current) svgRef.current.style.opacity = '1';
      } else if (p < CLOSE_END) {
        // 0.30 - 0.65: Fade text & close eye into a single hairline
        const closeT = smoothstep(
          clamp(mapRange(p, REST_END, CLOSE_END, 0, 1), 0, 1)
        );
        setTextFadeOpacity(1 - closeT);
        if (svgRef.current) svgRef.current.style.opacity = '1';
      } else if (p < HAIRLINE_FADE_END) {
        // 0.65 - 0.88: Fade remaining horizontal hairline to pure #000000
        const fadeT = smoothstep(
          clamp(mapRange(p, CLOSE_END, HAIRLINE_FADE_END, 0, 1), 0, 1)
        );
        setTextFadeOpacity(0);
        if (svgRef.current) {
          svgRef.current.style.opacity = (1 - fadeT).toFixed(3);
        }
      } else {
        // 0.88 - 1.00: Pitch black
        setTextFadeOpacity(0);
        if (svgRef.current) svgRef.current.style.opacity = '0';
      }

      if (p >= WRAP_THRESHOLD) {
        triggerSilentWrap(resetOutroText);
      }
    };

    applyExitVisuals(exitProgress);
    const unsubscribeScroll = scrollYProgress.on('change', applyExitVisuals);

    const onPointerMove = (e: PointerEvent) => {
      if (isTouchDevice || e.pointerType === 'touch') {
        resetTargetToCenter();
        return;
      }
      if (!isVisible) return;

      const dx = e.clientX - eyeCenterX;
      const dy = e.clientY - eyeCenterY;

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

      const p = exitProgress;
      const inRestZone = p <= REST_END;

      // Smoothly re-center iris/pupil during exit close, resume tracking if user scrolls back up
      const desiredX = inRestZone ? targetX : 0;
      const desiredY = inRestZone ? targetY : 0;
      const followFactor = 1 - Math.exp(-FOLLOW_LAMBDA * dt);
      smoothIrisX = lerp(smoothIrisX, desiredX, followFactor);
      smoothIrisY = lerp(smoothIrisY, desiredY, followFactor);
      setIrisPosition(smoothIrisX, smoothIrisY);

      // Autonomous blinks only in the rest zone (0.00 - 0.30)
      let blinkMultiplier = 1;
      if (inRestZone) {
        if (blinkStartTime < 0 && now >= nextBlinkTime) {
          blinkStartTime = now;
        }
        if (blinkStartTime >= 0) {
          const elapsed = now - blinkStartTime;
          if (elapsed < BLINK_DURATION_MS) {
            const closeDuration = BLINK_DURATION_MS * 0.45;
            if (elapsed < closeDuration) {
              blinkMultiplier = 1 - elapsed / closeDuration;
            } else {
              blinkMultiplier =
                (elapsed - closeDuration) / (BLINK_DURATION_MS - closeDuration);
            }
          } else {
            blinkStartTime = -1;
            nextBlinkTime = now + randomBlinkInterval();
          }
        }
      } else {
        blinkStartTime = -1;
        nextBlinkTime = now + randomBlinkInterval();
      }

      // Close eyelids into a single horizontal hairline across 0.30 - 0.65
      const exitCloseT =
        p <= REST_END
          ? 0
          : smoothstep(clamp(mapRange(p, REST_END, CLOSE_END, 0, 1), 0, 1));
      const baseOpen = 1 - exitCloseT;

      setEyeOpen(clamp(baseOpen * blinkMultiplier, 0, 1));
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (rafId !== 0) return;
      const now = performance.now();
      lastTime = now;
      blinkStartTime = -1;
      nextBlinkTime = now + randomBlinkInterval();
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
            updateEyeBounds();
            startLoop();
            if (entry.intersectionRatio >= 0.75) {
              triggerTextPlay();
            }
          } else {
            isVisible = false;
            stopLoop();
            resetTargetToCenter();
            resetOutroText();
          }
        }
      },
      { threshold: [0, 0.75] }
    );

    // Observe the 100vh sticky stage so intersectionRatio reaches 1.0 cleanly on landing
    observer.observe(stage);
    window.addEventListener('resize', updateEyeBounds, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('mouseout', onWindowMouseOut, { passive: true });
    window.addEventListener('blur', resetTargetToCenter);
    document.documentElement.addEventListener(
      'pointerleave',
      resetTargetToCenter
    );

    return () => {
      isVisible = false;
      unsubscribeScroll();
      if (playTriggerRaf !== 0) {
        window.cancelAnimationFrame(playTriggerRaf);
      }
      if (wrapTimer !== 0) {
        window.clearTimeout(wrapTimer);
        start();
        isWrappingRef.current = false;
      }
      observer.disconnect();
      stopLoop();
      window.removeEventListener('resize', updateEyeBounds);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('mouseout', onWindowMouseOut);
      window.removeEventListener('blur', resetTargetToCenter);
      document.documentElement.removeEventListener(
        'pointerleave',
        resetTargetToCenter
      );
    };
  }, [scrollYProgress, scrollTo, stop, start]);

  return (
    <section
      ref={sectionRef}
      data-act="5"
      className="relative h-[200vh] w-full bg-[#000000] text-white select-none"
    >
      <style>{OUTRO_TEXT_STYLES}</style>

      {/* Blackout veil for zero-flash silent scroll-wrap */}
      <div
        ref={veilRef}
        className="pointer-events-none fixed inset-0 z-50 bg-[#000000]"
        style={{ opacity: 0 }}
        aria-hidden="true"
      />

      <div
        ref={stageRef}
        className="sticky top-0 flex h-screen w-full flex-col items-center justify-between overflow-hidden bg-[#000000] px-6 py-16 sm:py-20"
      >
        {/* Top quiet spacer */}
        <div className="h-4" />

        {/* Center stillness: CSS-drawn closing line + miniature tracking eye + LINE wordmark */}
        <div className="flex w-full flex-col items-center gap-7 sm:gap-8">
          <svg
            ref={textSvgRef}
            data-state="idle"
            viewBox={outroText.viewBox}
            className="outro-text-svg h-auto w-full max-w-[min(86vw,520px)] overflow-visible"
            fill="none"
            role="img"
            aria-label="...AND ENDS WITH ONE"
          >
            <g
              ref={textGroupRef}
              className="outro-text-group"
              fill="#FFFFFF"
              stroke="#FFFFFF"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {outroText.glyphs.map((d, idx) => (
                <path
                  key={idx}
                  ref={(el) => {
                    glyphRefs.current[idx] = el;
                  }}
                  className="outro-glyph"
                  d={d}
                />
              ))}
            </g>
          </svg>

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

          <h2
            ref={wordmarkRef}
            className="font-display text-4xl font-black tracking-[-0.04em] text-white uppercase sm:text-6xl"
          >
            LINE
          </h2>
        </div>

        {/* Minimal credit line */}
        <p
          ref={creditRef}
          className="font-mono text-[10px] tracking-[0.22em] text-white/40 uppercase"
        >
          A MONOCHROME SHORT FILM
        </p>
      </div>
    </section>
  );
}
