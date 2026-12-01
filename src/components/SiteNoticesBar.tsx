import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowUpRight, Bell, Megaphone, X } from 'lucide-react';
import { api } from '../lib/api';
import { PublicSiteContentResponse, SiteContentItem, SiteContentTone } from '../types';

interface Props {
  mode: 'public' | 'dashboard';
  onNavigate: (path: string) => void;
}

const TONE_STYLES: Record<SiteContentTone, string> = {
  accent: 'border-[#168BFF]/35 bg-[#168BFF]/10 text-[#E2E8F0]',
  info: 'border-white/12 bg-[#0F1116] text-[#E2E8F0]',
  success: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-100',
  warning: 'border-amber-500/35 bg-amber-500/10 text-amber-100',
};

const TONE_ACCENT_TEXT: Record<SiteContentTone, string> = {
  accent: 'text-[#60A5FA]',
  info: 'text-[#C4C9D4]',
  success: 'text-emerald-300',
  warning: 'text-amber-300',
};

function isSafeExternalUrl(url: string): boolean {
  return url.startsWith('https://') || url.startsWith('http://');
}

function isSafeInternalPath(url: string): boolean {
  return url.startsWith('/') && !url.startsWith('//') && !url.includes('..');
}

export function SiteNoticesBar({ mode, onNavigate }: Props) {
  const [content, setContent] = useState<PublicSiteContentResponse | null>(null);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    let mounted = true;
    api
      .getPublicSiteContent()
      .then((res) => {
        if (mounted) setContent(res);
      })
      .catch(() => {
        // Ignore non-critical banner fetch failure
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (!content) return null;

  const visibleItems: SiteContentItem[] = content.items
    .filter((item) => {
      if (!item.isActive || dismissedIds.has(item.id)) return false;
      if (mode === 'public') {
        return item.kind === 'announcement' || item.kind === 'banner';
      }
      return true;
    })
    .slice(0, mode === 'public' ? 2 : 3);

  if (!content.maintenanceMode && visibleItems.length === 0) {
    return null;
  }

  const dismiss = (id: string) => {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  return (
    <div className={mode === 'public' ? 'border-b border-white/[0.06] bg-[#0B0C10]' : 'mb-6 space-y-2.5'}>
      <div className={mode === 'public' ? 'mx-auto max-w-6xl space-y-2 px-6 py-3' : 'space-y-2.5'}>
        {content.maintenanceMode && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-100">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div className="min-w-0 flex-1">
              <span className="font-semibold text-amber-200">Maintenance Notice: </span>
              <span>{content.maintenanceMessage}</span>
            </div>
          </div>
        )}

        {visibleItems.map((item) => {
          const Icon = item.kind === 'notification' ? Bell : Megaphone;
          const styleClass = TONE_STYLES[item.tone] || TONE_STYLES.accent;
          const accentClass = TONE_ACCENT_TEXT[item.tone] || TONE_ACCENT_TEXT.accent;
          const hasInternal = isSafeInternalPath(item.linkUrl);
          const hasExternal = isSafeExternalUrl(item.linkUrl);

          return (
            <div
              key={item.id}
              data-site-content-id={item.id}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs ${styleClass}`}
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${accentClass}`} />
                <div className="min-w-0">
                  <span className="font-semibold text-white">{item.title}</span>
                  {item.message && <span className="ml-2 text-[#C4C9D4]">{item.message}</span>}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {item.linkUrl && hasInternal && (
                  <button
                    type="button"
                    onClick={() => onNavigate(item.linkUrl)}
                    className={`inline-flex items-center gap-1 font-medium hover:underline whitespace-nowrap cursor-pointer ${accentClass}`}
                  >
                    <span>{item.linkLabel || 'Open'}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                )}
                {item.linkUrl && !hasInternal && hasExternal && (
                  <a
                    href={item.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1 font-medium hover:underline whitespace-nowrap ${accentClass}`}
                  >
                    <span>{item.linkLabel || 'Learn More'}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  aria-label="Dismiss notice"
                  onClick={() => dismiss(item.id)}
                  className="rounded p-0.5 text-[#7D8596] hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
