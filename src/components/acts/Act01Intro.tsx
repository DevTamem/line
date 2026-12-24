import { useEffect, useRef } from 'react';
import { useScroll } from 'motion/react';
import { clamp, lerp, mapRange } from '../../utils/math';

const WORLD_SIZE = 3000;

// Single continuous path with smooth quadratic (Q) 90° corners
const INTRO_PATH_D = [
  'M 260,560',
  'L 980,560',
  'Q 1040,560 1040,620',
  'L 1040,1080',
  'Q 1040,1140 1100,1140',
  'L 1840,1140',
  'Q 1900,1140 1900,1200',
  'L 1900,1660',
  'Q 1900,1720 1840,1720',
  'L 1260,1720',
  'Q 1200,1720 1200,1780',
  'L 1200,2240',
  'Q 1200,2300 1260,2300',
  'L 1680,2300',
].join(' ');

interface CornerAnchor {
  x: number;
  y: number;
  /** Approximate normalized path progress where the tip passes this corner */
  t: number;
}

const CORNER_ANCHORS: CornerAnchor[] = [
  { x: 1040, y: 560, t: 0.21 },
  { x: 1040, y: 1140, t: 0.36 },
  { x: 1900, y: 1140, t: 0.56 },
  { x: 1900, y: 1720, t: 0.70 },
  { x: 1200, y: 1720, t: 0.84 },
  { x: 1200, y: 2300, t: 0.94 },
];

