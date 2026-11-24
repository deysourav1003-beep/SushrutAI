"use client";

import React, { useEffect, useRef } from "react";

interface MatrixDotBackgroundProps {
  className?: string;
  theme?: "light" | "dark";
  gap?: number;
  baseRadius?: number;
  interactiveRadius?: number;
}

export function MatrixDotBackground({
  className = "",
  theme = "light",
  gap = 18,
  baseRadius = 1.1,
  interactiveRadius = 150,
}: MatrixDotBackgroundProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let animationFrameId: number;
    let width = 0;
    let height = 0;

    // Track mouse coordinates relative to canvas
    const mouse = {
      x: -1000,
      y: -1000,
      targetX: -1000,
      targetY: -1000,
      isActive: false,
    };

    const handleResize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;

      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      ctx.scale(dpr, dpr);
    };

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.targetX = e.clientX - rect.left;
      mouse.targetY = e.clientY - rect.top;
      mouse.isActive = true;
    };

    const handleMouseLeave = () => {
      mouse.targetX = -1000;
      mouse.targetY = -1000;
      mouse.isActive = false;
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    document.addEventListener("mouseleave", handleMouseLeave, { passive: true });

    const resizeObserver = new ResizeObserver(() => {
      handleResize();
    });
    resizeObserver.observe(container);
    handleResize();

    // Check prefers-reduced-motion
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let time = 0;

    const render = () => {
      time += 0.02;

      // Smooth mouse lerping
      mouse.x += (mouse.targetX - mouse.x) * 0.12;
      mouse.y += (mouse.targetY - mouse.y) * 0.12;

      ctx.clearRect(0, 0, width, height);

      const cols = Math.ceil(width / gap) + 1;
      const rows = Math.ceil(height / gap) + 1;

      // Color palettes based on theme
      const isDark = theme === "dark";
      const baseR = isDark ? 167 : 32;
      const baseG = isDark ? 243 : 78;
      const baseB = isDark ? 208 : 69;

      const activeR = isDark ? 94 : 13;
      const activeG = isDark ? 234 : 148;
      const activeB = isDark ? 212 : 136;

      // Soft mouse aura radial glow
      if (mouse.isActive && mouse.x > -100 && mouse.x < width + 100 && mouse.y > -100 && mouse.y < height + 100) {
        const glowGrad = ctx.createRadialGradient(
          mouse.x,
          mouse.y,
          0,
          mouse.x,
          mouse.y,
          interactiveRadius * 1.2
        );
        glowGrad.addColorStop(
          0,
          isDark ? "rgba(21, 157, 148, 0.16)" : "rgba(13, 148, 136, 0.08)"
        );
        glowGrad.addColorStop(
          0.5,
          isDark ? "rgba(94, 234, 212, 0.06)" : "rgba(36, 155, 118, 0.03)"
        );
        glowGrad.addColorStop(1, "transparent");

        ctx.fillStyle = glowGrad;
        ctx.fillRect(0, 0, width, height);
      }

      // Render dots grid
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const originX = i * gap;
          const originY = j * gap;

          // Distance from smooth mouse position
          const dx = mouse.x - originX;
          const dy = mouse.y - originY;
          const dist = Math.sqrt(dx * dx + dy * dy);

          // Default ambient wave breathing
          const ambient = prefersReducedMotion
            ? 0
            : Math.sin(time + originX * 0.015 + originY * 0.015) * 0.03;

          let r = baseRadius;
          let alpha = (isDark ? 0.16 : 0.12) + ambient;
          let drawX = originX;
          let drawY = originY;
          let cr = baseR;
          let cg = baseG;
          let cb = baseB;

          // Proximity interaction
          if (dist < interactiveRadius) {
            const factor = Math.max(0, 1 - dist / interactiveRadius);
            const easeFactor = factor * factor; // Quad ease-out

            // Slight repulsion/magnetic field displacement
            const angle = Math.atan2(dy, dx);
            const displace = easeFactor * 4.5;
            drawX -= Math.cos(angle) * displace;
            drawY -= Math.sin(angle) * displace;

            // Expand radius and opacity near mouse
            r = baseRadius + easeFactor * (isDark ? 1.6 : 1.3);
            alpha = Math.min(1, alpha + easeFactor * (isDark ? 0.72 : 0.65));

            // Blend color towards luminous teal/mint
            cr = Math.round(baseR + (activeR - baseR) * easeFactor);
            cg = Math.round(baseG + (activeG - baseG) * easeFactor);
            cb = Math.round(baseB + (activeB - baseB) * easeFactor);
          }

          ctx.beginPath();
          ctx.arc(drawX, drawY, r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${Math.max(0, alpha)})`;
          ctx.fill();
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseleave", handleMouseLeave);
      resizeObserver.disconnect();
    };
  }, [theme, gap, baseRadius, interactiveRadius]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden ${className}`}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}
