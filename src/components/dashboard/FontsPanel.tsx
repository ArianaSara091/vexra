import React from 'react';
import { PROFILE_FONTS, ProfileConfig } from '../../types/vexra';

interface Props {
  profile: ProfileConfig;
  onChange: (patch: Partial<ProfileConfig>) => void;
}

export function FontsPanel({ profile, onChange }: Props) {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5">
      <h2 className="text-sm font-semibold text-white">Profile Typography</h2>
      <p className="mt-1 text-xs text-[#9EA6B5]">
        Select the typeface applied across your public profile name, bio, and buttons.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {PROFILE_FONTS.map((font) => {
          const active = profile.fontFamily === font.name;
          return (
            <button
              key={font.name}
              type="button"
              onClick={() => onChange({ fontFamily: font.name })}
              className={`flex flex-col items-start rounded-xl border p-4 text-left transition-colors ${
                active
                  ? 'border-[#168BFF] bg-[#168BFF]/10'
                  : 'border-white/[0.08] bg-[#080808] hover:border-white/20'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-xs text-[#9EA6B5]">{font.style}</span>
                {active && <span className="text-[11px] font-medium text-[#168BFF]">Active</span>}
              </div>
              <div
                style={{ fontFamily: `'${font.name}', sans-serif` }}
                className="mt-2 text-xl font-semibold text-white"
              >
                {profile.displayName || profile.username}
              </div>
              <div
                style={{ fontFamily: `'${font.name}', sans-serif` }}
                className="mt-0.5 text-xs text-[#9EA6B5]"
              >
                {font.label} — vexra.wtf/{profile.username}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