export function Act01Intro() {
  const sectionRef = useRef<HTMLElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const tipDotRef = useRef<SVGCircleElement>(null);
  const anchorRefs = useRef<Array<SVGGElement | null>>([]);
  const wordRefs = useRef<Array<HTMLDivElement | null>>([]);
  const handoffLineRef = useRef<HTMLDivElement>(null);
  const lineWordRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end end'],
  });

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    if (prefersReducedMotion) return;

    const pathEl = pathRef.current;
    const worldEl = worldRef.current;
    if (!pathEl || !worldEl) return;

    const totalLength = pathEl.getTotalLength();
    pathEl.style.strokeDasharray = `${totalLength}`;
    pathEl.style.strokeDashoffset = `${totalLength}`;

    // Measure exact corner progress along the SVG path once
    const startPt = pathEl.getPointAtLength(0);
    let camX = startPt.x;
    let camY = startPt.y - 30;
    let camScale = 1;

    let rafId = 0;

    const tick = () => {
      const progress = clamp(scrollYProgress.get(), 0, 1);

      // Path draws from 0.00 -> 0.84; 0.84 -> 1.00 is the stretching `I` hand-off
      const drawProgress = clamp(mapRange(progress, 0, 0.84, 0, 1), 0, 1);
      const currentLen = drawProgress * totalLength;
      const tip = pathEl.getPointAtLength(currentLen);

      // Draw line via strokeDashoffset (GPU-friendly)
      pathEl.style.strokeDashoffset = `${totalLength - currentLen}`;

      if (tipDotRef.current) {
        tipDotRef.current.setAttribute('cx', `${tip.x}`);
        tipDotRef.current.setAttribute('cy', `${tip.y}`);
        tipDotRef.current.style.opacity = progress > 0.85 ? '0' : '1';
      }

      // Subtle micro-zoom curve across travel segments, pulling back on LINE
      let targetZoom = 1;
      if (progress < 0.25) {
        targetZoom = mapRange(progress, 0, 0.25, 1.0, 1.05);
      } else if (progress < 0.52) {
        targetZoom = mapRange(progress, 0.25, 0.52, 1.05, 0.97);
      } else if (progress < 0.72) {
        targetZoom = mapRange(progress, 0.52, 0.72, 0.97, 1.04);
      } else if (progress < 0.86) {
        targetZoom = mapRange(progress, 0.72, 0.86, 1.04, 0.94);
      } else {
        targetZoom = mapRange(progress, 0.86, 1.0, 0.94, 1.0);
      }

      // Responsive base scale so mobile viewports never clip words
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const responsiveScale = clamp(vw / 1080, 0.42, 1.0);
      const desiredScale = responsiveScale * targetZoom;

      // Camera target follows the live tip, shifting cleanly to LINE's `I` at end
      let targetX = tip.x;
      let targetY = tip.y - 28;
      if (progress > 0.78) {
        const settleT = clamp(mapRange(progress, 0.78, 0.88, 0, 1), 0, 1);
        // Center on the `I` stem of LINE (x = 1656, y = 2240)
        targetX = lerp(tip.x, 1656, settleT);
        targetY = lerp(tip.y - 28, 2240, settleT);
      }

      // Slight spring/lerp lag so the line leads and pulls the camera around corners
      const lag = 0.11;
      camX = lerp(camX, targetX, lag);
      camY = lerp(camY, targetY, lag);
      camScale = lerp(camScale, desiredScale, 0.12);

      const tx = vw * 0.5 - camX * camScale;
      const ty = vh * 0.5 - camY * camScale;

      worldEl.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${camScale.toFixed(4)})`;

      // Flash crisp vector anchor squares at each 90° corner as the tip passes
      for (let i = 0; i < CORNER_ANCHORS.length; i++) {
        const node = anchorRefs.current[i];
        if (!node) continue;
        const dist = Math.abs(drawProgress - CORNER_ANCHORS[i].t);
        const flash = dist < 0.065 ? 1 - dist / 0.065 : 0;
        node.style.opacity = flash > 0.02 ? flash.toFixed(3) : '0';
      }

      // Progressive crisp opacity entrance for each word
      const wordWindows: ReadonlyArray<[number, number]> = [
        [0.0, 0.04], // EVERYTHING
        [0.24, 0.34], // STARTS
        [0.50, 0.60], // WITH
        [0.67, 0.74], // A
        [0.75, 0.82], // LINE
      ];

      for (let i = 0; i < wordWindows.length; i++) {
        const el = wordRefs.current[i];
        if (!el) continue;
        const [start, end] = wordWindows[i];
        const alpha = i === 0 ? 1 : clamp(mapRange(progress, start, end, 0, 1), 0, 1);
        el.style.opacity = alpha.toFixed(3);
      }

      // Hand-off (0.85 -> 1.00): `LINE` recedes slightly as the `I` stroke elongates downward off bottom edge
      const handoffT = clamp(mapRange(progress, 0.85, 1.0, 0, 1), 0, 1);
      if (lineWordRef.current) {
        const wordFade = clamp(mapRange(handoffT, 0.15, 0.75, 1, 0), 0, 1);
        lineWordRef.current.style.opacity = wordFade.toFixed(3);
      }

      if (handoffLineRef.current) {
        if (handoffT <= 0.001) {
          handoffLineRef.current.style.opacity = '0';
          handoffLineRef.current.style.transform = 'translate3d(-50%, 0, 0) scaleY(0)';
        } else {
          handoffLineRef.current.style.opacity = '1';
          // Elongates downward from center past the bottom edge
          handoffLineRef.current.style.transform = `translate3d(-50%, 0, 0) scaleY(${handoffT.toFixed(4)})`;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [scrollYProgress]);

  return (
    <section
      ref={sectionRef}
      data-act="1"
      className="relative h-[450vh] w-full bg-black text-white"
    >
      {/* Reduced-motion static fallback */}
      <div className="hidden min-h-screen flex-col items-center justify-center gap-6 px-6 py-24 text-center motion-reduce:flex">
        <p className="font-display text-4xl font-extrabold tracking-[-0.04em] uppercase sm:text-7xl">
          EVERYTHING
        </p>
        <div className="h-12 w-px bg-white/80" />
        <p className="font-display text-4xl font-extrabold tracking-[-0.04em] uppercase sm:text-7xl">
          STARTS
        </p>
        <div className="h-12 w-px bg-white/80" />
        <p className="font-display text-4xl font-extrabold tracking-[-0.04em] uppercase sm:text-7xl">
          WITH A
        </p>
        <div className="h-12 w-px bg-white/80" />
        <p className="font-display text-6xl font-black italic tracking-[-0.05em] uppercase sm:text-9xl">
          LINE
        </p>
      </div>

      {/* Interactive 2D Camera-Rig Stage */}
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-black motion-reduce:hidden">
        <div
          ref={worldRef}
          className="absolute top-0 left-0 origin-top-left will-change-transform"
          style={{ width: WORLD_SIZE, height: WORLD_SIZE }}
        >
          {/* Single continuous SVG path + corner anchor nodes */}
          <svg
            width={WORLD_SIZE}
            height={WORLD_SIZE}
            viewBox={`0 0 ${WORLD_SIZE} ${WORLD_SIZE}`}
            className="pointer-events-none absolute inset-0 overflow-visible"
            fill="none"
          >
            <path
              ref={pathRef}
              d={INTRO_PATH_D}
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="square"
              strokeLinejoin="round"
            />
            <circle ref={tipDotRef} r="3" fill="#FFFFFF" cx="260" cy="560" />

            {CORNER_ANCHORS.map((anchor, idx) => (
              <g
                key={idx}
                ref={(el) => {
                  anchorRefs.current[idx] = el;
                }}
                transform={`translate(${anchor.x}, ${anchor.y})`}
                style={{ opacity: 0 }}
              >
                <rect
                  x="-7"
                  y="-7"
                  width="14"
                  height="14"
                  fill="#FFFFFF"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                <rect x="-2.5" y="-2.5" width="5" height="5" fill="#000000" />
              </g>
            ))}
          </svg>

          {/* Word 1: EVERYTHING */}
          <div
            ref={(el) => {
              wordRefs.current[0] = el;
            }}
            className="pointer-events-none absolute select-none"
            style={{ left: 260, top: 430 }}
          >
            <h1 className="font-display text-[110px] leading-none font-black tracking-[-0.05em] text-white uppercase">
              EVERYTHING
            </h1>
          </div>

          {/* Word 2: STARTS */}
          <div
            ref={(el) => {
              wordRefs.current[1] = el;
            }}
            className="pointer-events-none absolute select-none"
            style={{ left: 1120, top: 1010, opacity: 0 }}
          >
            <span className="font-display block text-[116px] leading-none font-black tracking-[-0.05em] text-white uppercase">
              STARTS
            </span>
          </div>

          {/* Word 3: WITH */}
          <div
            ref={(el) => {
              wordRefs.current[2] = el;
            }}
            className="pointer-events-none absolute select-none"
            style={{ left: 1320, top: 1590, opacity: 0 }}
          >
            <span className="font-display block text-[116px] leading-none font-black tracking-[-0.05em] text-white uppercase">
              WITH
            </span>
          </div>

          {/* Word 4: A */}
          <div
            ref={(el) => {
              wordRefs.current[3] = el;
            }}
            className="pointer-events-none absolute select-none"
            style={{ left: 1265, top: 1940, opacity: 0 }}
          >
            <span className="font-display block text-[130px] leading-none font-black tracking-[-0.04em] text-white uppercase">
              A
            </span>
          </div>

          {/* Word 5: LINE (oversized bold/italic) */}
          <div
            ref={(el) => {
              wordRefs.current[4] = el;
            }}
            className="pointer-events-none absolute select-none"
            style={{ left: 1470, top: 2135, opacity: 0 }}
          >
            <div ref={lineWordRef}>
              <span className="font-display block text-[188px] leading-none font-black italic tracking-[-0.06em] text-white uppercase">
                LINE
              </span>
            </div>
          </div>
        </div>

        {/* Hand-off vertical stroke elongating straight downward off the bottom edge into Act 02 */}
        <div
          ref={handoffLineRef}
          className="pointer-events-none absolute top-1/2 left-1/2 h-[55vh] w-[1.5px] origin-top bg-white will-change-transform"
          style={{
            opacity: 0,
            transform: 'translate3d(-50%, 0, 0) scaleY(0)',
          }}
        />
      </div>
    </section>
  );
}
