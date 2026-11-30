import React, { useEffect, useRef } from 'react';

const INTERACTIVE_SELECTOR =
  'button, a, [role="button"], select, input[type="submit"], input[type="button"], .crystal-hover';

/**
 * WaterCursorHalo
 * Renders a lightweight, zero-rerender frosted crystal droplet halo around desktop pointers
 * that cushions and swells smoothly when hovering interactive elements.
 */
export const WaterCursorHalo: React.FC = () => {
  const haloRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const finePointer = window.matchMedia?.('(pointer: fine)').matches;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!finePointer || reducedMotion) return;

    const el = haloRef.current;
    if (!el) return;

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;
    let targetScale = 1;
    let currentScale = 1;
    let visible = false;
    let pressed = false;
    let hovering = false;
    let rafId = 0;

    const updateHaloState = () => {
      if (pressed) {
        targetScale = hovering ? 1.18 : 0.78;
      } else if (hovering) {
        targetScale = 1.58;
      } else {
        targetScale = 1;
      }
      el.dataset.hovering = hovering ? 'true' : 'false';
      el.dataset.pressed = pressed ? 'true' : 'false';
    };

    let idleTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleIdleFade = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        visible = false;
        el.style.opacity = '0';
      }, 900);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        visible = false;
        el.style.opacity = '0';
        return;
      }
      targetX = e.clientX;
      targetY = e.clientY;
      if (!visible) {
        currentX = targetX;
        currentY = targetY;
        visible = true;
        el.style.opacity = '1';
      }
      scheduleIdleFade();
      const target = e.target as Element | null;
      const nextHover = Boolean(target?.closest?.(INTERACTIVE_SELECTOR));
      if (nextHover !== hovering) {
        hovering = nextHover;
        updateHaloState();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        visible = false;
        el.style.opacity = '0';
        return;
      }
      pressed = true;
      updateHaloState();
      scheduleIdleFade();
    };

    const onPointerUp = () => {
      pressed = false;
      updateHaloState();
    };

    const onPointerLeave = () => {
      if (idleTimer) clearTimeout(idleTimer);
      visible = false;
      el.style.opacity = '0';
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.24;
      currentY += (targetY - currentY) * 0.24;
      currentScale += (targetScale - currentScale) * 0.2;
      el.style.transform = `translate3d(${currentX - 15}px, ${currentY - 15}px, 0) scale(${currentScale.toFixed(3)})`;
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (idleTimer) clearTimeout(idleTimer);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('mouseleave', onPointerLeave);
    };
  }, []);

  return (
    <div
      ref={haloRef}
      aria-hidden="true"
      className="no-print pointer-events-none fixed left-0 top-0 z-[9999] h-[28px] w-[28px] rounded-full opacity-0 transition-opacity duration-200
        border border-[#5E72E4]/40 dark:border-[#8294F2]/50 bg-radial from-transparent via-[#5E72E4]/10 to-[#324CDD]/14
        shadow-[0_0_12px_rgba(94,114,228,0.18),inset_0_1px_2px_rgba(255,255,255,0.65)]
        data-[hovering=true]:border-[#5E72E4]/70 dark:data-[hovering=true]:border-[#A6B4F7]/80 data-[hovering=true]:via-[#5E72E4]/15 data-[hovering=true]:to-[#324CDD]/20
        data-[pressed=true]:border-[#324CDD]/80"
    />
  );
};
