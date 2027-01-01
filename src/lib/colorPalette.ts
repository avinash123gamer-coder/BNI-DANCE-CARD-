import type { CSSProperties } from 'react';
import type { CardColorPalette } from '../shared/types.ts';

export interface PalettePreset {
  id: string;
  name: string;
  primary: string;
  background: string;
}

export const DEFAULT_COLOR_PALETTE: CardColorPalette = {
  primary: '#B91C1C',
  background: '#FFFFFF',
  presetId: 'red-white',
};

export const COLOR_PALETTE_PRESETS: PalettePreset[] = [
  { id: 'red-white', name: 'Red & White', primary: '#B91C1C', background: '#FFFFFF' },
  { id: 'royal-blue', name: 'Royal Blue', primary: '#1D4ED8', background: '#FFFFFF' },
  { id: 'emerald', name: 'Emerald', primary: '#047857', background: '#FFFFFF' },
  { id: 'obsidian-gold', name: 'Obsidian & Gold', primary: '#D97706', background: '#0F1117' },
  { id: 'purple', name: 'Royal Purple', primary: '#6D28D9', background: '#FFFFFF' },
  { id: 'teal', name: 'Teal', primary: '#0F766E', background: '#FFFFFF' },
];

const PALETTE_STORAGE_KEY = 'bni_dc_color_palette_v1';

interface RGB {
  r: number;
  g: number;
  b: number;
}

function normalizeHex(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return `#${cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('')}`.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return fallback;
}

function hexToRgb(hex: string): RGB {
  const safe = normalizeHex(hex, '#B91C1C').slice(1);
  return {
    r: Number.parseInt(safe.slice(0, 2), 16),
    g: Number.parseInt(safe.slice(2, 4), 16),
    b: Number.parseInt(safe.slice(4, 6), 16),
  };
}

