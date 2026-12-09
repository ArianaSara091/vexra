import React from 'react';
import { Eye, Music2, ToggleLeft, ToggleRight } from 'lucide-react';
import { ProfileConfig } from '../../types/vexra';

interface WidgetsPanelProps {
  profile: ProfileConfig;
  onChange: (patch: Partial<ProfileConfig>) => void;
}

function WidgetToggle({ enabled, onClick, label }: { enabled: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={label}
      onClick={onClick}
      className={`inline-flex h-10 w-[72px] shrink-0 items-center rounded-full border p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F1116] ${enabled ? 'justify-end border-emerald-400/40 bg-emerald-500/20' : 'justify-start border-white/10 bg-white/[0.06]'}`}
    >
      <span className={`flex h-7 w-7 items-center justify-center rounded-full shadow-sm transition-colors ${enabled ? 'bg-emerald-400 text-[#07110D]' : 'bg-[#687386] text-white'}`}>
        {enabled ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
      </span>
    </button>
  );
}

export function WidgetsPanel({ profile, onChange }: WidgetsPanelProps) {
  const widgets = [
    {
      id: 'views',
      title: 'Profile views',
      description: 'Show the profile view counter on your public VEXRA page.',
      enabled: Boolean(profile.showViews),
      icon: Eye,
      update: () => onChange({ showViews: !profile.showViews }),
    },
    {
      id: 'music',
      title: 'Music player',
      description: 'Display the music player when a track has been added in the Music section.',
      enabled: Boolean(profile.musicVisible),
      icon: Music2,
      update: () => onChange({ musicVisible: !profile.musicVisible }),
    },
  ];

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-white">Profile widgets</h2>
        <p className="mt-1 text-sm leading-6 text-[#9EA6B5]">
          Choose which built-in widgets appear on your public profile. Changes are reflected in the live preview where applicable.
        </p>
      </div>
      <div className="space-y-3">
        {widgets.map(({ id, title, description, enabled, icon: Icon, update }) => (
          <div key={id} className="flex items-center gap-4 rounded-2xl border border-white/10 bg-[#0F1116] p-4 sm:p-5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-[#AEB8C8]">
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-white">{title}</h3>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${enabled ? 'bg-emerald-400/10 text-emerald-300' : 'bg-white/[0.06] text-[#8993A5]'}`}>
                  {enabled ? 'Visible' : 'Hidden'}
                </span>
              </div>
              <p className="mt-1 text-xs leading-5 text-[#9EA6B5]">{description}</p>
            </div>
            <WidgetToggle enabled={enabled} onClick={update} label={`Toggle ${title}`} />
          </div>
        ))}
      </div>
      <p className="text-xs leading-5 text-[#788397]">
        Use Save &amp; Publish to apply your widget visibility settings to your public profile.
      </p>
    </section>
  );
}
