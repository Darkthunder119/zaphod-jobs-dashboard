"use client";

import { useRef, useEffect } from "react";
import gsap from "gsap";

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
  const rafRef = useRef<number>(0);
  const isDarkRef = useRef(isDark);

  // Keep ref in sync without re-initialising the whole canvas loop
  isDarkRef.current = isDark;

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;

    const initParticles = (w: number, h: number) => {
      const cols = Math.ceil(w / particleSpacing);
      const rows = Math.ceil(h / particleSpacing);
      const particles: Particle[] = [];

      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const bx = c * particleSpacing + particleSpacing / 2;
          const by = r * particleSpacing + particleSpacing / 2;
          particles.push({
            x: bx,
            y: by,
            baseX: bx,
            baseY: by,
            size: Math.random() * 1.2 + 0.4,
            baseSize: Math.random() * 1.2 + 0.4,
            opacity: 0,
            targetOpacity: Math.random() * 0.12 + 0.03,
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

      // Reset context scale to DPR
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      dimsRef.current = { width: rect.width, height: rect.height };
      initParticles(rect.width, rect.height);
    };

    // Helper to get particle at grid coordinate
    const getParticleAt = (c: number, r: number) => {
      const { cols, rows } = gridDimsRef.current;
      if (c < 0 || r < 0 || c >= cols || r >= rows) return null;
      // Particles are stored in column-major order: index = c * rows + r
      const idx = c * rows + r;
      return particlesRef.current[idx] ?? null;
    };

    // Animate with proper physics
    const tick = () => {
      const { width, height } = dimsRef.current;
      const particles = particlesRef.current;
      const mouse = mouseRef.current;
      const colorChannel = isDarkRef.current ? "255, 255, 255" : "0, 0, 0";

      // Clear only the visible viewport area
      ctx.clearRect(0, 0, width, height);

      // Physics constants
      const repulsionRadius = mouseRadius;
      const repulsionStrength = 12;
      const springStrength = 0.08;
      const friction = 0.88;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        // Mouse interaction - REPULSION (push away from cursor)
        const mDx = p.x - mouse.x;
        const mDy = p.y - mouse.y;
        const mDist = Math.sqrt(mDx * mDx + mDy * mDy);

        if (mDist < repulsionRadius && mouse.x > -5000) {
          const force = (1 - mDist / repulsionRadius) * repulsionStrength;

          if (mDist > 0.001) {
            p.vx += (mDx / mDist) * force;
            p.vy += (mDy / mDist) * force;
          }

          // Glow up near mouse
          const intensity = 1 - mDist / repulsionRadius;
          p.targetOpacity = 0.3 + intensity * 0.6;
          p.size = p.baseSize + intensity * 2;
        } else {
          p.targetOpacity = p.baseSize > 1 ? 0.1 : 0.05;
          p.size += (p.baseSize - p.size) * 0.05;
        }

        // Spring force returning to base position
        p.vx += (p.baseX - p.x) * springStrength;
        p.vy += (p.baseY - p.y) * springStrength;

        // Friction
        p.vx *= friction;
        p.vy *= friction;

        // Update position
        p.x += p.vx;
        p.y += p.vy;

        // Smooth opacity
        p.opacity += (p.targetOpacity - p.opacity) * 0.1;

        // Clamp position to prevent particles from flying off
        const maxDispersion = 120;
        const dx = p.x - p.baseX;
        const dy = p.y - p.baseY;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > maxDispersion) {
          const scale = maxDispersion / d;
          p.x = p.baseX + dx * scale;
          p.y = p.baseY + dy * scale;
        }
      }

      // Draw connections — only check grid neighbours (right, bottom-right, bottom, bottom-left)
      // This cuts O(n²) down to O(n) while preserving the mesh look.
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.opacity < 0.15) continue;

        const neighbours = [
          getParticleAt(p.col + 1, p.row),      // right
          getParticleAt(p.col, p.row + 1),      // bottom
          getParticleAt(p.col + 1, p.row + 1),  // bottom-right
          getParticleAt(p.col - 1, p.row + 1),  // bottom-left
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

      // Draw particles
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.opacity < 0.01) continue;

        ctx.beginPath();

        // Glow for active particles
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

          // Core
          ctx.beginPath();
        }

        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${colorChannel}, ${p.opacity})`;
        ctx.fill();
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    resize();

    // Global mouse listener so we don't get blocked by z-index layers
    const onMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      mouseRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    };

    const onMouseLeave = () => {
      mouseRef.current = { x: -9999, y: -9999 };
    };

    window.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseleave", onMouseLeave);

    const resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(container);

    // Start loop
    rafRef.current = requestAnimationFrame(tick);

    // GSAP entrance
    gsap.fromTo(
      canvas,
      { opacity: 0 },
      { opacity: 1, duration: 1.2, ease: "power2.out", delay: 0.2 }
    );

    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseleave", onMouseLeave);
      resizeObserver.disconnect();
      cancelAnimationFrame(rafRef.current);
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
        className="absolute inset-0 w-full h-full"
        style={{ 
          touchAction: "none",
          pointerEvents: "none",
        }}
      />
    </div>
  );
}