function rgbToHex({ r, g, b }: RGB): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`.toUpperCase();
}

function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex({
    r: a.r * (1 - w) + b.r * w,
    g: a.g * (1 - w) + b.g * w,
    b: a.b * (1 - w) + b.b * w,
  });
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Relative luminance per WCAG 2.1 */
function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function isDarkColor(hex: string): boolean {
  return relativeLuminance(hex) < 0.34;
}

export function getReadableTextColor(bgHex: string): string {
  return relativeLuminance(bgHex) > 0.42 ? '#0F172A' : '#FFFFFF';
}

export function sanitizePalette(input?: Partial<CardColorPalette> | null): CardColorPalette {
  return {
    primary: normalizeHex(input?.primary, DEFAULT_COLOR_PALETTE.primary),
    background: normalizeHex(input?.background, DEFAULT_COLOR_PALETTE.background),
    presetId: input?.presetId,
  };
}

export function loadSavedPalette(): CardColorPalette {
  if (typeof window === 'undefined') return DEFAULT_COLOR_PALETTE;
  try {
    const raw = window.localStorage.getItem(PALETTE_STORAGE_KEY);
    if (!raw) return DEFAULT_COLOR_PALETTE;
    return sanitizePalette(JSON.parse(raw) as Partial<CardColorPalette>);
  } catch {
    return DEFAULT_COLOR_PALETTE;
  }
}

export function savePaletteToLocalStorage(palette: CardColorPalette): CardColorPalette {
  const clean = sanitizePalette(palette);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(PALETTE_STORAGE_KEY, JSON.stringify(clean));
  }
  return clean;
}

/**
 * Generates a complete CSS variable dictionary for DanceCardTemplate.
 * Adapts automatically to both light and dark surface colors with readable WCAG contrast.
 */
export function buildPaletteCssVars(input?: Partial<CardColorPalette> | null): CSSProperties {
  const { primary, background } = sanitizePalette(input);
  const darkBg = isDarkColor(background);

  const primaryHover = mixHex(primary, darkBg ? '#FFFFFF' : '#000000', darkBg ? 0.14 : 0.18);
  const primaryLight = mixHex(primary, '#FFFFFF', 0.22);
  const primaryDark = mixHex(primary, '#000000', 0.32);

  // Accent text color readable against surface background
  const accentText = darkBg
    ? mixHex(primary, '#FFFFFF', 0.45)
    : relativeLuminance(primary) > 0.52
      ? mixHex(primary, '#000000', 0.48)
      : primary;

  const btnText = getReadableTextColor(primary);
  const bannerMid = primary;
  const bannerStart = mixHex(primary, '#000000', 0.26);
  const bannerEnd = mixHex(primary, darkBg ? '#FFFFFF' : '#EF4444', 0.16);
  const bannerText = getReadableTextColor(bannerMid);

  const surfaceBg = darkBg ? mixHex(background, '#FFFFFF', 0.055) : '#FFFFFF';
  const surfaceSoftBg = darkBg ? mixHex(background, '#FFFFFF', 0.095) : mixHex(background, primary, 0.025);
  const outerBorder = darkBg ? 'rgba(255, 255, 255, 0.11)' : mixHex(background, '#0F172A', 0.11);
  const surfaceBorder = darkBg ? 'rgba(255, 255, 255, 0.1)' : mixHex(background, '#0F172A', 0.1);
  const surfaceDivider = darkBg ? 'rgba(255, 255, 255, 0.09)' : mixHex(background, '#0F172A', 0.07);

  const textPrimary = darkBg ? '#F8FAFC' : '#111827';
  const textBody = darkBg ? '#D4D4D8' : '#374151';
  const textMuted = darkBg ? '#A1A1AA' : '#64748B';

  const primarySoft = darkBg ? rgba(primary, 0.16) : mixHex(background, primary, 0.075);
  const heroGradient = darkBg
    ? `linear-gradient(135deg, ${mixHex(background, primary, 0.22)} 0%, ${mixHex(background, '#FFFFFF', 0.03)} 56%, ${mixHex(background, primary, 0.28)} 100%)`
    : `linear-gradient(135deg, ${mixHex(background, primary, 0.075)} 0%, ${mixHex(background, '#FFFFFF', 0.72)} 54%, ${mixHex(background, primary, 0.14)} 100%)`;

  const cardBorder = darkBg ? rgba(primaryLight, 0.34) : mixHex(background, primary, 0.28);
  const infoCardBorder = darkBg ? rgba(primaryLight, 0.36) : mixHex(background, primary, 0.36);

  const calloutStart = mixHex('#0D0D10', primary, 0.24);
  const calloutMid = mixHex('#0B0D10', primary, 0.09);
  const calloutEnd = '#0B0D10';
  const calloutHighlight = mixHex(primary, '#FFFFFF', 0.56);

  const gridLine = darkBg ? 'rgba(255, 255, 255, 0.045)' : 'rgba(203, 213, 225, 0.52)';
  const watermarkColor = darkBg ? rgba(primaryLight, 0.08) : rgba(primary, 0.06);

  const chipBg = darkBg ? mixHex(background, '#FFFFFF', 0.085) : '#FFFFFF';
  const chipBorder = darkBg ? 'rgba(255, 255, 255, 0.14)' : outerBorder;
  const chipText = darkBg ? '#E4E4E7' : '#1F2937';

  const accentChipBg = darkBg ? rgba(primary, 0.18) : mixHex(background, primary, 0.08);
  const accentChipBorder = cardBorder;

  const vars: Record<string, string> = {
    '--card-primary': primary,
    '--card-primary-hover': primaryHover,
    '--card-primary-light': primaryLight,
    '--card-primary-dark': primaryDark,
    '--card-primary-soft': primarySoft,
    '--card-primary-text': accentText,
    '--card-btn-text': btnText,
    '--card-bg': background,
    '--card-surface': surfaceBg,
    '--card-surface-soft': surfaceSoftBg,
    '--card-outer-border': outerBorder,
    '--card-surface-border': surfaceBorder,
    '--card-divider': surfaceDivider,
    '--card-border': cardBorder,
    '--card-info-border': infoCardBorder,
    '--card-text': textPrimary,
    '--card-body': textBody,
    '--card-muted': textMuted,
    '--card-hero-bg': heroGradient,
    '--card-grid-line': gridLine,
    '--card-watermark': watermarkColor,
    '--card-blob-bg': `linear-gradient(135deg, ${primaryLight} 0%, ${primary} 56%, ${primaryDark} 100%)`,
    '--card-blob-shadow': `0 22px 44px -18px ${rgba(primary, 0.48)}`,
    '--card-callout-bg': `linear-gradient(135deg, ${calloutStart} 0%, ${calloutMid} 56%, ${calloutEnd} 100%)`,
    '--card-callout-highlight': calloutHighlight,
    '--card-banner-bg': `linear-gradient(90deg, ${bannerStart} 0%, ${bannerMid} 52%, ${bannerEnd} 100%)`,
    '--card-banner-text': bannerText,
    '--card-banner-shadow': `0 14px 30px -14px ${rgba(primary, 0.46)}`,
    '--card-share-bg': calloutStart,
    '--card-badge-bg': darkBg ? mixHex(background, '#FFFFFF', 0.09) : '#FFFFFF',
    '--card-badge-text': darkBg ? '#F8FAFC' : '#111827',
    '--card-chip-bg': chipBg,
    '--card-chip-border': chipBorder,
    '--card-chip-text': chipText,
    '--card-accent-chip-bg': accentChipBg,
    '--card-accent-chip-border': accentChipBorder,
    '--card-footer-bg': darkBg ? mixHex(background, '#000000', 0.16) : rgba(background, 0.94),
  };

  return vars as CSSProperties;
}
