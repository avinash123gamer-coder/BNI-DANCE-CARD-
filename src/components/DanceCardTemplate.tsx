import { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Share2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  CardColorPalette,
  DanceCardRecord,
  JourneyStat,
  PortfolioItem,
  ServiceItem,
} from '../shared/types.ts';
import { DEMO_ASSETS } from '../lib/demoAssets.ts';
import { buildPaletteCssVars, DEFAULT_COLOR_PALETTE } from '../lib/colorPalette.ts';
import { SafeImage } from './SafeImage.tsx';

interface DanceCardTemplateProps {
  card: DanceCardRecord;
  isPreview?: boolean;
  fullPage?: boolean;
  compact?: boolean;
  /** Live override from the ColorPalettePicker */
  paletteOverride?: CardColorPalette | null;
}

function escapeVCard(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replaceAll('\n', '\\n');
}

function safeHttpUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function splitToBullets(raw?: string): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(/\n|•|·/)
    .map((item) => item.trim().replace(/^[-*]\s*/, ''))
    .filter(Boolean);
}

function splitTags(raw?: string): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(/,|·|\|/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 8);
}

export function DanceCardTemplate({
  card,
  isPreview = false,
  fullPage = false,
  compact = false,
  paletteOverride = null,
}: DanceCardTemplateProps) {
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const activePalette =
    paletteOverride || card.personalInformation?.colorPalette || DEFAULT_COLOR_PALETTE;
  const cssVars = buildPaletteCssVars(activePalette);

  const ownerName = (card.owner?.fullName || 'BNI Member').trim();
  const nameParts = ownerName.split(/\s+/);
  const firstNameLine = nameParts.length > 1 ? nameParts[0] : ownerName;
  const lastNameLine = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';

  const personal = card.personalInformation || {};
  const business = card.businessInformation || {};
  const family = card.familyInformation || {};
  const interests = card.personalInterests || {};
  const prof = card.professionalProfile || {};
  const net = card.networkingInformation || {};

  const mobile = (net.contactMobile || card.owner?.mobile || '').trim();
  const email = (net.contactEmail || card.owner?.email || '').trim();
  const phoneHref = mobile ? `tel:${mobile.replace(/[^\d+]/g, '')}` : null;
  const mailHref = email ? `mailto:${email}` : null;
  const whatsappDigits = mobile.replace(/\D/g, '');
  const whatsappHref =
    whatsappDigits.length >= 10
      ? `https://wa.me/${whatsappDigits.length === 10 ? `91${whatsappDigits}` : whatsappDigits}`
      : null;
  const mapsHref = net.officeAddress?.trim()
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(net.officeAddress.trim())}`
    : null;
  const sanitizedWebsite = safeHttpUrl(business.website);

  const shareUrl =
    typeof window !== 'undefined' && card.domain?.subdomain
      ? `${window.location.origin}/card/${card.domain.subdomain}`
      : card.domain?.fullUrl
        ? `https://${card.domain.fullUrl}`
        : typeof window !== 'undefined'
          ? window.location.href
          : '';
  const publicRoute = card.domain?.subdomain ? `/card/${card.domain.subdomain}` : shareUrl;
  const displayDomain = card.domain?.fullUrl || shareUrl.replace(/^https?:\/\//, '');

  const copyText = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSaveContact = () => {
    if (isPreview) return;
    const lines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${escapeVCard(ownerName)}`,
      business.companyName ? `ORG:${escapeVCard(business.companyName)}` : '',
      business.designation ? `TITLE:${escapeVCard(business.designation)}` : '',
      mobile ? `TEL;TYPE=CELL:${escapeVCard(mobile)}` : '',
      email ? `EMAIL:${escapeVCard(email)}` : '',
      sanitizedWebsite ? `URL:${escapeVCard(sanitizedWebsite)}` : '',
      net.officeAddress ? `ADR;TYPE=WORK:;;${escapeVCard(net.officeAddress)};;;;` : '',
      business.businessCategory ? `NOTE:${escapeVCard(`BNI Dance Card — ${business.businessCategory}`)}` : '',
      'END:VCARD',
    ].filter(Boolean);

    const blob = new Blob([lines.join('\r\n')], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ownerName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bni-member'}.vcf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleShare = async () => {
    if (isPreview) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${ownerName} — BNI Dance Card`,
          text: [business.designation, business.companyName].filter(Boolean).join(' · ') || 'BNI Digital Dance Card',
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to direct-link share modal
      }
    }
    setShareOpen(true);
  };

  // --- Data Normalization for Exact Reference Sections ---
  const heroRole = [business.designation, business.companyName].filter(Boolean).join(', ');
  const heroPill = [business.businessCategory?.trim(), business.chapterName?.trim()]
    .filter(Boolean)
    .join(' | ');
  const heroTagline = personal.tagline?.trim() || personal.introduction?.trim() || '';

  const floatingTopBadge = [business.yearsInBusiness?.trim(), business.companyName?.trim()]
    .filter(Boolean)
    .join(' · ');
  const floatingBottomBadge = heroRole || business.businessCategory?.trim() || '';

  // 2. Journey Stats (up to 4 cards)
  const journeyStats: JourneyStat[] = (() => {
    const custom = (prof.journeyStats || []).filter((s) => s.value?.trim() || s.label?.trim());
    if (custom.length > 0) return custom.slice(0, 4);
    const derived: JourneyStat[] = [];
    if (business.yearsInBusiness?.trim()) {
      const match = business.yearsInBusiness.match(/[\d+]+\+?/);
      derived.push({ value: match ? match[0] : business.yearsInBusiness, label: 'Years in business' });
    }
    if ((prof.topCustomers || []).filter(Boolean).length > 0) {
      derived.push({ value: `${prof.topCustomers!.filter(Boolean).length}+`, label: 'Key clients' });
    }
    if ((prof.skills || []).filter(Boolean).length > 0) {
      derived.push({ value: `${prof.skills!.filter(Boolean).length}`, label: 'Core skills' });
    }
    if ((net.contactSphere || []).filter((c) => c.category?.trim()).length > 0) {
      derived.push({
        value: `${net.contactSphere!.filter((c) => c.category?.trim()).length}`,
        label: 'Power team links',
      });
    }
    return derived.slice(0, 4);
  })();

  // 3. Split Label + Pill-Bordered Info Cards
  const businessRows = [
    business.companyName?.trim() ? { label: 'Company Name', value: business.companyName } : null,
    business.yearsInBusiness?.trim() ? { label: 'Years in Business', value: business.yearsInBusiness } : null,
    business.officeLocation?.trim() ? { label: 'Location', value: business.officeLocation } : null,
    business.businessCategory?.trim() ? { label: 'Category', value: business.businessCategory } : null,
    business.chapterName?.trim() ? { label: 'Chapter', value: business.chapterName } : null,
    sanitizedWebsite
      ? {
          label: 'Website',
          value: sanitizedWebsite.replace(/^https?:\/\//, '').replace(/\/$/, ''),
          href: sanitizedWebsite,
        }
      : null,
  ].filter(Boolean) as { label: string; value: string; href?: string }[];

  const familyRows = [
    family.spouseName?.trim() ? { label: 'Spouse', value: family.spouseName } : null,
    family.childrenNames?.trim() ? { label: 'Kids / Children', value: family.childrenNames } : null,
    family.motherName?.trim() ? { label: "Mother's Name", value: family.motherName } : null,
    family.fatherName?.trim() ? { label: "Father's Name", value: family.fatherName } : null,
  ].filter(Boolean) as { label: string; value: string }[];

  const personalRows = [
    interests.keyToSuccess?.trim() ? { label: 'Key to Success', value: interests.keyToSuccess } : null,
    interests.hobbies?.trim() ? { label: 'Hobbies', value: interests.hobbies } : null,
    interests.burningDesire?.trim() ? { label: 'Burning Desire', value: interests.burningDesire } : null,
    interests.unknownFact?.trim() ? { label: 'Something no one knows', value: interests.unknownFact } : null,
  ].filter(Boolean) as { label: string; value: string }[];

  const gainsRows = [
    prof.professionalGoal?.trim() ? { label: 'Goal', value: prof.professionalGoal } : null,
    prof.accomplishments?.trim() ? { label: 'Accomplishments', value: prof.accomplishments } : null,
    prof.activitiesInterests?.trim() ? { label: 'Activities & Interests', value: prof.activitiesInterests } : null,
    prof.networks?.trim() ? { label: 'Networks', value: prof.networks } : null,
  ].filter(Boolean) as { label: string; value: string }[];

  // 4. Who to refer me to
  const referralTriggers: string[] = (() => {
    const custom = (net.referralTriggers || []).map((tItem) => tItem.trim()).filter(Boolean);
    if (custom.length > 0) return custom;
    return [...splitToBullets(net.specificReferrals), ...splitToBullets(net.targetConnections)].slice(0, 5);
  })();
  const hasReferralCallout = Boolean(
    net.helpfulIntroductions?.trim() ||
      net.referralHookPrimary?.trim() ||
      net.referralHookSecondary?.trim(),
  );
  const hasWhoToRefer = referralTriggers.length > 0 || hasReferralCallout;

  // 5. Top Services & Skills
  const services: ServiceItem[] = (() => {
    const custom = (prof.services || []).filter((s) => s.title?.trim());
    if (custom.length > 0) return custom;
    return (prof.strengths || [])
      .map((s) => s.trim())
      .filter(Boolean)
      .map((title) => ({ title }));
  })();
  const skills = (prof.skills || []).map((s) => s.trim()).filter(Boolean);
  const hasServicesSection = services.length > 0 || skills.length > 0;

  // 6. Our Work Portfolio Grid
  const isShowcase = card.id === 'showcase-rohan-deshmukh';
  const portfolio: PortfolioItem[] = (prof.portfolio || []).filter((p) => p.title?.trim());

  // 7. Outside the Studio
  const accomplishmentsList: string[] = (() => {
    const custom = (prof.accomplishmentsList || []).map((x) => x.trim()).filter(Boolean);
    if (custom.length > 0) return custom;
    return splitToBullets(prof.accomplishments);
  })();
  const networksList: string[] = (() => {
    const custom = (prof.networksList || []).map((x) => x.trim()).filter(Boolean);
    if (custom.length > 0) return custom;
    return splitToBullets(prof.networks);
  })();
  const interestsTags: string[] = (() => {
    const custom = (interests.interestsTags || []).map((x) => x.trim()).filter(Boolean);
    if (custom.length > 0) return custom;
    return splitTags(interests.hobbies);
  })();
  const signatureQuote =
    interests.signatureQuote?.trim() ||
    interests.unknownFact?.trim() ||
    interests.burningDesire?.trim() ||
    '';

  const hasOutside = accomplishmentsList.length > 0 || networksList.length > 0 || interestsTags.length > 0;
  const hasContact = Boolean(mobile || email || net.officeAddress?.trim() || shareUrl);

  const containerClass = compact
    ? 'relative w-full overflow-x-hidden overflow-y-hidden rounded-2xl border shadow-[0_18px_48px_-24px_rgba(11,13,16,0.2)]'
    : fullPage
      ? 'relative mx-auto w-full max-w-[1040px] sm:rounded-[30px] sm:border shadow-[0_28px_72px_-32px_rgba(11,13,16,0.18)] overflow-x-hidden'
      : 'relative mx-auto w-full max-w-[1020px] overflow-x-hidden rounded-[24px] sm:rounded-[30px] border shadow-[0_24px_64px_-28px_rgba(11,13,16,0.18)]';

  const sectionPad = compact ? 'px-4 sm:px-6' : 'px-4 sm:px-10 md:px-14';
  const sectionGap = compact ? 'space-y-7 py-5 sm:py-6' : 'space-y-10 sm:space-y-14 py-6 sm:py-12';

  return (
    <>
      {isPreview && !compact && (
        <div className="hidden preview-print-notice p-8 text-center text-sm text-[#525866]">
          Preview copies cannot be printed. Complete checkout to publish your official BNI Dance Card.
        </div>
      )}

      <article
        onContextMenu={(e) => {
          if (isPreview && !compact) e.preventDefault();
        }}
        onDragStart={(e) => {
          if (isPreview && !compact) e.preventDefault();
        }}
        className={`${containerClass} ${isPreview && !compact ? 'preview-deterrent' : ''} ${
          !isPreview && fullPage ? 'mb-16 sm:mb-0' : ''
        }`}
        style={{
          ...cssVars,
          backgroundColor: 'var(--card-bg)',
          backgroundImage:
            'linear-gradient(to right, var(--card-grid-line) 1px, transparent 1px), linear-gradient(to bottom, var(--card-grid-line) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          borderColor: 'var(--card-outer-border)',
          color: 'var(--card-text)',
        }}
      >
        {/* Subtle watermark overlay on unpublished full previews */}
        {isPreview && !compact && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30 overflow-hidden opacity-[0.04]"
            style={{
              backgroundImage:
                'repeating-linear-gradient(-32deg, transparent 0px, transparent 120px, var(--card-primary) 120px, var(--card-primary) 121px)',
            }}
          >
            <div className="grid h-full w-full grid-cols-3 gap-16 p-8 -rotate-12 scale-125">
              {Array.from({ length: 15 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-center text-xs font-extrabold tracking-[0.24em] uppercase whitespace-nowrap"
                  style={{ color: 'var(--card-primary)' }}
                >
                  PREVIEW · PIXELKEY
                </div>
              ))}
            </div>
          </div>
        )}

        <div className={`${sectionPad} ${sectionGap}`}>
          {/* ============================================================== */}
          {/* 1. HERO / PROFILE CARD — STRICT NON-OVERLAPPING TWO-COLUMN     */}
          {/* ============================================================== */}
          <section
            className="relative overflow-hidden rounded-[22px] sm:rounded-[26px] border shadow-[0_14px_40px_-24px_rgba(11,13,16,0.2)]"
            style={{
              background: 'var(--card-hero-bg)',
              borderColor: 'var(--card-border)',
            }}
          >
            {/* Watermarked "About" anchored behind the right portrait side */}
            <div
              aria-hidden="true"
              className={`pointer-events-none select-none font-extrabold tracking-[-0.05em] leading-none absolute z-0 ${
                compact
                  ? 'right-3 top-2 text-[52px]'
                  : 'right-3 sm:right-8 top-2 sm:top-4 text-[64px] sm:text-[118px] lg:text-[148px]'
              }`}
              style={{
                fontFamily: 'var(--font-display)',
                color: 'var(--card-watermark)',
              }}
            >
              About
            </div>

            <div
              className={`relative z-10 ${
                compact
                  ? 'flex flex-col gap-6 p-5 sm:p-6'
                  : 'grid grid-cols-1 items-center gap-7 p-5 sm:p-10 md:grid-cols-[minmax(0,1fr)_auto] md:gap-8 lg:gap-10 md:p-12'
              }`}
            >
              {/* LEFT TEXT COLUMN: minmax(0, 1fr) + min-w-0 + clamp() + break-words */}
              <div
                className={`min-w-0 max-w-full ${
                  compact ? 'text-center' : 'text-center md:text-left'
                }`}
              >
                {card.domain?.fullUrl && !compact && (
                  <div
                    className="mb-2.5 font-mono text-[10.5px] font-medium truncate"
                    style={{ color: 'var(--card-primary-text)', opacity: 0.8 }}
                  >
                    {card.domain.fullUrl}
                  </div>
                )}

                <h1
                  className="font-extrabold tracking-[-0.038em] leading-[1.04] break-words [overflow-wrap:anywhere] max-w-full"
                  style={{
                    color: 'var(--card-text)',
                    fontSize: compact
                      ? 'clamp(1.5rem, 4.2vw, 1.9rem)'
                      : 'clamp(2rem, 4.2vw, 3.35rem)',
                  }}
                >
                  <span className="block">{firstNameLine}</span>
                  {lastNameLine && <span className="block">{lastNameLine}</span>}
                </h1>

                {heroRole && (
                  <p
                    className={`mt-2.5 font-bold tracking-tight break-words ${
                      compact ? 'text-sm' : 'text-[15px] sm:text-lg'
                    }`}
                    style={{ color: 'var(--card-primary-text)' }}
                  >
                    {heroRole}
                  </p>
                )}

                {heroPill && (
                  <div
                    className={`mt-3 flex flex-wrap ${
                      compact ? 'justify-center' : 'justify-center md:justify-start'
                    }`}
                  >
                    <span
                      className="inline-flex items-center rounded-full border px-3.5 py-1 text-[11px] sm:text-xs font-medium shadow-[0_2px_8px_-4px_rgba(11,13,16,0.12)] max-w-full break-words"
                      style={{
                        borderColor: 'var(--card-border)',
                        backgroundColor: 'var(--card-badge-bg)',
                        color: 'var(--card-primary-text)',
                      }}
                    >
                      {heroPill}
                    </span>
                  </div>
                )}

                {heroTagline && (
                  <p
                    className={`mt-3.5 leading-relaxed break-words ${
                      compact
                        ? 'text-xs max-w-xs mx-auto'
                        : 'text-[13.5px] sm:text-[15px] max-w-[40ch] mx-auto md:mx-0'
                    }`}
                    style={{ color: 'var(--card-body)' }}
                  >
                    {heroTagline}
                  </p>
                )}

                {/* Action Pill Buttons — >=44px mobile tap targets */}
                <div
                  className={`mt-5 sm:mt-6 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 ${
                    compact ? 'sm:justify-center' : 'sm:justify-center md:justify-start'
                  }`}
                >
                  {phoneHref ? (
                    <a
                      href={isPreview && !compact ? undefined : phoneHref}
                      className="btn-tactile inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs sm:text-[13px] font-semibold shadow-[0_8px_18px_-8px_rgba(11,13,16,0.4)] whitespace-nowrap tabular-nums"
                      style={{
                        backgroundColor: 'var(--card-primary)',
                        color: 'var(--card-btn-text)',
                      }}
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0" />
                      Call {mobile.replace(/^\+91\s*/, '')}
                    </a>
                  ) : (
                    <span
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap opacity-90"
                      style={{
                        backgroundColor: 'var(--card-primary)',
                        color: 'var(--card-btn-text)',
                      }}
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0" />
                      Add Phone Number
                    </span>
                  )}

                  {mailHref ? (
                    <a
                      href={isPreview && !compact ? undefined : mailHref}
                      className="btn-tactile inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border px-5 py-2.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap"
                      style={{
                        borderColor: 'var(--card-border)',
                        backgroundColor: 'var(--card-badge-bg)',
                        color: 'var(--card-badge-text)',
                      }}
                    >
                      <Mail className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--card-primary-text)' }} />
                      Send an email
                    </a>
                  ) : (
                    <span
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border px-5 py-2.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap"
                      style={{
                        borderColor: 'var(--card-border)',
                        backgroundColor: 'var(--card-badge-bg)',
                        color: 'var(--card-muted)',
                      }}
                    >
                      Send an email
                    </span>
                  )}
                </div>
              </div>

              {/* RIGHT PORTRAIT COLUMN: shrink-0 + self-contained pills (ZERO overlap!) */}
              <div
                className={`shrink-0 flex flex-col items-center justify-center ${
                  compact ? 'w-full' : 'w-full md:w-[290px] lg:w-[320px]'
                }`}
              >
                <div
                  className={`relative mx-auto ${
                    compact
                      ? 'h-[195px] w-[195px]'
                      : 'h-[230px] w-[230px] sm:h-[280px] sm:w-[280px] lg:h-[305px] lg:w-[305px]'
                  }`}
                >
                  {/* Organic colored blob backdrop behind portrait */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-2 bottom-0 top-6"
                    style={{
                      background: 'var(--card-blob-bg)',
                      boxShadow: 'var(--card-blob-shadow)',
                      borderRadius: '54% 46% 42% 58% / 48% 42% 58% 52%',
                    }}
                  />

                  {/* Portrait Photo */}
                  <div
                    className="absolute inset-0 flex items-end justify-center overflow-hidden rounded-[44%] border-4 shadow-[0_14px_34px_-14px_rgba(11,13,16,0.32)] bg-[#1F2937]"
                    style={{ borderColor: 'rgba(255,255,255,0.88)' }}
                  >
                    <SafeImage
                      src={card.profilePhotoUrl}
                      alt={ownerName}
                      fallbackName={ownerName}
                      demoSrc={
                        !card.profilePhotoUrl && (isShowcase || (isPreview && !compact))
                          ? DEMO_ASSETS.executivePortrait
                          : undefined
                      }
                      className="h-full w-full object-cover object-top text-4xl"
                    />
                  </div>
                </div>

                {/* 2 Non-Overlapping Pills centered cleanly inside the shrink-0 portrait column */}
                {(floatingTopBadge || floatingBottomBadge) && (
                  <div
                    className={`mt-4 flex w-full flex-wrap items-center justify-center gap-2 ${
                      compact ? 'max-w-full' : 'max-w-[320px]'
                    }`}
                  >
                    {floatingTopBadge && (
                      <span
                        className="inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold shadow-[0_8px_20px_-12px_rgba(11,13,16,0.2)]"
                        style={{
                          borderColor: 'var(--card-border)',
                          backgroundColor: 'var(--card-badge-bg)',
                          color: 'var(--card-badge-text)',
                        }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: 'var(--card-primary)' }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{floatingTopBadge}</span>
                      </span>
                    )}
                    {floatingBottomBadge && (
                      <span
                        className="inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold shadow-[0_8px_20px_-12px_rgba(11,13,16,0.2)]"
                        style={{
                          borderColor: 'var(--card-border)',
                          backgroundColor: 'var(--card-badge-bg)',
                          color: 'var(--card-badge-text)',
                        }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: 'var(--card-primary)' }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{floatingBottomBadge}</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* ============================================================== */}
          {/* 2. "JOURNEY SO FAR" STATS STRIP (2x2 mobile, 4-col desktop)    */}
          {/* ============================================================== */}
          {journeyStats.length > 0 && (
            <section>
              <h2
                className={`font-extrabold tracking-[-0.03em] leading-[1.08] ${
                  compact ? 'text-xl sm:text-2xl' : 'text-[26px] sm:text-[34px]'
                }`}
              >
                <span className="block" style={{ color: 'var(--card-primary-text)' }}>
                  Journey
                </span>
                <span className="block" style={{ color: 'var(--card-text)' }}>
                  So Far
                </span>
              </h2>

              <div
                className={`mt-4 sm:mt-5 grid grid-cols-2 gap-3 sm:gap-4 ${
                  compact ? '' : 'lg:grid-cols-4'
                }`}
              >
                {journeyStats.map((stat, idx) => (
                  <div
                    key={`${stat.label}-${idx}`}
                    className="rounded-2xl border p-4 sm:p-5 shadow-[0_8px_24px_-18px_rgba(11,13,16,0.16)]"
                    style={{
                      backgroundColor: 'var(--card-surface)',
                      borderColor: 'var(--card-surface-border)',
                    }}
                  >
                    <span
                      className="inline-block h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: 'var(--card-primary)' }}
                      aria-hidden="true"
                    />
                    <div
                      className={`mt-2.5 font-extrabold tracking-[-0.03em] tabular-nums leading-none break-words ${
                        compact ? 'text-2xl' : 'text-[28px] sm:text-[36px]'
                      }`}
                      style={{ color: 'var(--card-text)' }}
                    >
                      {stat.value}
                    </div>
                    <div className="mt-1.5 text-[11.5px] sm:text-xs font-medium" style={{ color: 'var(--card-muted)' }}>
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ============================================================== */}
          {/* 3. SPLIT LABEL + PILL-BORDERED INFO CARDS (Stack on mobile)    */}
          {/* ============================================================== */}
          {(businessRows.length > 0 || familyRows.length > 0 || personalRows.length > 0 || gainsRows.length > 0) && (
            <section className={compact ? 'space-y-4' : 'space-y-5 sm:space-y-7'}>
              {businessRows.length > 0 && (
                <SplitInfoRow
                  accentWord="Business"
                  mainWord="Information"
                  rows={businessRows}
                  compact={compact}
                />
              )}
              {familyRows.length > 0 && (
                <SplitInfoRow
                  accentWord="Family"
                  mainWord="Information"
                  rows={familyRows}
                  compact={compact}
                />
              )}
              {personalRows.length > 0 && (
                <SplitInfoRow
                  accentWord="Personal"
                  mainWord="Information"
                  rows={personalRows}
                  compact={compact}
                />
              )}
              {gainsRows.length > 0 && (
                <SplitInfoRow
                  accentWord="Gain"
                  mainWord="Exchange"
                  rows={gainsRows}
                  compact={compact}
                />
              )}
            </section>
          )}

          {/* ============================================================== */}
          {/* 4. "WHO TO REFER ME TO" (Single column on mobile)              */}
          {/* ============================================================== */}
          {hasWhoToRefer && (
            <section>
              <h2
                className={`font-extrabold tracking-[-0.03em] ${
                  compact ? 'text-xl' : 'text-2xl sm:text-[30px]'
                }`}
                style={{ color: 'var(--card-text)' }}
              >
                Who to refer me to
              </h2>

              <div
                className={`mt-4 sm:mt-5 grid gap-4 sm:gap-5 items-stretch ${
                  compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'
                }`}
              >
                {referralTriggers.length > 0 && (
                  <div
                    className={`${
                      hasReferralCallout && !compact ? 'lg:col-span-7' : 'lg:col-span-12'
                    } rounded-2xl border p-5 sm:p-7 shadow-[0_8px_24px_-18px_rgba(11,13,16,0.14)] flex flex-col justify-center`}
                    style={{
                      backgroundColor: 'var(--card-surface)',
                      borderColor: 'var(--card-surface-border)',
                    }}
                  >
                    <ul className="space-y-3 sm:space-y-3.5">
                      {referralTriggers.map((trigger, idx) => (
                        <li
                          key={`${trigger}-${idx}`}
                          className="flex items-start gap-3 text-[13.5px] sm:text-sm leading-relaxed"
                          style={{ color: 'var(--card-body)' }}
                        >
                          <span
                            className="mt-2 h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: 'var(--card-primary)' }}
                            aria-hidden="true"
                          />
                          <span className="min-w-0 break-words">{trigger}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {hasReferralCallout && (
                  <div
                    className={`${
                      referralTriggers.length > 0 && !compact ? 'lg:col-span-5' : 'lg:col-span-12'
                    } rounded-2xl p-5 sm:p-7 text-white shadow-[0_18px_36px_-18px_rgba(11,13,16,0.5)] flex flex-col justify-center space-y-2.5 sm:space-y-3`}
                    style={{ background: 'var(--card-callout-bg)' }}
                  >
                    {net.helpfulIntroductions?.trim() && (
                      <p className="text-xs sm:text-[13px] leading-relaxed text-white/80 break-words">
                        {net.helpfulIntroductions}
                      </p>
                    )}
                    {net.referralHookPrimary?.trim() && (
                      <p className="text-base sm:text-lg font-bold tracking-[-0.02em] leading-snug break-words">
                        {net.referralHookPrimary}
                      </p>
                    )}
                    {net.referralHookSecondary?.trim() && (
                      <p
                        className="text-base sm:text-lg font-bold tracking-[-0.02em] leading-snug break-words"
                        style={{ color: 'var(--card-callout-highlight)' }}
                      >
                        {net.referralHookSecondary}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* ============================================================== */}
          {/* 5. "TOP SERVICES" & "SKILLS"                                   */}
          {/* ============================================================== */}
          {hasServicesSection && (
            <section>
              {services.length > 0 && (
                <>
                  <h2
                    className={`font-extrabold tracking-[-0.03em] ${
                      compact ? 'text-xl' : 'text-2xl sm:text-[30px]'
                    }`}
                    style={{ color: 'var(--card-text)' }}
                  >
                    Top Services
                  </h2>
                  <div
                    className={`mt-4 sm:mt-5 grid gap-3 sm:gap-4 ${
                      compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                    }`}
                  >
                    {services.map((service, idx) => (
                      <div
                        key={`${service.title}-${idx}`}
                        className="rounded-2xl border p-4 sm:p-5 shadow-[0_8px_22px_-18px_rgba(11,13,16,0.14)]"
                        style={{
                          backgroundColor: 'var(--card-surface)',
                          borderColor: 'var(--card-surface-border)',
                        }}
                      >
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-[3px]"
                          style={{ backgroundColor: 'var(--card-primary)' }}
                          aria-hidden="true"
                        />
                        <h3
                          className="mt-2.5 text-[15px] font-bold tracking-[-0.015em] break-words"
                          style={{ color: 'var(--card-text)' }}
                        >
                          {service.title}
                        </h3>
                        {service.description?.trim() && (
                          <p
                            className="mt-1.5 text-xs sm:text-[12.5px] leading-relaxed break-words"
                            style={{ color: 'var(--card-muted)' }}
                          >
                            {service.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}

              {skills.length > 0 && (
                <div className={services.length > 0 ? 'mt-5 sm:mt-6' : ''}>
                  <div className="text-xs font-bold" style={{ color: 'var(--card-text)' }}>
                    Skills
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {skills.map((skill, idx) => (
                      <span
                        key={`${skill}-${idx}`}
                        className="inline-flex items-center rounded-full border px-3.5 py-1.5 text-xs font-medium shadow-[0_2px_6px_-4px_rgba(11,13,16,0.08)]"
                        style={{
                          backgroundColor: 'var(--card-chip-bg)',
                          borderColor: 'var(--card-chip-border)',
                          color: 'var(--card-chip-text)',
                        }}
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* ============================================================== */}
          {/* 6. "OUR WORK" PORTFOLIO GRID (1-col mobile, 2-col desktop)     */}
          {/* ============================================================== */}
          {portfolio.length > 0 && (
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <h2
                  className={`font-extrabold tracking-[-0.03em] ${
                    compact ? 'text-xl' : 'text-2xl sm:text-[30px]'
                  }`}
                  style={{ color: 'var(--card-text)' }}
                >
                  Our Work
                </h2>
                <span
                  className="inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-semibold"
                  style={{
                    borderColor: 'var(--card-border)',
                    backgroundColor: 'var(--card-primary-soft)',
                    color: 'var(--card-primary-text)',
                  }}
                >
                  Selected Projects
                </span>
              </div>

              <div className={`mt-4 sm:mt-5 grid gap-4 sm:gap-5 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
                {portfolio.map((project, idx) => {
                  const href = safeHttpUrl(project.url);
                  const fallbackShowcaseImg =
                    isShowcase && idx === 0
                      ? DEMO_ASSETS.heroNetworkingScene
                      : isShowcase && idx === 1
                        ? DEMO_ASSETS.cardPreviewBackdrop
                        : null;
                  const displayImg = project.imageUrl || fallbackShowcaseImg;

                  return (
                    <div
                      key={project.id || `${project.title}-${idx}`}
                      className="group overflow-hidden rounded-2xl border shadow-[0_8px_24px_-18px_rgba(11,13,16,0.14)] flex flex-col"
                      style={{
                        backgroundColor: 'var(--card-surface)',
                        borderColor: 'var(--card-surface-border)',
                      }}
                    >
                      <div
                        className="relative aspect-[16/10] w-full overflow-hidden border-b"
                        style={{
                          backgroundColor: 'var(--card-primary-soft)',
                          borderColor: 'var(--card-surface-border)',
                        }}
                      >
                        {displayImg ? (
                          <img
                            src={displayImg}
                            alt={project.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div
                            className="flex h-full w-full flex-col items-center justify-center px-4 text-center"
                            style={{ background: 'var(--card-hero-bg)' }}
                          >
                            <span
                              className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em]"
                              style={{ color: 'var(--card-primary-text)' }}
                            >
                              Project {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span
                              className="mt-1 text-sm font-bold line-clamp-2"
                              style={{ color: 'var(--card-text)' }}
                            >
                              {project.title}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                        <div>
                          <h3
                            className="text-[15px] sm:text-base font-bold tracking-[-0.015em] break-words"
                            style={{ color: 'var(--card-text)' }}
                          >
                            {project.title}
                          </h3>
                          {project.category?.trim() && (
                            <p className="mt-1 text-xs break-words" style={{ color: 'var(--card-muted)' }}>
                              {project.category}
                            </p>
                          )}
                        </div>
                        {href && (
                          <a
                            href={isPreview && !compact ? undefined : href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-3.5 inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold hover:underline"
                            style={{ color: 'var(--card-primary-text)' }}
                          >
                            {project.linkLabel?.trim() || 'View project'}
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* ============================================================== */}
          {/* 7. "OUTSIDE THE STUDIO" & SIGNATURE BANNER                     */}
          {/* ============================================================== */}
          {(hasOutside || signatureQuote) && (
            <section className="space-y-4 sm:space-y-5">
              {hasOutside && (
                <>
                  <h2
                    className={`font-extrabold tracking-[-0.03em] ${
                      compact ? 'text-xl' : 'text-2xl sm:text-[30px]'
                    }`}
                    style={{ color: 'var(--card-text)' }}
                  >
                    Outside the studio
                  </h2>

                  <div
                    className={`grid gap-4 sm:gap-5 ${
                      compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
                    }`}
                  >
                    {(accomplishmentsList.length > 0 || interestsTags.length > 0) && (
                      <div
                        className="rounded-2xl border p-5 sm:p-6 shadow-[0_8px_22px_-18px_rgba(11,13,16,0.14)] space-y-5"
                        style={{
                          backgroundColor: 'var(--card-surface)',
                          borderColor: 'var(--card-surface-border)',
                        }}
                      >
                        {accomplishmentsList.length > 0 && (
                          <div>
                            <h3 className="text-sm font-bold" style={{ color: 'var(--card-text)' }}>
                              Accomplishments
                            </h3>
                            <ul className="mt-3 space-y-2.5">
                              {accomplishmentsList.map((item, idx) => (
                                <li
                                  key={`${item}-${idx}`}
                                  className="flex items-start gap-2.5 text-[13px] leading-relaxed"
                                  style={{ color: 'var(--card-body)' }}
                                >
                                  <span
                                    className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0"
                                    style={{ backgroundColor: 'var(--card-primary)' }}
                                    aria-hidden="true"
                                  />
                                  <span className="min-w-0 break-words">{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {interestsTags.length > 0 && (
                          <div
                            className={accomplishmentsList.length > 0 ? 'pt-4 border-t' : ''}
                            style={{ borderColor: 'var(--card-divider)' }}
                          >
                            <h3 className="text-xs font-bold" style={{ color: 'var(--card-text)' }}>
                              Interests
                            </h3>
                            <div className="mt-2.5 flex flex-wrap gap-2">
                              {interestsTags.map((tag, idx) => (
                                <span
                                  key={`${tag}-${idx}`}
                                  className="inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-medium"
                                  style={{
                                    borderColor: 'var(--card-accent-chip-border)',
                                    backgroundColor: 'var(--card-accent-chip-bg)',
                                    color: 'var(--card-primary-text)',
                                  }}
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {networksList.length > 0 && (
                      <div
                        className="rounded-2xl border p-5 sm:p-6 shadow-[0_8px_22px_-18px_rgba(11,13,16,0.14)]"
                        style={{
                          backgroundColor: 'var(--card-surface)',
                          borderColor: 'var(--card-surface-border)',
                        }}
                      >
                        <h3 className="text-sm font-bold" style={{ color: 'var(--card-text)' }}>
                          Networks
                        </h3>
                        <ul className="mt-3 space-y-2.5">
                          {networksList.map((item, idx) => (
                            <li
                              key={`${item}-${idx}`}
                              className="flex items-start gap-2.5 text-[13px] leading-relaxed"
                              style={{ color: 'var(--card-body)' }}
                            >
                              <span
                                className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: 'var(--card-primary)' }}
                                aria-hidden="true"
                              />
                              <span className="min-w-0 break-words">{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Full-width Signature Quote Banner */}
              {signatureQuote && (
                <div
                  className="rounded-2xl px-5 py-4 sm:px-8 sm:py-6"
                  style={{
                    background: 'var(--card-banner-bg)',
                    color: 'var(--card-banner-text)',
                    boxShadow: 'var(--card-banner-shadow)',
                  }}
                >
                  <p
                    className={`font-medium leading-relaxed break-words ${
                      compact ? 'text-xs' : 'text-[13.5px] sm:text-[15px]'
                    }`}
                  >
                    {signatureQuote}
                  </p>
                </div>
              )}
            </section>
          )}

          {/* ============================================================== */}
          {/* DIRECT CONTACT & LINK SHARING (NO QR SCANNER)                  */}
          {/* ============================================================== */}
          {hasContact && !compact && (
            <section
              className="rounded-2xl border p-5 sm:p-7 shadow-[0_8px_24px_-18px_rgba(11,13,16,0.14)]"
              style={{
                backgroundColor: 'var(--card-surface)',
                borderColor: 'var(--card-border)',
              }}
            >
              <div className="grid grid-cols-1 gap-5 sm:gap-6 md:grid-cols-12 md:items-stretch">
                <div className="md:col-span-7 space-y-4 flex flex-col justify-between min-w-0">
                  <div>
                    <div
                      className="text-[10.5px] font-bold uppercase tracking-[0.16em]"
                      style={{ color: 'var(--card-primary-text)' }}
                    >
                      Direct Contact
                    </div>
                    <h3
                      className="mt-1 text-lg sm:text-xl font-bold tracking-[-0.02em]"
                      style={{ color: 'var(--card-text)' }}
                    >
                      Let’s connect &amp; exchange referrals
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
                    {mobile && (
                      <div
                        className="flex min-h-[56px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5"
                        style={{
                          backgroundColor: 'var(--card-surface-soft)',
                          borderColor: 'var(--card-surface-border)',
                        }}
                      >
                        <div className="min-w-0">
                          <div className="text-[10.5px] font-medium" style={{ color: 'var(--card-muted)' }}>
                            Mobile
                          </div>
                          <div
                            className="font-semibold tabular-nums truncate text-[13px] sm:text-sm"
                            style={{ color: 'var(--card-text)' }}
                          >
                            {mobile}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText(mobile, 'mobile')}
                          className="min-h-[36px] px-2 text-xs font-semibold hover:underline shrink-0 cursor-pointer no-print"
                          style={{ color: 'var(--card-primary-text)' }}
                        >
                          {copiedKey === 'mobile' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                    {email && (
                      <div
                        className="flex min-h-[56px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5"
                        style={{
                          backgroundColor: 'var(--card-surface-soft)',
                          borderColor: 'var(--card-surface-border)',
                        }}
                      >
                        <div className="min-w-0">
                          <div className="text-[10.5px] font-medium" style={{ color: 'var(--card-muted)' }}>
                            Email
                          </div>
                          <div
                            className="font-semibold truncate text-[13px] sm:text-sm"
                            style={{ color: 'var(--card-text)' }}
                          >
                            {email}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText(email, 'email')}
                          className="min-h-[36px] px-2 text-xs font-semibold hover:underline shrink-0 cursor-pointer no-print"
                          style={{ color: 'var(--card-primary-text)' }}
                        >
                          {copiedKey === 'email' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                    {net.officeAddress?.trim() && (
                      <div
                        className="sm:col-span-2 flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3"
                        style={{
                          backgroundColor: 'var(--card-surface-soft)',
                          borderColor: 'var(--card-surface-border)',
                        }}
                      >
                        <div className="min-w-0">
                          <div
                            className="text-[10.5px] font-medium flex items-center gap-1"
                            style={{ color: 'var(--card-muted)' }}
                          >
                            <MapPin className="h-3 w-3 shrink-0" style={{ color: 'var(--card-primary-text)' }} />
                            Office Address
                          </div>
                          <div
                            className="mt-0.5 text-xs sm:text-sm font-medium break-words"
                            style={{ color: 'var(--card-text)' }}
                          >
                            {net.officeAddress}
                          </div>
                        </div>
                        {mapsHref && (
                          <a
                            href={mapsHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold hover:underline whitespace-nowrap shrink-0 no-print"
                            style={{ color: 'var(--card-primary-text)' }}
                          >
                            Directions
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {!isPreview && (
                    <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 pt-1 no-print">
                      <button
                        type="button"
                        onClick={handleSaveContact}
                        className="btn-tactile inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-semibold cursor-pointer"
                        style={{
                          backgroundColor: 'var(--card-primary)',
                          color: 'var(--card-btn-text)',
                        }}
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Save vCard
                      </button>
                      {whatsappHref && (
                        <a
                          href={whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-tactile inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border px-5 py-2.5 text-xs font-semibold"
                          style={{
                            borderColor: 'var(--card-surface-border)',
                            backgroundColor: 'var(--card-badge-bg)',
                            color: 'var(--card-badge-text)',
                          }}
                        >
                          <MessageCircle
                            className="h-3.5 w-3.5"
                            style={{ color: 'var(--card-primary-text)' }}
                          />
                          WhatsApp
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {/* Direct Link Share Panel (Zero QR Scanner) */}
                <div
                  className="md:col-span-5 flex flex-col justify-between rounded-2xl border border-white/10 p-5 sm:p-6 text-white min-w-0"
                  style={{ backgroundColor: 'var(--card-share-bg)' }}
                >
                  <div>
                    <div
                      className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.16em]"
                      style={{ color: 'var(--card-callout-highlight)' }}
                    >
                      <Link2 className="h-3.5 w-3.5 shrink-0" />
                      Direct Dance Card Link
                    </div>
                    <h4 className="mt-2 text-base font-bold tracking-[-0.02em]">
                      Share instantly with one link
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-white/70">
                      Send your personal Dance Card URL directly over WhatsApp, email, or LinkedIn.
                    </p>

                    <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2.5">
                      <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-white/90">
                        {displayDomain}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 no-print">
                    <button
                      type="button"
                      onClick={() => copyText(shareUrl, 'cardLink')}
                      className="btn-tactile flex-1 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--card-primary)',
                        color: 'var(--card-btn-text)',
                      }}
                    >
                      {copiedKey === 'cardLink' ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Link Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy Link
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-2">
                      {!isPreview && publicRoute && (
                        <a
                          href={publicRoute}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-tactile flex-1 sm:flex-none inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-white/20 bg-white/[0.08] px-4 py-2 text-xs font-semibold text-white hover:bg-white/[0.14] whitespace-nowrap"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Open
                        </a>
                      )}

                      {!isPreview && (
                        <button
                          type="button"
                          onClick={handleShare}
                          className="btn-tactile flex-1 sm:flex-none inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-white/20 bg-white/[0.08] px-4 py-2 text-xs font-semibold text-white hover:bg-white/[0.14] cursor-pointer whitespace-nowrap"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          Share
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Clean Footer */}
        <footer
          className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-t ${sectionPad} py-4 text-[11px]`}
          style={{
            backgroundColor: 'var(--card-footer-bg)',
            borderColor: 'var(--card-surface-border)',
            color: 'var(--card-muted)',
          }}
        >
          <span>Givers Gain® — Turn Every Connection Into Lasting Business Growth.</span>
          <span className="font-semibold whitespace-nowrap" style={{ color: 'var(--card-text)' }}>
            <span style={{ color: 'var(--card-primary-text)' }}>BNI</span> Dance Card · Project by PixelKey
          </span>
        </footer>
      </article>

      {/* Mobile Sticky Bottom Action Bar (Live Full Page Only, >=52px tap targets) */}
      {!isPreview && fullPage && !compact && (
        <div
          className="glass-header fixed bottom-0 left-0 right-0 z-40 grid grid-cols-4 border-t border-b-0 border-[#E5E7EB] sm:hidden no-print"
          style={cssVars}
        >
          {phoneHref ? (
            <a
              href={phoneHref}
              className="flex min-h-[54px] flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold text-[#111827]"
            >
              <Phone className="h-4 w-4" style={{ color: 'var(--card-primary)' }} />
              Call
            </a>
          ) : (
            <span className="flex min-h-[54px] flex-col items-center justify-center gap-1 py-2.5 text-[11px] text-black/25">
              <Phone className="h-4 w-4" />
              Call
            </span>
          )}
          {whatsappHref ? (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[54px] flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold text-[#111827]"
            >
              <MessageCircle className="h-4 w-4" style={{ color: 'var(--card-primary)' }} />
              WhatsApp
            </a>
          ) : (
            <span className="flex min-h-[54px] flex-col items-center justify-center gap-1 py-2.5 text-[11px] text-black/25">
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </span>
          )}
          <button
            type="button"
            onClick={handleSaveContact}
            className="flex min-h-[54px] flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold text-[#111827]"
          >
            <UserPlus className="h-4 w-4" style={{ color: 'var(--card-primary)' }} />
            Save
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="flex min-h-[54px] flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold text-[#111827]"
          >
            <Share2 className="h-4 w-4" style={{ color: 'var(--card-primary)' }} />
            Share
          </button>
        </div>
      )}

      {/* Direct Link Share Modal (No QR Code) */}
      {shareOpen && !isPreview && !compact && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0D10]/60 backdrop-blur-sm p-4 no-print"
          onClick={() => setShareOpen(false)}
        >
          <div
            className="animate-modal-in w-full max-w-[400px] rounded-3xl bg-white border border-[#E5E7EB] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#111827]">Share Dance Card Link</span>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                aria-label="Close share dialog"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#B91C1C] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              <div className="text-sm font-bold text-[#111827]">{ownerName}</div>
              <p className="mt-1 text-xs text-[#64748B]">
                Copy or open your direct public link to share it anywhere.
              </p>
            </div>

            <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-3 font-mono text-xs text-[#111827] break-all">
              {shareUrl}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => copyText(shareUrl, 'shareUrl')}
                className="btn-tactile flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#B91C1C] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#991B1B] cursor-pointer"
              >
                {copiedKey === 'shareUrl' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey === 'shareUrl' ? 'Link Copied' : 'Copy Link'}
              </button>
              <a
                href={publicRoute}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-tactile inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs font-semibold text-[#111827] hover:bg-[#FAFAFA]"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#B91C1C]" />
                Open
              </a>
              <button
                type="button"
                onClick={handleSaveContact}
                className="btn-tactile inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs font-semibold text-[#111827] hover:bg-[#FAFAFA] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#B91C1C]" />
                vCard
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function SplitInfoRow({
  accentWord,
  mainWord,
  rows,
  compact,
}: {
  accentWord: string;
  mainWord: string;
  rows: { label: string; value: string; href?: string }[];
  compact: boolean;
}) {
  return (
    <div
      className={`grid items-start ${
        compact ? 'grid-cols-1 gap-2' : 'grid-cols-1 gap-2.5 md:grid-cols-12 md:gap-8'
      }`}
    >
      <div className={compact ? '' : 'md:col-span-4 md:pt-3'}>
        <h3
          className={`font-extrabold tracking-[-0.03em] leading-[1.08] ${
            compact ? 'text-lg' : 'text-[22px] sm:text-[28px]'
          }`}
        >
          <span style={{ color: 'var(--card-primary-text)' }}>{accentWord}</span>{' '}
          <span className={compact ? 'inline' : 'md:block'} style={{ color: 'var(--card-text)' }}>
            {mainWord}
          </span>
        </h3>
      </div>

      <div
        className={`${
          compact ? '' : 'md:col-span-8'
        } rounded-[18px] sm:rounded-[20px] border px-4 py-4 sm:px-7 sm:py-5 shadow-[0_6px_20px_-16px_rgba(11,13,16,0.14)] min-w-0`}
        style={{
          borderColor: 'var(--card-info-border)',
          backgroundColor: 'var(--card-surface)',
        }}
      >
        <dl className="space-y-2.5 text-[13px] sm:text-[13.5px] leading-relaxed">
          {rows.map((row) => (
            <div key={row.label} className="break-words" style={{ color: 'var(--card-body)' }}>
              <dt className="inline font-bold" style={{ color: 'var(--card-text)' }}>
                {row.label}:{' '}
              </dt>
              <dd className="inline">
                {row.href ? (
                  <a
                    href={row.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold hover:underline break-all"
                    style={{ color: 'var(--card-primary-text)' }}
                  >
                    {row.value}
                  </a>
                ) : (
                  row.value
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
