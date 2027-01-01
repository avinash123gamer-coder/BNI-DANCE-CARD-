import { Check, Palette, RotateCcw } from 'lucide-react';
import {
  COLOR_PALETTE_PRESETS,
  DEFAULT_COLOR_PALETTE,
  sanitizePalette,
  type PalettePreset,
} from '../lib/colorPalette.ts';
import type { CardColorPalette } from '../shared/types.ts';

interface ColorPalettePickerProps {
  value: CardColorPalette;
  onChange: (palette: CardColorPalette) => void;
  compact?: boolean;
  subtitle?: string;
}

export function ColorPalettePicker({
  value,
  onChange,
  compact = false,
  subtitle,
}: ColorPalettePickerProps) {
  const active = sanitizePalette(value);

  const handlePresetClick = (preset: PalettePreset) => {
    onChange({
      primary: preset.primary,
      background: preset.background,
      presetId: preset.id,
    });
  };

  const handlePrimaryChange = (hex: string) => {
    onChange({
      primary: hex.toUpperCase(),
      background: active.background,
      presetId: 'custom',
    });
  };

  const handleBackgroundChange = (hex: string) => {
    onChange({
      primary: active.primary,
      background: hex.toUpperCase(),
      presetId: 'custom',
    });
  };

  const isDefault =
    active.primary.toUpperCase() === DEFAULT_COLOR_PALETTE.primary &&
    active.background.toUpperCase() === DEFAULT_COLOR_PALETTE.background;

  return (
    <div
      className={`rounded-2xl border border-[#E5E7EB] bg-white ${
        compact ? 'p-3.5' : 'p-4 sm:p-5'
      } shadow-[0_8px_24px_-18px_rgba(11,13,16,0.12)]`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-black/[0.08]"
            style={{ backgroundColor: `${active.primary}15`, color: active.primary }}
          >
            <Palette className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className={`${compact ? 'text-xs' : 'text-sm'} font-bold tracking-[-0.015em] text-[#0B0D10]`}>
              Color Palette
            </h3>
            {subtitle && !compact && (
              <p className="text-[11.5px] text-[#64748B] truncate sm:whitespace-normal">{subtitle}</p>
            )}
          </div>
        </div>

        {!isDefault && (
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_COLOR_PALETTE })}
            className="btn-tactile inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-1 text-[11px] font-semibold text-[#3F3F46] hover:border-[#B91C1C]/35 hover:text-[#B91C1C] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>

      {/* Quick Preset Swatches */}
      <div
        className={`mt-3.5 grid gap-2 ${
          compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
        }`}
      >
        {COLOR_PALETTE_PRESETS.map((preset) => {
          const isSelected =
            active.primary.toUpperCase() === preset.primary.toUpperCase() &&
            active.background.toUpperCase() === preset.background.toUpperCase();

          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handlePresetClick(preset)}
              className={`btn-tactile flex min-h-[44px] items-center gap-2 rounded-xl border px-2.5 py-2 text-left cursor-pointer transition-all ${
                isSelected
                  ? 'border-[#0B0D10] bg-[#FAFAFA] ring-2 ring-black/10'
                  : 'border-[#E5E7EB] bg-white hover:border-black/25 hover:bg-[#FAFAFA]'
              }`}
            >
              <span className="relative flex h-6 w-6 shrink-0 overflow-hidden rounded-full border border-black/15">
                <span className="h-full w-1/2" style={{ backgroundColor: preset.primary }} />
                <span className="h-full w-1/2" style={{ backgroundColor: preset.background }} />
                {isSelected && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white">
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                )}
              </span>
              <span className="min-w-0 truncate text-[11px] font-semibold text-[#111827]">
                {preset.name}
              </span>
            </button>
          );
        })}
      </div>

      {/* Custom Color Pickers: Primary Accent & Background / Surface */}
      <div
        className={`mt-3.5 grid gap-2.5 border-t border-[#F1F5F9] pt-3.5 ${
          compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'
        }`}
      >
        <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 hover:border-black/25 transition-colors">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-[#111827]">Primary Accent</div>
            <div className="font-mono text-[10.5px] text-[#64748B] uppercase tabular-nums">
              {active.primary}
            </div>
          </div>
          <div className="relative flex items-center shrink-0">
            <input
              type="color"
              value={active.primary}
              onChange={(e) => handlePrimaryChange(e.target.value)}
              aria-label="Primary Accent Color"
              className="h-8 w-10 cursor-pointer rounded-lg border border-black/15 bg-transparent p-0.5"
            />
          </div>
        </label>

        <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-2 hover:border-black/25 transition-colors">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-[#111827]">Background / Surface</div>
            <div className="font-mono text-[10.5px] text-[#64748B] uppercase tabular-nums">
              {active.background}
            </div>
          </div>
          <div className="relative flex items-center shrink-0">
            <input
              type="color"
              value={active.background}
              onChange={(e) => handleBackgroundChange(e.target.value)}
              aria-label="Background Surface Color"
              className="h-8 w-10 cursor-pointer rounded-lg border border-black/15 bg-transparent p-0.5"
            />
          </div>
        </label>
      </div>
    </div>
  );
}
