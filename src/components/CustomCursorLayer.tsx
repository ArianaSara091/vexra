import React, { useEffect, useRef, useState } from 'react';
import { CursorPreset } from '../types';
import { isSafeDisplayUrl } from '../lib/constants';
import { resolveMediaUrl } from '../lib/api';

interface CustomCursorLayerProps {
  preset: CursorPreset;
  cursorUrl?: string;
  customUrl?: string;
  accentColor: string;
  trail: boolean;
  containerRef?: React.RefObject<HTMLElement | null>;
}

export const CustomCursorLayer: React.FC<CustomCursorLayerProps> = ({
  preset,
  cursorUrl = '',
  customUrl = '',
  accentColor,
  trail,
  containerRef,
}) => {
  const resolvedCustomCursor = cursorUrl || customUrl;
  const [pos, setPos] = useState<{ x: number; y: number; visible: boolean }>({ x: -100, y: -100, visible: false });
  const [trailPts, setTrailPts] = useState<Array<{ x: number; y: number; id: number }>>([]);
  const idRef = useRef(0);

  const isTouch =
    typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  useEffect(() => {
    if (isTouch || preset === 'default') return;

    const target: HTMLElement | Window = containerRef?.current || window;

    const handleMove = (e: Event) => {
      const me = e as MouseEvent;
      if (containerRef?.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const x = me.clientX - rect.left;
        const y = me.clientY - rect.top;
        setPos({ x, y, visible: true });
        if (trail) {
          idRef.current += 1;
          setTrailPts((prev) => [...prev.slice(-7), { x, y, id: idRef.current }]);
        }
      } else {
        setPos({ x: me.clientX, y: me.clientY, visible: true });
        if (trail) {
          idRef.current += 1;
          setTrailPts((prev) => [...prev.slice(-7), { x: me.clientX, y: me.clientY, id: idRef.current }]);
        }
      }
    };

    const handleLeave = () => {
      setPos((p) => ({ ...p, visible: false }));
      setTrailPts([]);
    };

    target.addEventListener('mousemove', handleMove);
    target.addEventListener('mouseleave', handleLeave);

    return () => {
      target.removeEventListener('mousemove', handleMove);
      target.removeEventListener('mouseleave', handleLeave);
    };
  }, [preset, trail, containerRef, isTouch]);

  useEffect(() => {
    if (containerRef || preset === 'default' || isTouch) return;
    document.body.style.cursor = 'none';
    return () => {
      document.body.style.cursor = '';
    };
  }, [containerRef, preset, isTouch]);

  if (isTouch || preset === 'default' || !pos.visible) return null;

  const positionClass = containerRef ? 'absolute' : 'fixed';
  const safeCustomUrl =
    preset === 'custom' && isSafeDisplayUrl(resolvedCustomCursor) ? resolveMediaUrl(resolvedCustomCursor) : '';

  return (
    <div className={`pointer-events-none inset-0 z-50 overflow-hidden ${positionClass}`} aria-hidden="true">
      {trail &&
        trailPts.map((pt, idx) => (
          <span
            key={pt.id}
            className="absolute rounded-full"
            style={{
              left: pt.x,
              top: pt.y,
              width: 6,
              height: 6,
              transform: 'translate(-50%, -50%)',
              backgroundColor: accentColor,
              opacity: ((idx + 1) / trailPts.length) * 0.45,
            }}
          />
        ))}

      {preset === 'custom' && safeCustomUrl ? (
        <img
          src={safeCustomUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute h-7 w-7 object-contain"
          style={{ left: pos.x, top: pos.y, transform: 'translate(-4px, -4px)' }}
        />
      ) : preset === 'ring' ? (
        <div
          className="absolute flex items-center justify-center rounded-full"
          style={{
            left: pos.x,
            top: pos.y,
            width: 26,
            height: 26,
            transform: 'translate(-50%, -50%)',
            border: `1.5px solid ${accentColor}`,
            boxShadow: `0 0 12px ${accentColor}55`,
          }}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-white" />
        </div>
      ) : preset === 'dot' ? (
        <div
          className="absolute rounded-full"
          style={{
            left: pos.x,
            top: pos.y,
            width: 10,
            height: 10,
            transform: 'translate(-50%, -50%)',
            backgroundColor: accentColor,
            boxShadow: `0 0 14px ${accentColor}`,
          }}
        />
      ) : preset === 'crosshair' ? (
        <div
          className="absolute"
          style={{ left: pos.x, top: pos.y, width: 22, height: 22, transform: 'translate(-50%, -50%)' }}
        >
          <span
            className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2"
            style={{ backgroundColor: accentColor }}
          />
          <span
            className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2"
            style={{ backgroundColor: accentColor }}
          />
        </div>
      ) : (
        <div
          className="absolute rounded-full"
          style={{
            left: pos.x,
            top: pos.y,
            width: 24,
            height: 24,
            transform: 'translate(-50%, -50%)',
            background: `radial-gradient(circle, ${accentColor}99 0%, ${accentColor}00 70%)`,
          }}
        />
      )}
    </div>
  );
};
