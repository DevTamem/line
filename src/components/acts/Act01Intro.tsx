import { useEffect, useRef } from 'react';
import { useScroll } from 'motion/react';
import { clamp, lerp, mapRange } from '../../utils/math';

const WORLD_SIZE = 3200;

const LINE_WORD_LEFT = 2140;
const LINE_WORD_TOP = 2175;
// Optical cap-height midpoint of 188px upright Inter Black `L` (2175 + 93 = 2268)
const LINE_MID_Y = 2268;
// Plugs flush into the solid white left stem of `L` (behind z-10 text, zero gap)
const LINE_PLUG_X = LINE_WORD_LEFT + 20;

function buildIntroPath(midY: number, plugX: number): string {
  return [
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
    `L 1200,${(midY - 60).toFixed(1)}`,
    `Q 1200,${midY.toFixed(1)} 1260,${midY.toFixed(1)}`,
    `L ${plugX.toFixed(1)},${midY.toFixed(1)}`,
  ].join(' ');
}

const INTRO_PATH_D = buildIntroPath(LINE_MID_Y, LINE_PLUG_X);

interface CornerAnchor {
  x: number;
  y: number;
  t: number;
}

const CORNER_ANCHORS: CornerAnchor[] = [
  { x: 1040, y: 560, t: 0.17 },
  { x: 1040, y: 1140, t: 0.30 },
  { x: 1900, y: 1140, t: 0.47 },
  { x: 1900, y: 1720, t: 0.59 },
  { x: 1200, y: 1720, t: 0.72 },
  { x: 1200, y: LINE_MID_Y, t: 0.83 },
];

