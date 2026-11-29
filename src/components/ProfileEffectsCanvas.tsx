import React, { useEffect, useRef } from 'react';
import { ProfileEffect } from '../types';

interface ProfileEffectsCanvasProps {
  effect: ProfileEffect;
  accentColor: string;
}

export const ProfileEffectsCanvas: React.FC<ProfileEffectsCanvasProps> = ({ effect, accentColor }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (effect === 'none' || effect === 'scanlines') return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = canvas.offsetWidth || 800);
    let height = (canvas.height = canvas.offsetHeight || 600);

    const resize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.offsetWidth || 800;
      height = canvas.height = canvas.offsetHeight || 600;
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    interface Particle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      alpha: number;
      len: number;
    }

    const count = effect === 'rain' ? 95 : effect === 'starfield' ? 85 : 55;
    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: effect === 'rain' ? -1.4 : effect === 'embers' ? (Math.random() - 0.5) * 0.6 : (Math.random() - 0.5) * 0.4,
      vy:
        effect === 'rain'
          ? 7 + Math.random() * 5
          : effect === 'embers'
          ? -(0.6 + Math.random() * 1.1)
          : effect === 'snow'
          ? 0.5 + Math.random() * 1.1
          : 0.12 + Math.random() * 0.25,
      size: effect === 'snow' ? 1.2 + Math.random() * 2.4 : 1 + Math.random() * 1.6,
      alpha: 0.2 + Math.random() * 0.55,
      len: 12 + Math.random() * 14,
    }));

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;

        if (effect === 'embers') {
          if (p.y < -10) {
            p.y = height + 10;
            p.x = Math.random() * width;
          }
        } else {
          if (p.y > height + 16) {
            p.y = -12;
            p.x = Math.random() * width;
          }
          if (p.x < -16) p.x = width + 12;
          if (p.x > width + 16) p.x = -12;
        }

        if (effect === 'rain') {
          ctx.strokeStyle = `rgba(196, 214, 242, ${p.alpha * 0.55})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 1.8, p.y + p.len);
          ctx.stroke();
        } else if (effect === 'embers') {
          ctx.fillStyle = accentColor;
          ctx.globalAlpha = p.alpha * 0.75;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        } else if (effect === 'starfield') {
          ctx.fillStyle = `rgba(248, 250, 252, ${p.alpha})`;
          ctx.fillRect(p.x, p.y, p.size, p.size);
        } else {
          ctx.fillStyle = `rgba(240, 245, 255, ${p.alpha * 0.7})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      observer.disconnect();
    };
  }, [effect, accentColor]);

  if (effect === 'none') return null;

  if (effect === 'scanlines') {
    return (
      <div
        className="pointer-events-none absolute inset-0 z-10 opacity-30"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to bottom, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, transparent 1px, transparent 4px)',
        }}
        aria-hidden="true"
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-10 h-full w-full"
      aria-hidden="true"
    />
  );
};
