"use client";

import { useEffect, useRef } from "react";

interface Flake {
  x: number;
  y: number;
  size: number;
  speed: number;
  swayAmplitude: number;
  swaySpeed: number;
  phase: number;
  rotation: number;
  spin: number;
  opacity: number;
  drift: number;
}

const FALL_SPEED_MIN = 18; // px per second
const FALL_SPEED_MAX = 52;
const SIZE_MIN = 3;
const SIZE_MAX = 9;

function randomFlake(width: number, height: number, initial: boolean): Flake {
  const size = SIZE_MIN + Math.random() * (SIZE_MAX - SIZE_MIN);
  // Larger flakes fall faster and stay more opaque (closer to the viewer)
  const depth = (size - SIZE_MIN) / (SIZE_MAX - SIZE_MIN);
  return {
    x: Math.random() * width,
    y: initial ? Math.random() * height : -size - Math.random() * 40,
    size,
    speed: FALL_SPEED_MIN + Math.random() * (FALL_SPEED_MAX - FALL_SPEED_MIN) * (0.6 + depth * 0.7),
    swayAmplitude: 14 + Math.random() * 26,
    swaySpeed: 0.4 + Math.random() * 0.8,
    phase: Math.random() * Math.PI * 2,
    rotation: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.9,
    opacity: 0.35 + depth * 0.5,
    drift: (Math.random() - 0.5) * 8,
  };
}

function drawSnowflake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rotation: number,
  color: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(0.8, size * 0.22);
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let arm = 0; arm < 6; arm++) {
    ctx.save();
    ctx.rotate((arm * Math.PI) / 3);
    // Main arm
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -size);
    // Barb branches near the tip
    const branchY = -size * 0.62;
    const branchLen = size * 0.42;
    ctx.moveTo(0, branchY);
    ctx.lineTo(-branchLen * 0.7, branchY - branchLen * 0.7);
    ctx.moveTo(0, branchY);
    ctx.lineTo(branchLen * 0.7, branchY - branchLen * 0.7);
    ctx.restore();
  }
  ctx.stroke();
  ctx.restore();
}

export function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    // Christmas season only (December), based on the visitor's local date
    if (new Date().getMonth() !== 11) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    let width = window.innerWidth;
    let height = window.innerHeight;
    let flakes: Flake[] = [];
    let animId = 0;
    let lastTime = 0;
    let isRunning = false;

    // White on dark backgrounds, slate on the light #F5F6FA background
    let rgb = { r: 100, g: 116, b: 139 };
    const syncThemeColor = () => {
      rgb = document.documentElement.classList.contains("dark")
        ? { r: 255, g: 255, b: 255 }
        : { r: 100, g: 116, b: 139 };
    };
    syncThemeColor();
    const themeObserver = new MutationObserver(syncThemeColor);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    const targetCount = () =>
      Math.min(80, Math.max(30, Math.round((width * height) / 25000)));

    const seedFlakes = (initial: boolean) => {
      const count = targetCount();
      flakes = Array.from({ length: count }, (_, i) =>
        flakes[i] && initial
          ? { ...flakes[i], x: Math.min(flakes[i].x, width), y: Math.min(flakes[i].y, height) }
          : randomFlake(width, height, initial)
      );
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seedFlakes(flakes.length > 0);
    };

    const frame = (nowMs: number) => {
      if (!isRunning) return;
      const dt = lastTime === 0 ? 0.016 : Math.min((nowMs - lastTime) / 1000, 0.05);
      lastTime = nowMs;
      const t = nowMs / 1000;

      ctx.clearRect(0, 0, width, height);

      for (const flake of flakes) {
        flake.y += flake.speed * dt;
        flake.x += flake.drift * dt;
        flake.rotation += flake.spin * dt;

        if (flake.y > height + flake.size + 4) {
          Object.assign(flake, randomFlake(width, height, false));
        }
        if (flake.x > width + flake.size) flake.x = -flake.size;
        if (flake.x < -flake.size) flake.x = width + flake.size;

        const drawX = flake.x + Math.sin(t * flake.swaySpeed + flake.phase) * flake.swayAmplitude;
        drawSnowflake(
          ctx,
          drawX,
          flake.y,
          flake.size,
          flake.rotation,
          `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${flake.opacity})`
        );
      }

      animId = requestAnimationFrame(frame);
    };

    const start = () => {
      if (isRunning) return;
      isRunning = true;
      lastTime = 0;
      animId = requestAnimationFrame(frame);
    };

    const stop = () => {
      isRunning = false;
      cancelAnimationFrame(animId);
      lastTime = 0;
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stop();
        ctx.clearRect(0, 0, width, height);
      } else {
        start();
      }
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", handleVisibilityChange);
    start();

    return () => {
      stop();
      themeObserver.disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 h-full w-full select-none"
    />
  );
}
