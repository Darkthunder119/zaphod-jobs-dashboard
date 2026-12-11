"use client";

import { useRef, useEffect } from "react";

interface Particle {
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  size: number;
  baseSize: number;
  opacity: number;
  targetOpacity: number;
  vx: number;
  vy: number;
  col: number;
  row: number;
}

interface ParticleGridProps {
  className?: string;
  isDark: boolean;
  mouseRadius?: number;
  particleSpacing?: number;
}

export function ParticleGrid({
  className = "",
  isDark,
  mouseRadius = 200,
  particleSpacing = 35,
}: ParticleGridProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const gridDimsRef = useRef({ cols: 0, rows: 0 });
  const mouseRef = useRef({ x: -9999, y: -9999 });
  const dimsRef = useRef({ width: 0, height: 0 });
  const isDarkRef = useRef(isDark);

  // Keep ref in sync without re-initialising the whole canvas loop
  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;

    // Loop state — the single source of truth for the rAF loop.
    // `raf === null` means no frame is scheduled; `settled` means the
    // particles are at rest and only `wake()` can restart the loop. Both
    // are mutated together in tick/wake/handleVisibility below, so they can
    // never disagree. A hidden tab parks `raf` at null with `settled` still
    // false; `handleVisibility` resumes the frame when the tab returns.
    const loop = { raf: null as number | null, settled: false };

    const reduceMotionQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    // True once a mousemove has arrived since the last simulation frame.
    // Repulsion is only applied while this is set (see `tick`), so a parked
    // cursor lets the particles heal back to their base positions and the
    // loop can idle instead of running forever.
    let pointerMoved = false;

    const initParticles = (w: number, h: number, spacing: number) => {
      const cols = Math.ceil(w / spacing);
      const rows = Math.ceil(h / spacing);
      const particles: Particle[] = [];
      // Reduced motion: render the grid in its final state immediately
      // instead of fading particles in over the first second.
      const reduceMotion = reduceMotionQuery.matches;

      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const bx = c * spacing + spacing / 2;
          const by = r * spacing + spacing / 2;
          const targetOpacity = Math.random() * 0.12 + 0.03;
          particles.push({
            x: bx,
            y: by,
            baseX: bx,
            baseY: by,
            size: Math.random() * 1.2 + 0.4,
            baseSize: Math.random() * 1.2 + 0.4,
            opacity: reduceMotion ? targetOpacity : 0,
            targetOpacity,
            vx: 0,
            vy: 0,
            col: c,
            row: r,
          });
        }
      }

      particlesRef.current = particles;
      gridDimsRef.current = { cols, rows };
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      dpr = window.devicePixelRatio || 1;

      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      dimsRef.current = { width: rect.width, height: rect.height };
      // Sparser grid on small viewports: far fewer particles to simulate and
      // draw on phones, without visibly changing the look.
      const effectiveSpacing =
        rect.width < 640 ? particleSpacing * 1.6 : particleSpacing;
      initParticles(rect.width, rect.height, effectiveSpacing);
      wake();
    };

    const getParticleAt = (c: number, r: number) => {
      const { cols, rows } = gridDimsRef.current;
      if (c < 0 || r < 0 || c >= cols || r >= rows) return null;
      // Particles stored in column-major order: index = c * rows + r
      const idx = c * rows + r;
      return particlesRef.current[idx] ?? null;
    };

    // True while a particle is still animating — velocity, displacement from
    // base, or opacity/size easing toward target. Drives the idle gate.
    const hasMotion = (p: Particle): boolean =>
      Math.abs(p.vx) > 0.01 ||
      Math.abs(p.vy) > 0.01 ||
      Math.abs(p.x - p.baseX) > 0.05 ||
      Math.abs(p.y - p.baseY) > 0.05 ||
      Math.abs(p.opacity - p.targetOpacity) > 0.005 ||
      Math.abs(p.size - p.baseSize) > 0.02;

    const draw = (particles: Particle[], colorChannel: string) => {
      const { width, height } = dimsRef.current;
      ctx.clearRect(0, 0, width, height);

      // Draw connections — only check grid neighbours (right, bottom, bottom-right, bottom-left)
      // This cuts O(n²) down to O(n) while preserving the mesh look.
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.opacity < 0.15) continue;

        const neighbours = [
          getParticleAt(p.col + 1, p.row),
          getParticleAt(p.col, p.row + 1),
          getParticleAt(p.col + 1, p.row + 1),
          getParticleAt(p.col - 1, p.row + 1),
        ];

        for (const p2 of neighbours) {
          if (!p2 || p2.opacity < 0.15) continue;

          const cdx = p.x - p2.x;
          const cdy = p.y - p2.y;
          const cdist = Math.sqrt(cdx * cdx + cdy * cdy);

          const maxConnDist = 90;
          if (cdist < maxConnDist) {
            const alpha =
              (1 - cdist / maxConnDist) * p.opacity * p2.opacity * 0.25;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle = `rgba(${colorChannel}, ${alpha})`;
            ctx.lineWidth = 0.6;
            ctx.stroke();
          }
        }
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.opacity < 0.01) continue;

        ctx.beginPath();

        if (p.opacity > 0.3) {
          const glowSize = p.size * 4;
          const gradient = ctx.createRadialGradient(
            p.x,
            p.y,
            0,
            p.x,
            p.y,
            glowSize
          );
          gradient.addColorStop(0, `rgba(${colorChannel}, ${p.opacity * 0.15})`);
          gradient.addColorStop(1, `rgba(${colorChannel}, 0)`);
          ctx.fillStyle = gradient;
          ctx.arc(p.x, p.y, glowSize, 0, Math.PI * 2);
          ctx.fill();

          ctx.beginPath();
        }

        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${colorChannel}, ${p.opacity})`;
        ctx.fill();
      }
    };

    const tick = () => {
      loop.raf = null;
      const particles = particlesRef.current;
      const mouse = mouseRef.current;
      const colorChannel = isDarkRef.current ? "255, 255, 255" : "0, 0, 0";

      const repulsionRadius = mouseRadius;
      const repulsionStrength = 12;
      const springStrength = 0.08;
      const friction = 0.88;

      // Repulsion applies only while the pointer actually moved since the
      // last frame. With a parked cursor inside the radius, the impulse
      // (up to 12/frame) outweighs the spring (0.08) and would pin every
      // nearby particle displaced, so `hasMotion` would never settle and the
      // loop would run at 60fps indefinitely. Skipping the branch lets the
      // particles heal back to base and the loop idle as intended.
      // Accepted trade-off: a stationary cursor no longer holds the local
      // highlight — the particles ease back to their resting state while the
      // pointer is still, and repulsion resumes on the next movement.
      const applyRepulsion = pointerMoved;
      pointerMoved = false;

      let moving = false;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        const mDx = p.x - mouse.x;
        const mDy = p.y - mouse.y;
        const mDist = Math.sqrt(mDx * mDx + mDy * mDy);

        if (applyRepulsion && mDist < repulsionRadius && mouse.x > -5000) {
          const force = (1 - mDist / repulsionRadius) * repulsionStrength;

          if (mDist > 0.001) {
            p.vx += (mDx / mDist) * force;
            p.vy += (mDy / mDist) * force;
          }

          const intensity = 1 - mDist / repulsionRadius;
          p.targetOpacity = 0.3 + intensity * 0.6;
          p.size = p.baseSize + intensity * 2;
        } else {
          p.targetOpacity = p.baseSize > 1 ? 0.1 : 0.05;
          p.size += (p.baseSize - p.size) * 0.05;
        }

        p.vx += (p.baseX - p.x) * springStrength;
        p.vy += (p.baseY - p.y) * springStrength;

        p.vx *= friction;
        p.vy *= friction;

        p.x += p.vx;
        p.y += p.vy;

        p.opacity += (p.targetOpacity - p.opacity) * 0.1;

        const maxDispersion = 120;
        const dx = p.x - p.baseX;
        const dy = p.y - p.baseY;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > maxDispersion) {
          const scale = maxDispersion / d;
          p.x = p.baseX + dx * scale;
          p.y = p.baseY + dy * scale;
        }

        // Track whether anything is still animating, so the loop can idle.
        if (hasMotion(p)) {
          moving = true;
        }
      }

      draw(particles, colorChannel);

      loop.settled = !moving;
      if (!loop.settled) {
        // rAF callbacks only fire while the tab is visible, so a direct
        // reschedule here is equivalent to going through `schedule()`.
        loop.raf = requestAnimationFrame(tick);
      }
    };

    // Start a frame if none is pending. Never schedules while the simulation
    // has settled or the tab is hidden.
    const schedule = () => {
      if (loop.raf === null && !loop.settled && !document.hidden) {
        loop.raf = requestAnimationFrame(tick);
      }
    };

    // Idle gating: the physics loop only runs while particles are still
    // moving. Once everything settles we cancel rAF entirely (zero CPU on
    // the login page) and `wake()` resumes it on pointer movement, resize or
    // a reduced-motion change.
    const wake = () => {
      loop.settled = false;
      schedule();
    };

    resize();

    const onMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      mouseRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
      pointerMoved = true;
      wake();
    };

    const onMouseLeave = () => {
      mouseRef.current = { x: -9999, y: -9999 };
      pointerMoved = false;
      // Restart the loop so displaced particles ease back to their base
      // positions instead of freezing mid-displacement.
      wake();
    };

    window.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseleave", onMouseLeave);

    const resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(container);

    const handleVisibility = () => {
      if (document.hidden) {
        if (loop.raf !== null) {
          cancelAnimationFrame(loop.raf);
          loop.raf = null;
        }
      } else {
        // Resume only if the simulation was mid-flight when the tab hid.
        schedule();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    // Honour a mid-session prefers-reduced-motion flip: snap every particle
    // to its final state (velocity/position still heal via the loop) instead
    // of waiting for the next resize to re-run initParticles.
    const handleReducedMotionChange = () => {
      if (reduceMotionQuery.matches) {
        for (const p of particlesRef.current) {
          p.opacity = p.targetOpacity;
          p.size = p.baseSize;
        }
      }
      wake();
    };
    reduceMotionQuery.addEventListener("change", handleReducedMotionChange);

    wake();

    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseleave", onMouseLeave);
      document.removeEventListener("visibilitychange", handleVisibility);
      reduceMotionQuery.removeEventListener(
        "change",
        handleReducedMotionChange
      );
      resizeObserver.disconnect();
      if (loop.raf !== null) {
        cancelAnimationFrame(loop.raf);
        loop.raf = null;
      }
    };
  }, [mouseRadius, particleSpacing]); // NOTE: isDark intentionally omitted — read via ref

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 overflow-hidden ${className}`}
      style={{ userSelect: "none" }}
    >
      <canvas
        ref={canvasRef}
        className="canvas-fade-in absolute inset-0 w-full h-full"
        style={{ 
          touchAction: "none",
          pointerEvents: "none",
        }}
      />
    </div>
  );
}
