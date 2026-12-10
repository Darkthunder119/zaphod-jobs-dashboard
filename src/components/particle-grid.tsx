"use client";

import { useRef, useEffect, useCallback } from "react";
import gsap from "gsap";

interface Particle {
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  size: number;
  opacity: number;
  targetOpacity: number;
  vx: number;
  vy: number;
  active: boolean;
}

interface ParticleGridProps {
  className?: string;
  isDark: boolean;
}

export function ParticleGrid({ className = "", isDark }: ParticleGridProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const mouseRef = useRef({ x: -1000, y: -1000 });
  const animationRef = useRef<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const initParticles = useCallback(
    (width: number, height: number) => {
      const spacing = 40;
      const cols = Math.ceil(width / spacing);
      const rows = Math.ceil(height / spacing);
      const particles: Particle[] = [];

      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const x = i * spacing + spacing / 2;
          const y = j * spacing + spacing / 2;
          particles.push({
            x,
            y,
            baseX: x,
            baseY: y,
            size: Math.random() * 1.5 + 0.5,
            opacity: 0,
            targetOpacity: Math.random() * 0.15 + 0.05,
            vx: 0,
            vy: 0,
            active: false,
          });
        }
      }

      particlesRef.current = particles;
    },
    []
  );

  const animate = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      const particles = particlesRef.current;
      const mouse = mouseRef.current;
      const isDarkMode = isDark;

      ctx.clearRect(0, 0, width, height);

      const maxDist = 150;
      const mouseInfluence = 0.02;
      const friction = 0.95;
      const springStrength = 0.03;

      // Update and draw particles
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        // Distance from mouse
        const dx = mouse.x - p.x;
        const dy = mouse.y - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        // Mouse influence
        if (dist < maxDist && mouse.x > 0) {
          const force = (1 - dist / maxDist) * mouseInfluence;
          p.vx += (dx / dist) * force;
          p.vy += (dy / dist) * force;
          p.active = true;
          p.targetOpacity = 0.4 + (1 - dist / maxDist) * 0.6;
        } else {
          p.active = false;
          p.targetOpacity = Math.random() * 0.15 + 0.05;
        }

        // Spring force to return to base position
        p.vx += (p.baseX - p.x) * springStrength;
        p.vy += (p.baseY - p.y) * springStrength;

        // Apply friction
        p.vx *= friction;
        p.vy *= friction;

        // Update position
        p.x += p.vx;
        p.y += p.vy;

        // Smooth opacity transition
        p.opacity += (p.targetOpacity - p.opacity) * 0.05;

        // Draw particle
        const color = isDarkMode ? "255, 255, 255" : "0, 0, 0";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${color}, ${p.opacity})`;
        ctx.fill();

        // Draw connections to nearby particles (only when active)
        if (p.active && p.opacity > 0.2) {
          for (let j = i + 1; j < particles.length; j++) {
            const p2 = particles[j];
            const cdx = p.x - p2.x;
            const cdy = p.y - p2.y;
            const cdist = Math.sqrt(cdx * cdx + cdy * cdy);

            if (cdist < 80 && p2.opacity > 0.1) {
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(p2.x, p2.y);
              ctx.strokeStyle = `rgba(${color}, ${
                p.opacity * p2.opacity * 0.3
              })`;
              ctx.lineWidth = 0.5;
              ctx.stroke();
            }
          }
        }
      }

      animationRef.current = requestAnimationFrame(() =>
        animate(ctx, width, height)
      );
    },
    [isDark]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resizeCanvas = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      canvas.width = rect.width;
      canvas.height = rect.height;
      initParticles(rect.width, rect.height);
    };

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    // Start animation
    animationRef.current = requestAnimationFrame(() =>
      animate(ctx, canvas.width, canvas.height)
    );

    return () => {
      window.removeEventListener("resize", resizeCanvas);
      cancelAnimationFrame(animationRef.current);
    };
  }, [initParticles, animate]);

  // Entrance animation with GSAP
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    gsap.fromTo(
      canvasRef.current,
      { opacity: 0 },
      {
        opacity: 1,
        duration: 1.5,
        ease: "power2.out",
        delay: 0.3,
      }
    );
  }, []);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      mouseRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    },
    []
  );

  const handleMouseLeave = useCallback(() => {
    mouseRef.current = { x: -1000, y: -1000 };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 overflow-hidden ${className}`}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
        style={{ touchAction: "none" }}
      />
    </div>
  );
}