export function Act01Intro() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const tipDotRef = useRef<SVGCircleElement>(null);
  const anchorRefs = useRef<Array<SVGGElement | null>>([]);
  const wordRefs = useRef<Array<HTMLDivElement | null>>([]);
  const lineWordRef = useRef<HTMLDivElement>(null);
  const lineLitRef = useRef<HTMLSpanElement>(null);
  const letterLRef = useRef<HTMLSpanElement>(null);
  const letterIRef = useRef<HTMLSpanElement>(null);
  const dropLineRef = useRef<SVGLineElement>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end end'],
  });

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    if (prefersReducedMotion) return;

    const stageEl = stageRef.current;
    const pathEl = pathRef.current;
    const worldEl = worldRef.current;
    if (!stageEl || !pathEl || !worldEl) return;

    let totalLength = pathEl.getTotalLength();
    pathEl.style.strokeDasharray = `${totalLength}`;
    pathEl.style.strokeDashoffset = `${totalLength}`;

    // Exact unscaled world coordinates of `I` stem center and drop start Y
    let iCenterX = LINE_WORD_LEFT + 135;
    let iStemStartY = LINE_WORD_TOP + 150;
    let currentScale = 1;

    const measureLetters = () => {
      const worldRect = worldEl.getBoundingClientRect();
      const safeScale = Math.max(currentScale, 0.1);

      const lEl = letterLRef.current;
      if (lEl) {
        const lRect = lEl.getBoundingClientRect();
        // Divide out active world scale to recover exact unscaled world coordinates
        const lLeftWorld = (lRect.left - worldRect.left) / safeScale;
        const lTopWorld = (lRect.top - worldRect.top) / safeScale;
        const lWidthWorld = lRect.width / safeScale;
        const lHeightWorld = lRect.height / safeScale;

        const opticalMidY = lTopWorld + lHeightWorld * 0.49;
        const plugX = lLeftWorld + Math.max(18, lWidthWorld * 0.18);
        pathEl.setAttribute('d', buildIntroPath(opticalMidY, plugX));
        totalLength = pathEl.getTotalLength();
        pathEl.style.strokeDasharray = `${totalLength}`;

        const lastCornerEl = anchorRefs.current[CORNER_ANCHORS.length - 1];
        if (lastCornerEl) {
          lastCornerEl.setAttribute(
            'transform',
            `translate(1200, ${opticalMidY.toFixed(1)})`
          );
        }
      }

      const iEl = letterIRef.current;
      if (iEl) {
        const iRect = iEl.getBoundingClientRect();
        // Exact unscaled world center of the `I` stem
        iCenterX = (iRect.left + iRect.width * 0.5 - worldRect.left) / safeScale;
        const iTopWorld = (iRect.top - worldRect.top) / safeScale;
        const iHeightWorld = iRect.height / safeScale;
        iStemStartY = iTopWorld + iHeightWorld * 0.78;

        if (dropLineRef.current) {
          dropLineRef.current.setAttribute('x1', iCenterX.toFixed(2));
          dropLineRef.current.setAttribute('x2', iCenterX.toFixed(2));
          dropLineRef.current.setAttribute('y1', iStemStartY.toFixed(2));
        }
      }
    };

    const startPt = pathEl.getPointAtLength(0);
    let camX = startPt.x;
    let camY = startPt.y - 30;
    let camScale = clamp(stageEl.clientWidth / 1080, 0.42, 1.0);
    currentScale = camScale;

    // Apply initial transform before first measurement so worldRect matches currentScale
    const initTx = stageEl.clientWidth * 0.5 - camX * camScale;
    const initTy = stageEl.clientHeight * 0.5 - camY * camScale;
    worldEl.style.transform = `translate3d(${initTx.toFixed(2)}px, ${initTy.toFixed(2)}px, 0) scale(${camScale.toFixed(4)})`;

    measureLetters();
    if (document.fonts?.ready) {
      document.fonts.ready.then(measureLetters);
    }

    const resizeObserver = new ResizeObserver(() => {
      measureLetters();
    });
    resizeObserver.observe(stageEl);

    let rafId = 0;

    const tick = () => {
      const progress = clamp(scrollYProgress.get(), 0, 1);

      // Use stageEl.clientWidth / clientHeight (excludes OS scrollbar width so 50% matches w-full)
      const stageW = stageEl.clientWidth;
      const stageH = stageEl.clientHeight;

      // Incoming line reaches the left stem of `L` right at 0.84, handing straight off to the `I` drop
      const drawProgress = clamp(mapRange(progress, 0, 0.84, 0, 1), 0, 1);
      const currentLen = drawProgress * totalLength;
      const tip = pathEl.getPointAtLength(currentLen);

      pathEl.style.strokeDashoffset = `${totalLength - currentLen}`;

      if (tipDotRef.current) {
        tipDotRef.current.setAttribute('cx', `${tip.x}`);
        tipDotRef.current.setAttribute('cy', `${tip.y}`);
        const dotAlpha = clamp(mapRange(progress, 0.81, 0.84, 1, 0), 0, 1);
        tipDotRef.current.style.opacity = dotAlpha.toFixed(3);
      }

      // Subtle micro-zoom curve across travel segments, settling to 1.0 before hand-off
      let targetZoom = 1;
      if (progress < 0.24) {
        targetZoom = mapRange(progress, 0, 0.24, 1.0, 1.05);
      } else if (progress < 0.50) {
        targetZoom = mapRange(progress, 0.24, 0.50, 1.05, 0.97);
      } else if (progress < 0.70) {
        targetZoom = mapRange(progress, 0.50, 0.70, 0.97, 1.04);
      } else if (progress < 0.84) {
        targetZoom = mapRange(progress, 0.70, 0.84, 1.04, 0.96);
      } else {
        targetZoom = mapRange(progress, 0.84, 0.92, 0.96, 1.0);
      }

      const responsiveScale = clamp(stageW / 1080, 0.42, 1.0);
      const desiredScale = responsiveScale * targetZoom;

      // Camera tracks tip, then centers squarely on the exact measured `I` stem of LINE
      let targetX = tip.x;
      let targetY = tip.y - 28;
      if (progress > 0.72) {
        const settleT = clamp(mapRange(progress, 0.72, 0.83, 0, 1), 0, 1);
        const easedSettle = settleT * settleT * (3 - 2 * settleT);
        targetX = lerp(tip.x, iCenterX, easedSettle);
        targetY = lerp(tip.y - 28, LINE_WORD_TOP + 92, easedSettle);
      }

      // Kill all residual X lag over 0.85 -> 0.95 so drop line lands at exact stageW / 2
      if (progress >= 0.95) {
        camX = iCenterX;
        camScale = desiredScale;
      } else {
        const lockT = clamp(mapRange(progress, 0.85, 0.95, 0, 1), 0, 1);
        const xLag = lerp(0.11, 1.0, lockT * lockT);
        camX = lerp(camX, targetX, xLag);
        camScale = lerp(camScale, desiredScale, lerp(0.12, 1.0, lockT * lockT));
      }

      camY = lerp(camY, targetY, 0.14);
      currentScale = camScale;

      const tx = stageW * 0.5 - camX * camScale;
      const ty = stageH * 0.5 - camY * camScale;

      worldEl.style.transform = `translate3d(${tx.toFixed(3)}px, ${ty.toFixed(3)}px, 0) scale(${camScale.toFixed(5)})`;

      // Flash crisp vector anchor squares at each 90° corner
      for (let i = 0; i < CORNER_ANCHORS.length; i++) {
        const node = anchorRefs.current[i];
        if (!node) continue;
        const dist = Math.abs(drawProgress - CORNER_ANCHORS[i].t);
        const flash = dist < 0.065 ? 1 - dist / 0.065 : 0;
        node.style.opacity = flash > 0.02 ? flash.toFixed(3) : '0';
      }

      // Circuit Ignition: sweep lit LINE overlay left-to-right the moment incoming line hits `L` (0.84 -> 0.90)
      const igniteRaw = clamp(mapRange(progress, 0.84, 0.90, 0, 1), 0, 1);
      const igniteT = 1 - Math.pow(1 - igniteRaw, 3); // crisp easeOutCubic

      if (lineLitRef.current) {
        const rightInset = ((1 - igniteT) * 100).toFixed(2);
        lineLitRef.current.style.clipPath = `inset(0% ${rightInset}% 0% 0%)`;
      }

      // Gently dim surrounding setup words once LINE ignites so nothing competes with the lit wordmark
      const setupDimScale = lerp(1, 0.36, igniteT);

      // Progressive crisp opacity entrance for each word
      const wordWindows: ReadonlyArray<[number, number]> = [
        [0.0, 0.04], // EVERYTHING
        [0.20, 0.30], // STARTS
        [0.44, 0.54], // WITH
        [0.62, 0.70], // A
        [0.74, 0.81], // LINE
      ];

      for (let i = 0; i < wordWindows.length; i++) {
        const el = wordRefs.current[i];
        if (!el) continue;
        const [start, end] = wordWindows[i];
        const baseAlpha = i === 0 ? 1 : clamp(mapRange(progress, start, end, 0, 1), 0, 1);
        const finalAlpha = i < 4 ? baseAlpha * setupDimScale : baseAlpha;
        el.style.opacity = finalAlpha.toFixed(3);
      }

      if (lineWordRef.current) {
        lineWordRef.current.style.opacity = '1';
      }

      // Single uninterrupted SVG vertical drop line fires right as the ignition surge passes the `I` stem (0.855 -> 1.00)
      const dropT = clamp(mapRange(progress, 0.855, 1.0, 0, 1), 0, 1);
      if (dropLineRef.current) {
        if (dropT <= 0.001) {
          dropLineRef.current.style.opacity = '0';
          dropLineRef.current.setAttribute('y2', iStemStartY.toFixed(2));
        } else {
          // Extend well past viewport bottom (clipped cleanly by overflow-hidden)
          const maxDropWorld = (stageH / Math.max(camScale, 0.3)) * 1.4;
          const y2 = iStemStartY + maxDropWorld * dropT;
          dropLineRef.current.style.opacity = '1';
          dropLineRef.current.setAttribute('x1', iCenterX.toFixed(2));
          dropLineRef.current.setAttribute('x2', iCenterX.toFixed(2));
          dropLineRef.current.setAttribute('y1', iStemStartY.toFixed(2));
          dropLineRef.current.setAttribute('y2', y2.toFixed(2));
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
    };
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
        <p className="font-display text-6xl font-black tracking-[-0.05em] text-white uppercase sm:text-9xl">
          LINE
        </p>
      </div>

      {/* Interactive 2D Camera-Rig Stage */}
      <div
        ref={stageRef}
        className="sticky top-0 h-screen w-full overflow-hidden bg-black motion-reduce:hidden"
      >
        <div
          ref={worldRef}
          className="absolute top-0 left-0 origin-top-left will-change-transform"
          style={{ width: WORLD_SIZE, height: WORLD_SIZE }}
        >
          {/* Single continuous SVG path, corner anchors, and uninterrupted `I` drop line */}
          <svg
            width={WORLD_SIZE}
            height={WORLD_SIZE}
            viewBox={`0 0 ${WORLD_SIZE} ${WORLD_SIZE}`}
            className="pointer-events-none absolute inset-0 z-0 overflow-visible"
            fill="none"
            shapeRendering="geometricPrecision"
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

            {/* Single uninterrupted vertical drop line matching Act02Eye's exact 1.5px non-scaling stroke */}
            <line
              ref={dropLineRef}
              x1={LINE_WORD_LEFT + 135}
              y1={LINE_WORD_TOP + 150}
              x2={LINE_WORD_LEFT + 135}
              y2={LINE_WORD_TOP + 150}
              stroke="#FFFFFF"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
              shapeRendering="geometricPrecision"
              style={{ opacity: 0 }}
            />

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

          {/* Word 5: LINE (upright, stark #FFFFFF, z-10 above SVG so incoming line tucks cleanly into `L`) */}
          <div
            ref={(el) => {
              wordRefs.current[4] = el;
            }}
            className="pointer-events-none absolute z-10 select-none"
            style={{ left: LINE_WORD_LEFT, top: LINE_WORD_TOP, opacity: 0 }}
          >
            <div ref={lineWordRef} className="relative">
              {/* Base dim layer in normal flow (protects exact letterLRef & letterIRef measurements) */}
              <span className="font-display block text-[188px] leading-none font-black tracking-[-0.05em] text-white/12 uppercase">
                <span ref={letterLRef} className="inline-block tracking-normal -mr-[0.05em]">
                  L
                </span>
                <span ref={letterIRef} className="inline-block tracking-normal -mr-[0.05em]">
                  I
                </span>
                NE
              </span>

              {/* Lit pure-white overlay with identical metrics, wiped left-to-right on contact */}
              <span
                ref={lineLitRef}
                aria-hidden="true"
                className="font-display pointer-events-none absolute inset-0 block text-[188px] leading-none font-black tracking-[-0.05em] text-white uppercase select-none"
                style={{ clipPath: 'inset(0% 100% 0% 0%)' }}
              >
                <span className="inline-block tracking-normal -mr-[0.05em]">
                  L
                </span>
                <span className="inline-block tracking-normal -mr-[0.05em]">
                  I
                </span>
                NE
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
