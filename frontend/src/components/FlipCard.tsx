import React, { useCallback, useRef, useState } from "react";

interface FlipCardProps {
  front: React.ReactNode;
  back: React.ReactNode;
  height?: number | string;
  className?: string;
  ariaLabel?: string;
  flipped?: boolean;
  onFlipChange?: (flipped: boolean) => void;
  style?: React.CSSProperties;
}

export default function FlipCard({ front, back, height = 220, className = "", ariaLabel, flipped: controlled, onFlipChange, style }: FlipCardProps) {
  const [internal, setInternal] = useState(false);
  const isControlled = controlled !== undefined;
  const flipped = isControlled ? controlled : internal;
  const sceneRef = useRef<HTMLDivElement>(null);

  const toggle = useCallback(() => {
    const next = !flipped;
    if (!isControlled) setInternal(next);
    onFlipChange?.(next);
  }, [flipped, isControlled, onFlipChange]);

  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target && target !== e.currentTarget) {
      if (target.closest("button, a, input, select, textarea, label")) return;
    }
    toggle();
  };

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = sceneRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.matchMedia("(hover: none)").matches) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--tilt-x", `${(-py * 7).toFixed(2)}deg`);
    el.style.setProperty("--tilt-y", `${(px * 9).toFixed(2)}deg`);
  };
  const onLeave = () => {
    const el = sceneRef.current;
    if (!el) return;
    el.style.setProperty("--tilt-x", "0deg");
    el.style.setProperty("--tilt-y", "0deg");
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle();
    }
  };

  return (
    <div
      ref={sceneRef}
      className={`flip-scene ${className}`}
      role="button"
      tabIndex={0}
      aria-pressed={flipped}
      aria-label={ariaLabel || "Flip card"}
      onClick={onClick}
      onKeyDown={onKeyDown}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      style={{ height, perspective: "1300px", ...style }}
    >
      <div
        className="flip-inner"
        style={{
          transform: `rotateX(var(--tilt-x, 0deg)) rotateY(calc(var(--tilt-y, 0deg) + ${flipped ? 180 : 0}deg))`,
        }}
      >
        <div className="flip-face">{front}</div>
        <div className="flip-face flip-back">{back}</div>
      </div>
    </div>
  );
}