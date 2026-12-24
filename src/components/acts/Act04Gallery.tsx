import { useEffect, useRef } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';
import { clamp, lerp, mapRange } from '../../utils/math';

const STRING_COUNT = 25;
const MAX_PULL_PX = 64;
const GRAB_RADIUS_PX = 16;

interface StringState {
  dispY: number; // quadratic Bezier control point Y offset (2x visual midpoint displacement)
  velY: number; // px/sec
  cx: number; // horizontal pluck control point X
  grabbed: boolean;
  stiffness: number;
  damping: number;
}

const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export function Act04Gallery() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end end'],
  });

  // Reduced-motion fade into pitch black for Act 05
  const rmBlackOpacity = useTransform(scrollYProgress, [0.88, 0.98], [0, 1]);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    if (prefersReducedMotion) return;

    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let isVisible = false;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    // Initialize 25 strings with graduated stiffness & damping (top tighter/faster, bottom looser/slower)
    const strings: StringState[] = Array.from({ length: STRING_COUNT }, (_, i) => {
      const ratio = i / (STRING_COUNT - 1);
      return {
        dispY: 0,
        velY: 0,
        cx: width * 0.5,
        grabbed: false,
        stiffness: lerp(440, 230, ratio),
        damping: lerp(6.2, 4.1, ratio),
      };
    });

    // Pointer / touch tracking (zero React state; passive touch listeners never hijack scrolling)
    const pointer = {
      x: width * 0.5,
      y: -9999,
      prevY: -9999,
      vy: 0,
      lastTime: performance.now(),
      active: false,
      movedThisFrame: false,
    };

    const updatePointer = (clientX: number, clientY: number) => {
      if (!isVisible) return;
      const now = performance.now();
      const dtSec = Math.max((now - pointer.lastTime) / 1000, 0.004);
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;

      if (!pointer.active) {
        pointer.prevY = y;
        pointer.vy = 0;
      } else {
        pointer.prevY = pointer.y;
        const instantVy = (y - pointer.y) / dtSec;
        pointer.vy = lerp(pointer.vy, clamp(instantVy, -3200, 3200), 0.55);
      }

      pointer.x = x;
      pointer.y = y;
      pointer.lastTime = now;
      pointer.active = true;
      pointer.movedThisFrame = true;
    };

    const releaseAllGrabbed = () => {
      pointer.active = false;
      pointer.y = -9999;
      pointer.prevY = -9999;
      pointer.vy = 0;
      for (let i = 0; i < STRING_COUNT; i++) {
        strings[i].grabbed = false;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return; // handled by passive touchmove
      updatePointer(e.clientX, e.clientY);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 0) return;
      const t = e.touches[0];
      pointer.active = false;
      updatePointer(t.clientX, t.clientY);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 0) return;
      const t = e.touches[0];
      updatePointer(t.clientX, t.clientY);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', releaseAllGrabbed, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', releaseAllGrabbed, { passive: true });
    window.addEventListener('touchcancel', releaseAllGrabbed, { passive: true });

    // One-time gentle affordance strum right after strings finish unfolding (~0.26)
    let introPluckTriggered = false;
    let introPluckStart = -1;
    let introPluckNextIdx = 0;

    let prevScrollP = scrollYProgress.get();
    let lastFrameTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      if (!isVisible) {
        rafId = 0;
        return;
      }

      const dt = clamp((now - lastFrameTime) / 1000, 0.001, 0.033);
      lastFrameTime = now;

      const p = clamp(scrollYProgress.get(), 0, 1);
      const scrollDelta = p - prevScrollP;
      prevScrollP = p;

      // Reset intro affordance if user scrolls back above Act 04's unfold
      if (p < 0.1) {
        introPluckTriggered = false;
        introPluckStart = -1;
        introPluckNextIdx = 0;
      }

      // Trigger subtle cascading center pluck once when entering the playable hold
      if (!introPluckTriggered && p >= 0.26 && p < 0.72) {
        introPluckTriggered = true;
        introPluckStart = now;
        introPluckNextIdx = 0;
      }

      if (introPluckStart >= 0 && introPluckNextIdx < STRING_COUNT) {
        const elapsedMs = now - introPluckStart;
        // Gentle harp-like ripple over ~260ms
        const targetIdx = Math.min(
          STRING_COUNT - 1,
          Math.floor((elapsedMs / 260) * STRING_COUNT)
        );
        while (introPluckNextIdx <= targetIdx) {
          const s = strings[introPluckNextIdx];
          s.cx = width * 0.5;
          s.velY += 260;
          introPluckNextIdx++;
        }
      }

      // Compute timeline factors
      // 0.00 - 0.08: Single center black thread draws symmetrically outward
      const threadT = easeOutCubic(clamp(mapRange(p, 0.0, 0.08, 0, 1), 0, 1));
      // 0.08 - 0.26: Unfold from center (50%) to 12%..88%
      const unfoldT = easeOutCubic(clamp(mapRange(p, 0.08, 0.26, 0, 1), 0, 1));
      // 0.78 - 0.90: Collapse back to center (50%)
      const collapseT = easeInOutCubic(clamp(mapRange(p, 0.78, 0.90, 0, 1), 0, 1));
      // 0.90 - 0.97: Expand center black line vertically from 1.5px -> 100vh
      const exitT = easeInOutCubic(clamp(mapRange(p, 0.90, 0.97, 0, 1), 0, 1));

      const spread = unfoldT * (1 - collapseT);
      const isPlayable = p >= 0.25 && p < 0.78;
      const isCollapsing = p >= 0.78;

      const topY = height * 0.12;
      const bottomY = height * 0.88;
      const midY = height * 0.5;

      // Restrained scroll-velocity ripple during playable hold
      const scrollNudge =
        isPlayable && Math.abs(scrollDelta) > 0.0004
          ? clamp(scrollDelta * 1400, -18, 18)
          : 0;

      // Clear stark #FFFFFF canvas
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      if (p >= 0.90) {
        // 0.90 - 1.00: Single center black line expands vertically into solid #000000
        const barH = lerp(1.5, height + 2, exitT);
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, midY - barH * 0.5, width, barH);
        ctx.restore();
        pointer.movedThisFrame = false;
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      if (p < 0.08) {
        // 0.00 - 0.08: Single crisp black thread drawing outward from horizontal center
        const halfW = width * 0.5 * threadT;
        if (halfW > 0.5) {
          ctx.beginPath();
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 1.25;
          ctx.moveTo(width * 0.5 - halfW, midY);
          ctx.lineTo(width * 0.5 + halfW, midY);
          ctx.stroke();
        }
        ctx.restore();
        pointer.movedThisFrame = false;
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      // Update & draw all 25 strings
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.15;
      ctx.lineCap = 'butt';

      const clampedPointerX = clamp(pointer.x, width * 0.1, width * 0.9);

      for (let i = 0; i < STRING_COUNT; i++) {
        const s = strings[i];
        const targetRestY = lerp(topY, bottomY, i / (STRING_COUNT - 1));
        const restY = lerp(midY, targetRestY, spread);

        if (isPlayable && pointer.active && pointer.movedThisFrame) {
          const dy = pointer.y - restY;
          const prevDy = pointer.prevY - restY;
          const crossed = (prevDy <= 0 && dy >= 0) || (prevDy >= 0 && dy <= 0);
          const absDy = Math.abs(dy);

          if (s.grabbed) {
            if (absDy > MAX_PULL_PX) {
              // Release past max pull threshold with velocity impulse
              s.grabbed = false;
              s.velY += clamp(pointer.vy * 0.28, -520, 520);
            } else {
              // Pull smoothly toward pointer (2x factor so curve midpoint meets cursor)
              s.dispY = lerp(s.dispY, dy * 2, 0.45);
              s.cx = lerp(s.cx, clampedPointerX, 0.45);
              s.velY = 0;
            }
          } else if (crossed && Math.abs(pointer.y - pointer.prevY) > 14) {
            // Fast sweep across the string -> immediate crisp pluck
            s.cx = clampedPointerX;
            s.velY += clamp(pointer.vy * 0.42, -1250, 1250);
          } else if (absDy <= GRAB_RADIUS_PX) {
            // Enter grab zone
            s.grabbed = true;
            s.cx = clampedPointerX;
            s.dispY = lerp(s.dispY, dy * 2, 0.45);
            s.velY = 0;
          }
        } else if (!isPlayable && s.grabbed) {
          s.grabbed = false;
        }

        if (!s.grabbed) {
          if (scrollNudge !== 0) {
            // Subtle phase-shifted wave response to brisk scrolling
            const phase = Math.sin(i * 0.45 + p * 18);
            s.velY += scrollNudge * (0.65 + 0.35 * phase);
          }

          // Damped harmonic oscillator integration (framerate-independent via clamped dt)
          const extraDamping = isCollapsing ? lerp(0, 18, collapseT) : 0;
          const force = -s.stiffness * s.dispY - (s.damping + extraDamping) * s.velY;
          s.velY += force * dt;
          s.dispY += s.velY * dt;

          // Progressively clamp vibrations to zero as strings converge into one line
          if (isCollapsing) {
            const settleScale = Math.pow(1 - collapseT, 1.5);
            s.dispY *= settleScale;
            s.velY *= settleScale;
          }

          // Gently ease horizontal pluck point back toward center
          s.cx = lerp(s.cx, width * 0.5, 1 - Math.exp(-3.5 * dt));

          // Zero out micro-residuals when at rest
          if (Math.abs(s.dispY) < 0.05 && Math.abs(s.velY) < 0.5) {
            s.dispY = 0;
            s.velY = 0;
          }
        }

        // Draw quadratic Bezier string edge-to-edge
        ctx.beginPath();
        ctx.moveTo(0, restY);
        ctx.quadraticCurveTo(s.cx, restY + s.dispY, width, restY);
        ctx.stroke();
      }

      ctx.restore();
      pointer.movedThisFrame = false;
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (rafId !== 0) return;
      lastFrameTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      releaseAllGrabbed();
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
          }
        }
      },
      { rootMargin: '100px 0px 100px 0px', threshold: 0 }
    );

    observer.observe(section);

    return () => {
      isVisible = false;
      observer.disconnect();
      stopLoop();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', releaseAllGrabbed);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', releaseAllGrabbed);
      window.removeEventListener('touchcancel', releaseAllGrabbed);
    };
  }, [scrollYProgress]);

  return (
    <section
      ref={sectionRef}
      data-act="4"
      className="relative h-[380vh] w-full bg-white"
    >
      {/* Reduced-motion fallback: 25 crisp static lines + clean fade to #000000 */}
      <div className="sticky top-0 hidden h-screen w-full overflow-hidden bg-white motion-reduce:block">
        <div className="flex h-full w-full flex-col justify-between py-[12vh]">
          {Array.from({ length: STRING_COUNT }, (_, i) => (
            <div key={i} className="h-px w-full bg-black" />
          ))}
        </div>
        <motion.div
          style={{ opacity: rmBlackOpacity }}
          className="pointer-events-none absolute inset-0 bg-black"
        />
      </div>

      {/* Interactive HTML5 Canvas Pluckable Strings Stage */}
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-white motion-reduce:hidden">
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>
    </section>
  );
}
