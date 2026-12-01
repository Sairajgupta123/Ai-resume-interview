"use client";

import { useEffect, useRef } from "react";

type Props = {
  /** Live 0..1 loudness; read every frame so the parent does not re-render. */
  levelRef: { current: number };
  active: boolean;
  bars?: number;
  color?: string;
  label: string;
};

// A calm bar waveform. Decorative for screen readers; the state is announced elsewhere.
export function Waveform({ levelRef, active, bars = 28, color = "#9db4ff", label }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const history = new Array(bars).fill(0);
    let raf = 0;
    let last = 0;
    const draw = (time: number) => {
      raf = requestAnimationFrame(draw);
      if (time - last < 45) return;
      last = time;
      const ratio = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.round(width * ratio)) { canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      history.push(active && !reduceMotion ? levelRef.current : active ? 0.25 : 0);
      history.shift();
      const gap = 3;
      const barWidth = Math.max(2, (width - gap * (bars - 1)) / bars);
      context.fillStyle = color;
      for (let i = 0; i < bars; i += 1) {
        const value = Math.min(1, history[i] * 1.6);
        const barHeight = Math.max(3, value * height);
        context.globalAlpha = active ? 0.35 + 0.65 * value : 0.25;
        const x = i * (barWidth + gap);
        const y = (height - barHeight) / 2;
        context.beginPath();
        context.roundRect?.(x, y, barWidth, barHeight, barWidth / 2);
        if (!context.roundRect) context.rect(x, y, barWidth, barHeight);
        context.fill();
      }
      context.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [active, bars, color, levelRef]);

  return <canvas ref={canvasRef} className="mzia-wave" aria-hidden="true" data-label={label} />;
}
