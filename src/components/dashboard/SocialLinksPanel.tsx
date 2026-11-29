import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { SOCIAL_PLATFORMS } from '../../lib/constants';
import { ButtonStyle, CustomButton, SocialLink } from '../../types';
import { BUTTON_ICON_OPTIONS, CustomButtonIcon, SocialPlatformIcon } from '../SocialIcons';

interface Props {
  socialLinks: SocialLink[];
  customButtons: CustomButton[];
  onSocialLinksChange: (links: SocialLink[]) => void;
  onCustomButtonsChange: (buttons: CustomButton[]) => void;
}

export function SocialLinksPanel({
  socialLinks,
  customButtons,
  onSocialLinksChange,
  onCustomButtonsChange,
}: Props) {
  const [savingSocials, setSavingSocials] = useState(false);
  const [savingButtons, setSavingButtons] = useState(false);
  const [socialStatus, setSocialStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [buttonStatus, setButtonStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add social link
  const addSocialLink = () => {
    const newItem: SocialLink = {
      id: `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      platform: 'discord',
      url: 'https://discord.com',
      label: '',
      sortOrder: socialLinks.length,
      enabled: true,
      clicksCount: 0,
    };
    onSocialLinksChange([...socialLinks, newItem]);
  };

  const updateSocial = (idx: number, patch: Partial<SocialLink>) => {
    const next = socialLinks.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    onSocialLinksChange(next);
  };

  const moveSocial = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= socialLinks.length) return;
    const next = [...socialLinks];
    [next[idx], next[target]] = [next[target], next[idx]];
    onSocialLinksChange(next.map((item, i) => ({ ...item, sortOrder: i })));
  };

  const removeSocial = (idx: number) => {
    onSocialLinksChange(socialLinks.filter((_, i) => i !== idx));
  };

  const saveSocials = async () => {
    setSavingSocials(true);
    setSocialStatus(null);
    try {
      const res = await api.saveSocialLinks(socialLinks);
      onSocialLinksChange(res.socialLinks);
      setSocialStatus({ type: 'ok', text: 'Social links saved.' });
    } catch (err) {
      setSocialStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save social links.',
      });
    } finally {
      setSavingSocials(false);
    }
  };

  // Add custom button
  const addCustomButton = () => {
    const newBtn: CustomButton = {
      id: `temp-btn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: 'Portfolio',
      subtitle: 'Latest work & releases',
      url: 'https://vexra.wtf',
      icon: 'globe',
      style: 'glass',
      sortOrder: customButtons.length,
      enabled: true,
      clicksCount: 0,
    };
    onCustomButtonsChange([...customButtons, newBtn]);
  };

  const updateButton = (idx: number, patch: Partial<CustomButton>) => {
    const next = customButtons.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    onCustomButtonsChange(next);
  };

  const moveButton = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= customButtons.length) return;
    const next = [...customButtons];
    [next[idx], next[target]] = [next[target], next[idx]];
    onCustomButtonsChange(next.map((item, i) => ({ ...item, sortOrder: i })));
  };

  const removeButton = (idx: number) => {
    onCustomButtonsChange(customButtons.filter((_, i) => i !== idx));
  };

  const saveButtons = async () => {
    setSavingButtons(true);
    setButtonStatus(null);
    try {
      const res = await api.saveCustomButtons(customButtons);
      onCustomButtonsChange(res.customButtons);
      setButtonStatus({ type: 'ok', text: 'Custom buttons saved.' });
    } catch (err) {
      setButtonStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save custom buttons.',
      });
    } finally {
      setSavingButtons(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Social Media Icons */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">Social Media Links</h2>
            <p className="mt-1 text-xs text-[#9EA6B5]">
              Compact icon row rendered below your biography with click tracking.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={addSocialLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-white/[0.09]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Social
            </button>
            <button
              type="button"
              disabled={savingSocials}
              onClick={saveSocials}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#168BFF] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2A96FF] disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {savingSocials ? 'Saving...' : 'Save Socials'}
            </button>
          </div>
        </div>

        {socialStatus && (
          <p className={`text-xs ${socialStatus.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'}`}>
            {socialStatus.text}
          </p>
        )}

        {socialLinks.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/12 bg-[#080808] p-6 text-center">
            <p className="text-xs text-[#9EA6B5]">No social links added yet.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {socialLinks.map((link, idx) => (
              <div
                key={link.id}
                className="flex flex-col gap-3 rounded-lg border border-white/[0.08] bg-[#080808] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#0F1116] text-[#C4C9D4]">
                      <SocialPlatformIcon platform={link.platform} className="h-4 w-4" />
                    </span>
                    <select
                      value={link.platform}
                      onChange={(e) => updateSocial(idx, { platform: e.target.value })}
                      className="rounded-lg border border-white/12 bg-[#0F1116] px-2.5 py-1.5 text-xs text-white focus:border-[#168BFF] focus:outline-none"
                    >
                      {SOCIAL_PLATFORMS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                    <span className="font-mono-tabular text-[11px] text-[#7D8596]">
                      {link.clicksCount} clicks
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label className="mr-2 flex cursor-pointer items-center gap-1.5 text-xs text-[#9EA6B5]">
                      <input
                        type="checkbox"
                        checked={link.enabled}
                        onChange={(e) => updateSocial(idx, { enabled: e.target.checked })}
                        className="accent-[#168BFF]"
                      />
                      Visible
                    </label>
                    <button
                      type="button"
                      onClick={() => moveSocial(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Move up"
                      className="rounded-md border border-white/10 p-1.5 text-[#9EA6B5] hover:text-white disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSocial(idx, 1)}
                      disabled={idx === socialLinks.length - 1}
                      aria-label="Move down"
                      className="rounded-md border border-white/10 p-1.5 text-[#9EA6B5] hover:text-white disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSocial(idx)}
                      aria-label="Delete link"
                      className="rounded-md border border-white/10 p-1.5 text-[#9EA6B5] hover:border-rose-500/40 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <input
                    type="text"
                    maxLength={48}
                    value={link.label}
                    onChange={(e) => updateSocial(idx, { label: e.target.value })}
                    placeholder="Tooltip label (optional)"
                    className="rounded-lg border border-white/10 bg-[#0F1116] px-3 py-2 text-xs text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                  />
                  <input
                    type="url"
                    value={link.url}
                    onChange={(e) => updateSocial(idx, { url: e.target.value })}
                    placeholder="https://..."
                    className="sm:col-span-2 rounded-lg border border-white/10 bg-[#0F1116] px-3 py-2 font-mono-tabular text-xs text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Custom Action Buttons */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0F1116] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">Custom Action Buttons</h2>
            <p className="mt-1 text-xs text-[#9EA6B5]">
              Full-width interactive link cards with custom icons, subtitles, and styles.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={addCustomButton}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-white/[0.09]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Button
            </button>
            <button
              type="button"
              disabled={savingButtons}
              onClick={saveButtons}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#168BFF] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2A96FF] disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {savingButtons ? 'Saving...' : 'Save Buttons'}
            </button>
          </div>
        </div>

        {buttonStatus && (
          <p className={`text-xs ${buttonStatus.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'}`}>
            {buttonStatus.text}
          </p>
        )}

        {customButtons.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/12 bg-[#080808] p-6 text-center">
            <p className="text-xs text-[#9EA6B5]">No custom buttons added yet.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {customButtons.map((btn, idx) => (
              <div
                key={btn.id}
                className="flex flex-col gap-3 rounded-lg border border-white/[0.08] bg-[#080808] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#0F1116] text-[#C4C9D4]">
                      <CustomButtonIcon icon={btn.icon} className="h-4 w-4" />
                    </span>
                    <select
                      value={btn.icon}
                      onChange={(e) => updateButton(idx, { icon: e.target.value })}
                      className="rounded-lg border border-white/12 bg-[#0F1116] px-2.5 py-1.5 text-xs text-white focus:border-[#168BFF] focus:outline-none"
                    >
                      {BUTTON_ICON_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={btn.style}
                      onChange={(e) => updateButton(idx, { style: e.target.value as ButtonStyle })}
                      className="rounded-lg border border-white/12 bg-[#0F1116] px-2.5 py-1.5 text-xs text-white focus:border-[#168BFF] focus:outline-none"
                    >
                      <option value="glass">Glass</option>
                      <option value="solid">Solid Accent</option>
                      <option value="outline">Outline</option>
                    </select>
                    <span className="font-mono-tabular text-[11px] text-[#7D8596]">
                      {btn.clicksCount} clicks
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label className="mr-2 flex cursor-pointer items-center gap-1.5 text-xs text-[#9EA6B5]">
                      <input
                        type="checkbox"
                        checked={btn.enabled}
                        onChange={(e) => updateButton(idx, { enabled: e.target.checked })}
                        className="accent-[#168BFF]"
                      />
                      Visible
                    </label>
                    <button
                      type="button"
                      onClick={() => moveButton(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Move up"
                      className="rounded-md border border-white/10 p-1.5 text-[#9EA6B5] hover:text-white disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveButton(idx, 1)}
                      disabled={idx === customButtons.length - 1}
                      aria-label="Move down"
                      className="rounded-md border border-white/10 p-1.5 text-[#9EA6B5] hover:text-white disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeButton(idx)}
                      aria-label="Delete button"
                      className="rounded-md border border-white/10 p-1.5 text-[#9EA6B5] hover:border-rose-500/40 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    maxLength={60}
                    value={btn.title}
                    onChange={(e) => updateButton(idx, { title: e.target.value })}
                    placeholder="Button title"
                    className="rounded-lg border border-white/10 bg-[#0F1116] px-3 py-2 text-xs text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                  />
                  <input
                    type="text"
                    maxLength={80}
                    value={btn.subtitle}
                    onChange={(e) => updateButton(idx, { subtitle: e.target.value })}
                    placeholder="Subtitle (optional)"
                    className="rounded-lg border border-white/10 bg-[#0F1116] px-3 py-2 text-xs text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                  />
                </div>
                <input
                  type="url"
                  value={btn.url}
                  onChange={(e) => updateButton(idx, { url: e.target.value })}
                  placeholder="https://..."
                  className="rounded-lg border border-white/10 bg-[#0F1116] px-3 py-2 font-mono-tabular text-xs text-white placeholder-[#5B6374] focus:border-[#168BFF] focus:outline-none"
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
