import { useEffect, useState } from 'react';

export function BrandMark({ compact = false, dark = false }: { compact?: boolean; dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <span
        className={`inline-flex items-center justify-center rounded-md px-2 py-1 text-[10px] font-extrabold tracking-[0.06em] text-white ${
          dark ? 'bg-[#B91C1C]' : 'bg-[#0B0D10]'
        }`}
        style={{ fontFamily: 'var(--font-display)' }}
      >
        <span className={dark ? 'text-white' : 'text-white'}>BNI</span>
        <span
          className={`ml-1 inline-block h-1.5 w-1.5 rounded-full ${
            dark ? 'bg-white/80' : 'bg-[#B91C1C]'
          }`}
          aria-hidden="true"
        />
      </span>
      {!compact && (
        <span className="inline-flex items-baseline gap-1.5">
          <span
            className={`text-[15px] font-bold tracking-[-0.025em] ${
              dark ? 'text-white' : 'text-[#0B0D10]'
            }`}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Dance Card
          </span>
          <span
            className={`text-[11px] font-medium tracking-tight ${
              dark ? 'text-white/55' : 'text-[#71717A]'
            }`}
          >
            Project by PixelKey
          </span>
        </span>
      )}
    </span>
  );
}

export function CompletionRing({
  percent,
  size = 64,
  strokeWidth = 5,
  showLabel = true,
  dark = false,
}: {
  percent: number;
  size?: number;
  strokeWidth?: number;
  showLabel?: boolean;
  dark?: boolean;
}) {
  const safePercent = Math.max(0, Math.min(100, Math.round(percent)));
  const [animatedPercent, setAnimatedPercent] = useState(0);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setAnimatedPercent(safePercent);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [safePercent]);

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (animatedPercent / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={`${safePercent}% complete`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={dark ? 'rgba(255,255,255,0.12)' : 'rgba(11,13,16,0.08)'}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={safePercent >= 100 ? (dark ? '#34D399' : '#059669') : '#B91C1C'}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 720ms cubic-bezier(0.22, 1, 0.36, 1), stroke 300ms ease' }}
        />
      </svg>
      {showLabel && (
        <span
          className={`absolute font-mono font-semibold tabular-nums tracking-tight ${
            size >= 76 ? 'text-sm' : 'text-[11px]'
          } ${dark ? 'text-white' : 'text-[#0B0D10]'}`}
        >
          {safePercent}%
        </span>
      )}
    </div>
  );
}

const STATUS_META: Record<
  string,
  { label: string; text: string; pillBg: string; pillBorder: string; dot: string }
> = {
  active: {
    label: 'Published',
    text: 'text-emerald-700',
    pillBg: 'bg-emerald-50/80',
    pillBorder: 'border-emerald-200/80',
    dot: 'bg-emerald-600',
  },
  paid: {
    label: 'Paid',
    text: 'text-emerald-700',
    pillBg: 'bg-emerald-50/80',
    pillBorder: 'border-emerald-200/80',
    dot: 'bg-emerald-600',
  },
  sent: {
    label: 'Sent',
    text: 'text-emerald-700',
    pillBg: 'bg-emerald-50/80',
    pillBorder: 'border-emerald-200/80',
    dot: 'bg-emerald-600',
  },
  payment_pending: {
    label: 'Payment Pending',
    text: 'text-amber-800',
    pillBg: 'bg-amber-50/80',
    pillBorder: 'border-amber-200/80',
    dot: 'bg-amber-600',
  },
  pending: {
    label: 'Pending',
    text: 'text-amber-800',
    pillBg: 'bg-amber-50/80',
    pillBorder: 'border-amber-200/80',
    dot: 'bg-amber-600',
  },
  draft: {
    label: 'Draft',
    text: 'text-[#3F3F46]',
    pillBg: 'bg-[#F4F4F5]',
    pillBorder: 'border-[#E4E4E7]',
    dot: 'bg-[#71717A]',
  },
  expired: {
    label: 'Expired',
    text: 'text-[#991B1B]',
    pillBg: 'bg-[#FEF2F2]',
    pillBorder: 'border-[#FECACA]',
    dot: 'bg-[#B91C1C]',
  },
  failed: {
    label: 'Failed',
    text: 'text-[#991B1B]',
    pillBg: 'bg-[#FEF2F2]',
    pillBorder: 'border-[#FECACA]',
    dot: 'bg-[#B91C1C]',
  },
  not_configured: {
    label: 'Pending Setup',
    text: 'text-[#525866]',
    pillBg: 'bg-[#F4F4F5]',
    pillBorder: 'border-[#E4E4E7]',
    dot: 'bg-[#9CA3AF]',
  },
  not_created: {
    label: 'Not Started',
    text: 'text-[#525866]',
    pillBg: 'bg-[#F4F4F5]',
    pillBorder: 'border-[#E4E4E7]',
    dot: 'bg-[#9CA3AF]',
  },
};

export function StatusText({ status }: { status: string }) {
  const info = STATUS_META[status] || {
    label: status || 'Not Started',
    text: 'text-[#525866]',
    pillBg: 'bg-[#F4F4F5]',
    pillBorder: 'border-[#E4E4E7]',
    dot: 'bg-[#9CA3AF]',
  };
  return (
    <span className={`text-xs font-semibold tracking-tight whitespace-nowrap ${info.text}`}>
      {info.label}
    </span>
  );
}

export function StatusBadge({
  status,
  labelOverride,
  dark = false,
}: {
  status: string;
  labelOverride?: string;
  dark?: boolean;
}) {
  const info = STATUS_META[status] || STATUS_META.not_created;
  if (dark) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-white/85 whitespace-nowrap">
        <span className={`h-1.5 w-1.5 rounded-full ${info.dot}`} aria-hidden="true" />
        {labelOverride || info.label}
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight whitespace-nowrap ${info.pillBg} ${info.pillBorder} ${info.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${info.dot}`} aria-hidden="true" />
      {labelOverride || info.label}
    </span>
  );
}
