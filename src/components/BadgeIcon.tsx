import React, { useMemo } from 'react';

interface BadgeIconProps {
  svgIcon: string;
  name: string;
  className?: string;
}

function toSafeSvgDataUri(rawSvg: string): string | null {
  if (!rawSvg || typeof rawSvg !== 'string') return null;
  const trimmed = rawSvg.trim();
  if (!/^<svg\b/i.test(trimmed) || !/<\/svg>\s*$/i.test(trimmed)) {
    return null;
  }
  const withXmlns = /\bxmlns\s*=/i.test(trimmed.slice(0, trimmed.indexOf('>') + 1))
    ? trimmed
    : trimmed.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(withXmlns)}`;
}

export const BadgeIcon: React.FC<BadgeIconProps> = ({ svgIcon, name, className = 'h-5 w-5' }) => {
  const dataUri = useMemo(() => toSafeSvgDataUri(svgIcon), [svgIcon]);

  if (!dataUri) {
    return (
      <span
        aria-label={name}
        className={`inline-flex items-center justify-center text-xs font-semibold text-white/80 ${className}`}
      >
        {name.slice(0, 1).toUpperCase()}
      </span>
    );
  }

  return (
    <img
      src={dataUri}
      alt={name}
      draggable={false}
      className={`select-none object-contain ${className}`}
    />
  );
};
