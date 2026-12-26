import React, { useEffect, useRef } from "react";

export default function GlobalBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const particles: any[] = [];
    const layers = [
      { count: 60, size: [0.4, 1.0], speed: 0.05, alpha: 0.35, twinkle: 0.004 },
      { count: 40, size: [0.8, 1.6], speed: 0.12, alpha: 0.55, twinkle: 0.008 },
      { count: 18, size: [1.2, 2.2], speed: 0.2, alpha: 0.8, twinkle: 0.012 },
    ];
    const colors = ["#D9B36C", "#FFB547", "#F47738", "#F4F0E8"];

    const resize = () => {
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      canvas.style.width = w + "px"; canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const init = () => {
      particles.length = 0;
      layers.forEach((L, li) => {
        for (let i = 0; i < L.count; i++) {
          particles.push({
            layer: li,
            x: Math.random() * w,
            y: Math.random() * h,
            vx: (Math.random() - 0.5) * L.speed,
            vy: (Math.random() - 0.5) * L.speed - 0.02,
            r: L.size[0] + Math.random() * (L.size[1] - L.size[0]),
            alpha: Math.random() * L.alpha,
            targetAlpha: Math.random() * L.alpha,
            twinkle: L.twinkle,
            color: colors[Math.floor(Math.random() * colors.length)],
            phase: Math.random() * Math.PI * 2,
          });
        }
      });
    };
    init();

    let mx = w / 2, my = h / 2;
    const onMove = (e: MouseEvent) => { mx = e.clientX; my = e.clientY; };
    window.addEventListener("mousemove", onMove);

    let raf = 0;
    let running = true;
    const onVis = () => { running = !document.hidden; if (running) loop(); };
    document.addEventListener("visibilitychange", onVis);

    let t = 0;
    const loop = () => {
      if (!running) { raf = 0; return; }
      t += 0.016;
      ctx.clearRect(0, 0, w, h);
      // soft gradient
      const g = ctx.createRadialGradient(w * 0.5, h * 0.4, 0, w * 0.5, h * 0.4, Math.max(w, h) * 0.8);
      g.addColorStop(0, "rgba(255,181,71,0.03)");
      g.addColorStop(1, "rgba(16,17,19,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      for (const p of particles) {
        if (!reduced) {
          p.x += p.vx + (mx - w / 2) * 0.00002;
          p.y += p.vy;
          if (p.x < -10) p.x = w + 10;
          if (p.x > w + 10) p.x = -10;
          if (p.y < -10) p.y = h + 10;
          if (p.y > h + 10) p.y = -10;
          // twinkle
          p.alpha += (p.targetAlpha - p.alpha) * p.twinkle * 4;
          if (Math.random() < p.twinkle) p.targetAlpha = Math.random() * (layers[p.layer].alpha);
        }
        const a = Math.max(0, Math.min(1, p.alpha));
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        // glow for larger
        if (p.layer === 2) {
          ctx.globalAlpha = a * 0.3;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(loop);
    };
    loop();

    return () => {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{ position: "fixed", inset: 0, zIndex: 0, pointerEvents: "none" }}
    />
  );
}
