import { useEffect, useRef } from 'react';
import { useSmoothScroll } from '../SmoothScroll';
import { lerp } from '../../utils/math';

export function Act05Outro() {
  const sectionRef = useRef<HTMLElement>(null);
  const topLidRef = useRef<SVGPathElement>(null);
  const bottomLidRef = useRef<SVGPathElement>(null);
  const clipRef = useRef<SVGPathElement>(null);
  const { scrollTo } = useSmoothScroll();

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    const section = sectionRef.current;
    if (!section) return;

    let rafId = 0;

    const setEyeOpen = (open: number) => {
      const topY = lerp(50, 12, open);
      const botY = lerp(50, 88, open);
      const topD = `M 0,50 Q 100,${topY.toFixed(2)} 200,50`;
      const botD = `M 0,50 Q 100,${botY.toFixed(2)} 200,50`;
      const clipD = `M 0,50 Q 100,${topY.toFixed(2)} 200,50 Q 100,${botY.toFixed(2)} 0,50 Z`;
      topLidRef.current?.setAttribute('d', topD);
      bottomLidRef.current?.setAttribute('d', botD);
      clipRef.current?.setAttribute('d', clipD);
    };

    if (prefersReducedMotion) {
      setEyeOpen(0);
      return;
    }

    // Miniature eye opens gently, blinks once, then flattens into a quiet hairline
    const runSequence = () => {
      window.cancelAnimationFrame(rafId);
      const start = performance.now();

      const animate = (now: number) => {
        const t = (now - start) / 1000; // seconds
        let open = 0;
        if (t < 0.55) {
          // Open smoothly
          const k = t / 0.55;
          open = 1 - Math.pow(1 - k, 3);
        } else if (t < 1.25) {
          // Hold open
          open = 1;
        } else if (t < 1.43) {
          // Single crisp blink
          const k = (t - 1.25) / 0.18;
          open = k < 0.5 ? 1 - k * 2 : (k - 0.5) * 2;
        } else if (t < 1.85) {
          // Brief pause after blink
          open = 1;
        } else if (t < 2.65) {
          // Flatten back into a hairline
          const k = (t - 1.85) / 0.8;
          open = 1 - k * k * (3 - 2 * k);
        } else {
          setEyeOpen(0);
          return;
        }

        setEyeOpen(open);
        rafId = window.requestAnimationFrame(animate);
      };

      rafId = window.requestAnimationFrame(animate);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            runSequence();
          }
        }
      },
      { threshold: 0.45 }
    );

    observer.observe(section);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(rafId);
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

      {/* Center stillness: miniature eye -> hairline + minimal LINE wordmark */}
      <div className="flex flex-col items-center gap-8">
        <svg
          viewBox="0 0 200 100"
          className="h-10 w-24 overflow-visible"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <clipPath id="act05-mini-eye">
              <path ref={clipRef} d="M 0,50 Q 100,50 200,50 Q 100,50 0,50 Z" />
            </clipPath>
          </defs>
          <g clipPath="url(#act05-mini-eye)">
            <circle cx="100" cy="50" r="18" stroke="#FFFFFF" strokeWidth="1.2" />
            <circle cx="100" cy="50" r="6" fill="#FFFFFF" />
          </g>
          <path
            ref={topLidRef}
            d="M 0,50 Q 100,50 200,50"
            stroke="#FFFFFF"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            ref={bottomLidRef}
            d="M 0,50 Q 100,50 200,50"
            stroke="#FFFFFF"
            strokeWidth="1.2"
            strokeLinecap="round"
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
