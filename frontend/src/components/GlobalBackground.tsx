import React, { useEffect, useRef } from "react";

/**
 * Fixed gold sparkle river behind every page. Mounted once in App, outside the router.
 * Pauses when the tab is hidden and renders a static frame for reduced motion.
 */
export default function GlobalBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = motionQuery.matches;
    let w = 0, h = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const colors = ["#D8B26A", "#F5C97A", "#F59E0B", "#F4EFE6", "#D96B27"];

    type Spark = { u: number; lane: number; size: number; speed: number; phase: number; twinkle: number; alpha: number; color: string; drift: number };
    type Dust = { x: number; y: number; vx: number; vy: number; r: number; alpha: number; color: string; phase: number };
    const river: Spark[] = [];
    const dust: Dust[] = [];
    const RIVER_COUNT = 86;
    const DUST_COUNT = 34;

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const seed = () => {
      river.length = 0;
      dust.length = 0;
      for (let i = 0; i < RIVER_COUNT; i++) {
        river.push({
          u: Math.random(),
          lane: Math.random(),
          size: 0.6 + Math.random() * 2.1,
          speed: 0.000045 + Math.random() * 0.00008,
          phase: Math.random() * Math.PI * 2,
          twinkle: 0.8 + Math.random() * 2.4,
          alpha: 0.28 + Math.random() * 0.52,
          color: colors[Math.floor(Math.random() * colors.length)],
          drift: (Math.random() - 0.5) * 60,
        });
      }
      for (let i = 0; i < DUST_COUNT; i++) {
        dust.push({
          x: Math.random(),
          y: Math.random(),
          vx: (Math.random() - 0.5) * 0.000035,
          vy: -0.00002 - Math.random() * 0.00004,
          r: 0.4 + Math.random() * 1.2,
          alpha: 0.14 + Math.random() * 0.3,
          color: colors[Math.floor(Math.random() * colors.length)],
          phase: Math.random() * Math.PI * 2,
        });
      }
    };

    /** Centre line of the sparkle river at height y: a wide S-curve from top-left to bottom-right. */
    const riverX = (y: number, lane: number, width: number, drift = 0) => {
      const t = y / Math.max(1, h);
      const center = width * (0.18 + t * 0.72) + Math.sin(t * Math.PI * 1.45 + 0.4) * width * 0.14;
      const spread = width * (0.11 + 0.07 * Math.sin(t * Math.PI));
      return center + (lane - 0.5) * spread * 2 + drift;
    };

    resize();
    seed();

    let mx = 0.5, my = 0.5;
    const onMove = (e: MouseEvent) => { mx = e.clientX / Math.max(1, w); my = e.clientY / Math.max(1, h); };
    window.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("resize", resize);

    const onMotionChange = () => { reduced = motionQuery.matches; if (reduced) draw(0); };
    if (motionQuery.addEventListener) motionQuery.addEventListener("change", onMotionChange);

    let raf = 0;
    let running = true;
    let last = performance.now();

    const draw = (dt: number) => {
      ctx.clearRect(0, 0, w, h);

      // Soft gold mist behind the river.
      const g = ctx.createRadialGradient(w * 0.55, h * 0.45, 0, w * 0.55, h * 0.45, Math.max(w, h) * 0.72);
      g.addColorStop(0, "rgba(216,178,106,0.055)");
      g.addColorStop(0.55, "rgba(245,158,11,0.02)");
      g.addColorStop(1, "rgba(9,10,13,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Faint flowing ribbon lines.
      ctx.lineWidth = 1;
      for (let b = 0; b < 3; b++) {
        ctx.beginPath();
        for (let y = -20; y <= h + 20; y += 26) {
          const x = riverX(y, 0.2 + b * 0.3, w) + Math.sin(y * 0.008 + b * 1.6 + (reduced ? 0 : last * 0.00008)) * 22;
          if (y === -20) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(216,178,106,${0.045 - b * 0.01})`;
        ctx.stroke();
      }

      const px = (mx - 0.5) * 22 * w;
      const t = last;

      // Sparkles that flow along the river.
      for (const p of river) {
        if (!reduced) {
          p.u += p.speed * dt * 60;
          if (p.u > 1.08) { p.u = -0.08; p.lane = Math.random(); p.drift = (Math.random() - 0.5) * 60; }
        }
        const y = (p.u - 0.04) * (h + 120) - 40;
        const sway = Math.sin(t * 0.00035 + p.phase) * 26;
        const x = riverX(y, p.lane, w, p.drift) + sway + (mx - 0.5) * (12 + p.lane * 22) + px * 0.12;
        if (x < -20 || x > w + 20) continue;
        const tw = 0.62 + 0.38 * Math.sin(t * 0.001 * p.twinkle + p.phase * 3.1);
        const a = Math.max(0, Math.min(1, p.alpha * (reduced ? 0.85 : tw)));
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(x, y, p.size, 0, Math.PI * 2);
        ctx.fill();

        if (p.size > 1.5) {
          // Four-point glint for the larger sparkles.
          ctx.globalAlpha = a * 0.55;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 0.8;
          const arm = p.size * 3.4 * (0.7 + 0.3 * tw);
          ctx.beginPath();
          ctx.moveTo(x - arm, y); ctx.lineTo(x + arm, y);
          ctx.moveTo(x, y - arm); ctx.lineTo(x, y + arm);
          ctx.stroke();
          // Wide soft glow.
          ctx.globalAlpha = a * 0.12;
          ctx.beginPath();
          ctx.arc(x, y, p.size * 5.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Dust drifting slowly upward.
      for (const d of dust) {
        if (!reduced) {
          d.x += d.vx * dt * 60 + (mx - 0.5) * 0.000012;
          d.y += d.vy * dt * 60;
          if (d.y < -0.05) { d.y = 1.05; d.x = Math.random(); }
          if (d.x < -0.05) d.x = 1.05;
          if (d.x > 1.05) d.x = -0.05;
        }
        const a = Math.max(0, Math.min(1, d.alpha * (0.65 + 0.35 * Math.sin(t * 0.0009 + d.phase))));
        ctx.globalAlpha = a;
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.arc(d.x * w + (my - 0.5) * 8, d.y * h, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
    };

    const frame = (now: number) => {
      if (!running) { raf = 0; return; }
      const dt = Math.min(3, (now - last) / 16.67);
      last = now;
      draw(dt);
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (reduced) { last = performance.now(); draw(1); return; }
      if (!raf) raf = requestAnimationFrame(frame);
    };

    const onVis = () => {
      running = !document.hidden;
      if (running) start();
    };
    document.addEventListener("visibilitychange", onVis);
    start();

    return () => {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("visibilitychange", onVis);
      if (motionQuery.removeEventListener) motionQuery.removeEventListener("change", onMotionChange);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" style={{ position: "fixed", inset: 0, zIndex: 0, pointerEvents: "none" }} />;
}
