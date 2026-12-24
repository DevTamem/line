import { useEffect, useRef } from 'react';
import { useScroll } from 'motion/react';
import { GALLERY_PHOTOS } from '../../data/gallery';
import { clamp, lerp, mapRange } from '../../utils/math';

type CornerKey = 'tl' | 'tr' | 'bl' | 'br';
const ALL_CORNERS: ReadonlyArray<CornerKey> = ['tl', 'tr', 'bl', 'br'];

interface SpringNode {
  id: string;
  ox: number; // current offset x
  oy: number; // current offset y
  vx: number; // velocity x
  vy: number; // velocity y
  dragging: boolean;
  targetX: number;
  targetY: number;
}

interface TetherSpec {
  photoIdx: number;
  corner: CornerKey;
  nodeId: string;
}

const TETHERS: TetherSpec[] = GALLERY_PHOTOS.flatMap((photo, photoIdx) =>
  photo.tetheredCorners.map((corner) => ({
    photoIdx,
    corner,
    nodeId: `${photo.id}-${corner}`,
  }))
);

export function Act04Gallery() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const photoRefs = useRef<Array<HTMLDivElement | null>>([]);
  const splineRefs = useRef<Array<SVGPathElement | null>>([]);
  const nodeElRefs = useRef<Record<string, SVGGElement | null>>({});
  const originNodeRef = useRef<SVGGElement>(null);
  const collapseLineRef = useRef<SVGLineElement>(null);
  const exitWipeRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end end'],
  });

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    if (prefersReducedMotion) return;

    // Build spring state map for origin + every photo corner node
    const springs = new Map<string, SpringNode>();
    const initSpring = (id: string) => {
      springs.set(id, {
        id,
        ox: 0,
        oy: 0,
        vx: 0,
        vy: 0,
        dragging: false,
        targetX: 0,
        targetY: 0,
      });
    };

    initSpring('origin');
    for (const photo of GALLERY_PHOTOS) {
      for (const c of ALL_CORNERS) {
        initSpring(`${photo.id}-${c}`);
      }
    }

    // Active drag tracking (zero React state)
    let activeDragId: string | null = null;
    let dragStartPointerX = 0;
    let dragStartPointerY = 0;
    let dragStartOffsetX = 0;
    let dragStartOffsetY = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (!activeDragId) return;
      const node = springs.get(activeDragId);
      if (!node) return;
      const dx = e.clientX - dragStartPointerX;
      const dy = e.clientY - dragStartPointerY;
      // Soft resistance cap so curves can be stretched dramatically without losing the node
      node.targetX = clamp(dragStartOffsetX + dx, -220, 220);
      node.targetY = clamp(dragStartOffsetY + dy, -220, 220);
    };

    const onPointerUp = () => {
      if (!activeDragId) return;
      const node = springs.get(activeDragId);
      if (node) {
        node.dragging = false;
        node.targetX = 0;
        node.targetY = 0;
      }
      activeDragId = null;
      document.body.style.cursor = '';
    };

    // Attach pointerdown listeners directly to SVG node groups
    const nodeCleanupFns: Array<() => void> = [];
    const bindDraggable = (id: string, el: SVGGElement | null) => {
      if (!el) return;
      const onDown = (e: PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const node = springs.get(id);
        if (!node) return;
        activeDragId = id;
        node.dragging = true;
        dragStartPointerX = e.clientX;
        dragStartPointerY = e.clientY;
        dragStartOffsetX = node.ox;
        dragStartOffsetY = node.oy;
        node.targetX = node.ox;
        node.targetY = node.oy;
        document.body.style.cursor = 'grabbing';
      };
      el.addEventListener('pointerdown', onDown);
      nodeCleanupFns.push(() => el.removeEventListener('pointerdown', onDown));
    };

    bindDraggable('origin', originNodeRef.current);
    for (const [id, el] of Object.entries(nodeElRefs.current)) {
      bindDraggable(id, el);
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });

    let lastTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = clamp((now - lastTime) / 1000, 0.001, 0.05);
      lastTime = now;

      const p = clamp(scrollYProgress.get(), 0, 1);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const isMobile = vw < 640;

      // Update spring physics for all nodes (snappy bounce back on release)
      const stiffness = 240;
      const damping = 16;
      for (const node of springs.values()) {
        if (node.dragging) {
          node.ox = lerp(node.ox, node.targetX, 0.35);
          node.oy = lerp(node.oy, node.targetY, 0.35);
          node.vx = 0;
          node.vy = 0;
        } else {
          const ax = (node.targetX - node.ox) * stiffness - node.vx * damping;
          const ay = (node.targetY - node.oy) * stiffness - node.vy * damping;
          node.vx += ax * dt;
          node.vy += ay * dt;
          node.ox += node.vx * dt;
          node.oy += node.vy * dt;
          if (
            Math.abs(node.ox) < 0.05 &&
            Math.abs(node.oy) < 0.05 &&
            Math.abs(node.vx) < 0.05 &&
            Math.abs(node.vy) < 0.05
          ) {
            node.ox = 0;
            node.oy = 0;
            node.vx = 0;
            node.vy = 0;
          }
        }
      }

      // 1. Scroll parallax travel for the 4 staggered photos (0.00 -> 0.88)
      const travelVh = mapRange(p, 0, 0.9, 0, 255);
      // Taut collapse factor for Act 05 hand-off (0.84 -> 0.96)
      const collapseT = clamp(mapRange(p, 0.84, 0.96, 0, 1), 0, 1);
      const easedCollapse = collapseT * collapseT * (3 - 2 * collapseT);

      const photoRects: Array<{ left: number; top: number; right: number; bottom: number }> = [];

      for (let i = 0; i < GALLERY_PHOTOS.length; i++) {
        const photo = GALLERY_PHOTOS[i];
        const el = photoRefs.current[i];
        if (!el) {
          photoRects.push({ left: 0, top: 0, right: 0, bottom: 0 });
          continue;
        }

        const yVh = photo.baseTopVh - travelVh * photo.speed;
        const leftPct = isMobile
          ? i % 2 === 0
            ? 8
            : 28
          : photo.leftPercent;

        el.style.left = `${leftPct}%`;
        el.style.transform = `translate3d(0, ${yVh.toFixed(2)}vh, 0)`;

        // Read live viewport coordinates after transform for zero-lag spline binding
        const rect = el.getBoundingClientRect();
        photoRects.push({
          left: rect.left,
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom,
        });

        // Position all 4 corner vector anchor nodes on this photo
        const corners: Record<CornerKey, [number, number]> = {
          tl: [rect.left, rect.top],
          tr: [rect.right, rect.top],
          bl: [rect.left, rect.bottom],
          br: [rect.right, rect.bottom],
        };

        for (const c of ALL_CORNERS) {
          const nodeId = `${photo.id}-${c}`;
          const nodeEl = nodeElRefs.current[nodeId];
          const spring = springs.get(nodeId);
          if (!nodeEl || !spring) continue;

          const [bx, by] = corners[c];
          const nx = bx + spring.ox;
          const ny = lerp(by + spring.oy, vh * 0.5, easedCollapse);

          nodeEl.setAttribute('transform', `translate(${nx.toFixed(1)}, ${ny.toFixed(1)})`);
          // Fade out corner nodes once collapsed into the horizontal line
          const visible = ny > -60 && ny < vh + 60 && easedCollapse < 0.92;
          nodeEl.style.opacity = visible
            ? (1 - easedCollapse).toFixed(3)
            : '0';
        }
      }

      // 2. Primary origin anchor node (drifts subtly near center-top / center)
      const originSpring = springs.get('origin')!;
      const originBaseX = vw * 0.5;
      const originBaseY = lerp(vh * 0.16, vh * 0.5, clamp(mapRange(p, 0, 0.85, 0, 1), 0, 1));
      const ox = originBaseX + originSpring.ox;
      const oy = lerp(originBaseY + originSpring.oy, vh * 0.5, easedCollapse);

      if (originNodeRef.current) {
        originNodeRef.current.setAttribute(
          'transform',
          `translate(${ox.toFixed(1)}, ${oy.toFixed(1)})`
        );
        originNodeRef.current.style.opacity = (1 - easedCollapse).toFixed(3);
      }

      // 3. Update live-bound cubic Bezier splines fanning from origin -> corner nodes
      for (let i = 0; i < TETHERS.length; i++) {
        const pathEl = splineRefs.current[i];
        if (!pathEl) continue;

        const { photoIdx, corner, nodeId } = TETHERS[i];
        const rect = photoRects[photoIdx];
        const spring = springs.get(nodeId);
        if (!rect || !spring) continue;

        let tx = corner === 'tl' || corner === 'bl' ? rect.left : rect.right;
        let ty = corner === 'tl' || corner === 'tr' ? rect.top : rect.bottom;
        tx += spring.ox;
        ty += spring.oy;

        // Collapse endpoints cleanly toward horizontal center line at exit
        const endX = lerp(tx, corner === 'tl' || corner === 'bl' ? 0 : vw, easedCollapse);
        const endY = lerp(ty, vh * 0.5, easedCollapse);

        // Sweeping cubic Bezier control points that flatten tautly as collapseT -> 1
        const dx = endX - ox;
        const dy = endY - oy;
        const curveSpread = (1 - easedCollapse) * 0.45;
        const c1x = ox + dx * 0.18;
        const c1y = oy + dy * (0.55 + curveSpread * 0.35);
        const c2x = endX - dx * 0.22;
        const c2y = endY - dy * (0.45 - curveSpread * 0.2);

        pathEl.setAttribute(
          'd',
          `M ${ox.toFixed(1)},${oy.toFixed(1)} C ${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${endX.toFixed(1)},${endY.toFixed(1)}`
        );

        // Fade splines smoothly only when completely off-screen or fully collapsed into the exit line
        const onScreen = ty > -vh * 0.45 && ty < vh * 1.45;
        const alpha = onScreen ? clamp(1 - easedCollapse * 0.85, 0.15, 1) : 0;
        pathEl.style.opacity = alpha.toFixed(3);
      }

      // 4. Taut single horizontal black line as curves collapse (0.86 -> 0.96)
      if (collapseLineRef.current) {
        const lineOpacity = clamp(mapRange(p, 0.86, 0.94, 0, 1), 0, 1);
        collapseLineRef.current.setAttribute('y1', `${(vh * 0.5).toFixed(1)}`);
        collapseLineRef.current.setAttribute('y2', `${(vh * 0.5).toFixed(1)}`);
        collapseLineRef.current.setAttribute('x2', `${vw}`);
        collapseLineRef.current.style.opacity = lineOpacity.toFixed(3);
      }

      // 5. Smooth black exit wipe into Act 05 (0.88 -> 1.00), paired with blur.webp's black bottom
      if (exitWipeRef.current) {
        const wipeT = clamp(mapRange(p, 0.88, 1.0, 0, 1), 0, 1);
        const easedWipe = wipeT * wipeT * (3 - 2 * wipeT);
        exitWipeRef.current.style.transform = `translate3d(0, ${lerp(100, 0, easedWipe).toFixed(2)}%, 0)`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      for (const cleanup of nodeCleanupFns) cleanup();
      document.body.style.cursor = '';
    };
  }, [scrollYProgress]);

  return (
    <section
      ref={sectionRef}
      data-act="4"
      className="relative h-[450vh] w-full bg-white text-black"
    >
      {/* Reduced-motion fallback */}
      <div className="hidden flex-col items-center gap-20 bg-white px-6 py-24 motion-reduce:flex">
        {GALLERY_PHOTOS.map((photo) => (
          <div key={photo.id} className={`${photo.widthClass} ${photo.aspectClass} overflow-hidden`}>
            <img
              src={photo.src}
              alt={photo.alt}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          </div>
        ))}
      </div>

      {/* Sticky Interactive Tethered Gallery Stage */}
      <div
        ref={stageRef}
        className="sticky top-0 h-screen w-full overflow-hidden bg-white motion-reduce:hidden"
      >
        {/* 4 Staggered Monochrome Photos (zero borders — white edges bleed seamlessly into #FFFFFF) */}
        {GALLERY_PHOTOS.map((photo, idx) => (
          <div
            key={photo.id}
            ref={(el) => {
              photoRefs.current[idx] = el;
            }}
            className={`pointer-events-none absolute top-0 overflow-hidden will-change-transform select-none ${photo.widthClass} ${photo.aspectClass}`}
            style={{ left: `${photo.leftPercent}%` }}
          >
            <img
              src={photo.src}
              alt={photo.alt}
              className="h-full w-full object-cover"
              decoding="async"
            />
          </div>
        ))}

        {/* Fullscreen Live-Bound Bezier Spline & Draggable Vector Anchor Overlay */}
        <svg
          className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
          fill="none"
        >
          {/* Razor-thin black cubic Bezier splines */}
          {TETHERS.map((tether, idx) => (
            <path
              key={`${tether.nodeId}-${idx}`}
              ref={(el) => {
                splineRefs.current[idx] = el;
              }}
              stroke="#000000"
              strokeWidth="1"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              style={{ opacity: 0 }}
            />
          ))}

          {/* Collapsed horizontal black hairline at exit */}
          <line
            ref={collapseLineRef}
            x1="0"
            y1="0"
            x2="0"
            y2="0"
            stroke="#000000"
            strokeWidth="1.25"
            style={{ opacity: 0 }}
          />

          {/* Photo corner square vector anchor nodes (draggable with spring physics) */}
          {GALLERY_PHOTOS.flatMap((photo) =>
            ALL_CORNERS.map((corner) => {
              const nodeId = `${photo.id}-${corner}`;
              return (
                <g
                  key={nodeId}
                  ref={(el) => {
                    nodeElRefs.current[nodeId] = el;
                  }}
                  className="pointer-events-auto cursor-grab touch-none active:cursor-grabbing"
                  style={{ opacity: 0 }}
                >
                  {/* Generous invisible hit area for effortless grabbing */}
                  <rect x="-14" y="-14" width="28" height="28" fill="transparent" />
                  {/* Crisp tiny square vector anchor: white fill, 1px black border, black center dot */}
                  <rect
                    x="-5"
                    y="-5"
                    width="10"
                    height="10"
                    fill="#FFFFFF"
                    stroke="#000000"
                    strokeWidth="1"
                  />
                  <rect x="-1.5" y="-1.5" width="3" height="3" fill="#000000" />
                </g>
              );
            })
          )}

          {/* Primary origin anchor node */}
          <g
            ref={originNodeRef}
            className="pointer-events-auto cursor-grab touch-none active:cursor-grabbing"
          >
            <rect x="-18" y="-18" width="36" height="36" fill="transparent" />
            <rect
              x="-6"
              y="-6"
              width="12"
              height="12"
              fill="#FFFFFF"
              stroke="#000000"
              strokeWidth="1.25"
            />
            <rect x="-2" y="-2" width="4" height="4" fill="#000000" />
          </g>
        </svg>

        {/* Smooth black wipe transitioning back to pitch black #000000 for Act 05 */}
        <div
          ref={exitWipeRef}
          className="pointer-events-none absolute inset-0 z-30 bg-black will-change-transform"
          style={{ transform: 'translate3d(0, 100%, 0)' }}
        />
      </div>
    </section>
  );
}
