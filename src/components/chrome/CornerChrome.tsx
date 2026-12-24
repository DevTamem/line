import { useEffect, useRef } from 'react';
import { motion, useScroll, useSpring } from 'motion/react';

interface CornerChromeProps {
  totalActs?: number;
}

export function CornerChrome({ totalActs = 5 }: CornerChromeProps) {
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 34,
    mass: 0.25,
  });

  const counterRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const formattedTotal = String(totalActs).padStart(2, '0');
    let currentAct = 1;

    const updateActFromScroll = () => {
      const sections = document.querySelectorAll<HTMLElement>('section[data-act]');
      if (sections.length === 0) return;

      const midY = window.innerHeight * 0.5;
      let nextAct = 1;

      for (let i = 0; i < sections.length; i++) {
        const rect = sections[i].getBoundingClientRect();
        if (rect.top <= midY && rect.bottom >= midY) {
          nextAct = Number(sections[i].dataset.act) || i + 1;
          break;
        }
        if (rect.top <= midY) {
          nextAct = Number(sections[i].dataset.act) || i + 1;
        }
      }

      if (nextAct !== currentAct && counterRef.current) {
        currentAct = nextAct;
        counterRef.current.textContent = `${String(currentAct).padStart(2, '0')} / ${formattedTotal}`;
      }
    };

    updateActFromScroll();
    const unsubscribe = scrollYProgress.on('change', updateActFromScroll);
    return () => unsubscribe();
  }, [scrollYProgress, totalActs]);

  const formattedTotal = String(totalActs).padStart(2, '0');

  return (
    <>
      {/* Top-left wordmark */}
      <div className="pointer-events-none fixed top-6 left-6 z-40 mix-blend-difference select-none sm:top-8 sm:left-8">
        <span className="font-display text-[11px] font-bold tracking-[0.28em] text-white uppercase">
          LINE
        </span>
      </div>

      {/* Bottom-right hairline progress bar + scene counter */}
      <div className="pointer-events-none fixed right-6 bottom-6 z-40 flex items-center gap-3 mix-blend-difference select-none sm:right-8 sm:bottom-8">
        <div className="relative h-px w-14 overflow-hidden bg-white/25 sm:w-20">
          <motion.div
            className="h-full w-full origin-left bg-white will-change-transform"
            style={{ scaleX: smoothProgress }}
          />
        </div>
        <span
          ref={counterRef}
          className="font-mono text-[10px] tracking-[0.18em] text-white tabular-nums"
        >
          01 / {formattedTotal}
        </span>
      </div>
    </>
  );
}
