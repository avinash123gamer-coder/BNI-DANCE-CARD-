import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ExternalLink, Loader2, PenLine, Plus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  createDraftDanceCard,
  listOwnDanceCards,
  saveDraftDanceCard,
  updateActiveDanceCard,
} from '../lib/supabaseService.ts';
import {
  loadSavedPalette,
  sanitizePalette,
  savePaletteToLocalStorage,
} from '../lib/colorPalette.ts';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { CompletionRing, StatusBadge } from '../components/BrandMark.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import { ColorPalettePicker } from '../components/ColorPalettePicker.tsx';
import type { CardColorPalette, DanceCardRecord } from '../shared/types.ts';

export function DashboardHome() {
  const { member, config } = useAuth();
  const navigate = useNavigate();
  const [cards, setCards] = useState<DanceCardRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const [palette, setPalette] = useState<CardColorPalette>(() => loadSavedPalette());

  useEffect(() => {
    let active = true;
    if (!member) return;
    listOwnDanceCards(member.id, member)
      .then((res) => {
        if (active) {
          setCards(res);
          const first = res.find((c) => c.status === 'active') || res[0];
          if (first?.personalInformation?.colorPalette) {
            setPalette(sanitizePalette(first.personalInformation.colorPalette));
          }
        }
      })
      .catch((err) => {
        if (active)
          setNotice({
            type: 'error',
            text: err instanceof Error ? err.message : 'Unable to load dashboard.',
          });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [member]);

  const primaryCard = cards.find((c) => c.status === 'active') || cards[0] || null;
  const activeCard = cards.find((c) => c.status === 'active') || null;
  const completion = primaryCard?.completionPercent ?? 0;

  const handlePaletteChange = async (nextPalette: CardColorPalette) => {
    const clean = savePaletteToLocalStorage(nextPalette);
    setPalette(clean);
    if (!primaryCard || !member) {
      setNotice({ type: 'info', text: 'Color palette saved and ready for your Dance Card.' });
      return;
    }
    const updatedCard: DanceCardRecord = {
      ...primaryCard,
      personalInformation: {
        ...primaryCard.personalInformation,
        colorPalette: clean,
      },
    };
    setCards((prev) => prev.map((c) => (c.id === updatedCard.id ? updatedCard : c)));
    try {
      const payload = {
        profilePhotoAssetId: updatedCard.profilePhotoAssetId,
        profilePhotoUrl: updatedCard.profilePhotoUrl,
        personalInformation: updatedCard.personalInformation,
        businessInformation: updatedCard.businessInformation,
        familyInformation: updatedCard.familyInformation,
        personalInterests: updatedCard.personalInterests,
        professionalProfile: updatedCard.professionalProfile,
        networkingInformation: updatedCard.networkingInformation,
      };
      if (updatedCard.status === 'active') {
        await updateActiveDanceCard(updatedCard.id, member.id, updatedCard.editCount, payload, member);
      } else {
        await saveDraftDanceCard(updatedCard.id, member.id, payload, member);
      }
      setNotice({ type: 'info', text: 'Color palette updated and saved to your Dance Card.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save color palette.',
      });
    }
  };

  const handleCreateClick = async () => {
    setNotice(null);
    if (activeCard) {
      setNotice({
        type: 'info',
        text: 'You already have an active published Dance Card. To update your details, select Edit My Dance Card.',
      });
      return;
    }
    if (!member || creating) return;
    setCreating(true);
    try {
      const card = await createDraftDanceCard(member);
      navigate(`/dashboard/dance-card/edit/${card.id}`);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not open Dance Card editor.',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleEditClick = () => {
    setNotice(null);
    if (activeCard) {
      navigate(`/dashboard/dance-card/edit/${activeCard.id}`);
      return;
    }
    if (primaryCard) {
      navigate(`/dashboard/dance-card/edit/${primaryCard.id}`);
      return;
    }
    setNotice({
      type: 'info',
      text: 'You have not created a Dance Card yet. Start with Create New Dance Card.',
    });
  };

  const firstName = member?.fullName?.split(' ')[0] || 'Member';
  const greeting = (() => {
    const hr = new Date().getHours();
    if (hr < 12) return 'Good morning';
    if (hr < 17) return 'Good afternoon';
    return 'Good evening';
  })();

  return (
    <DashboardLayout title="Workspace" breadcrumb="Project by PixelKey / Overview">
      {/* Executive Obsidian Hero Greeting Card */}
      <section className="surface-obsidian relative overflow-hidden rounded-3xl p-7 sm:p-9 text-white animate-fade-rise">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(185,28,28,0.28) 0%, rgba(185,28,28,0) 70%)',
          }}
        />

        <div className="relative flex flex-col gap-7 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-5 min-w-0">
            <div className="h-16 w-16 sm:h-[72px] sm:w-[72px] shrink-0 overflow-hidden rounded-2xl ring-1 ring-white/20 bg-white/5">
              <SafeImage
                src={primaryCard?.profilePhotoUrl || member?.avatarUrl}
                alt={member?.fullName || 'Member'}
                fallbackName={member?.fullName || 'BNI'}
                className="h-full w-full object-cover object-top text-lg"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/50">
                {greeting}
              </p>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-white truncate">
                {firstName}
              </h2>
              <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                <StatusBadge status={primaryCard?.status || 'not_created'} dark />
                {activeCard?.domain?.fullUrl ? (
                  <Link
                    to={`/card/${activeCard.domain.subdomain}`}
                    className="inline-flex items-center gap-1 font-mono text-[11.5px] text-white/65 hover:text-white transition-colors truncate max-w-[260px]"
                  >
                    {activeCard.domain.fullUrl}
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </Link>
                ) : (
                  <span className="text-xs text-white/55">
                    Givers Gain® — Turn every connection into lasting growth.
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0 rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-4">
            <CompletionRing percent={completion} size={74} strokeWidth={5} dark />
            <div>
              <div className="text-xs font-semibold text-white">Profile Completion</div>
              <div className="mt-0.5 text-[11.5px] text-white/55">
                {completion >= 100
                  ? 'Ready to publish & share'
                  : completion > 0
                    ? 'Auto-saved progress'
                    : 'Start your 3-step profile'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {notice && (
        <div
          className={`mt-5 rounded-2xl border px-4 py-3 text-sm animate-step-in ${
            notice.type === 'error'
              ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
              : 'border-black/[0.08] bg-white text-[#0B0D10]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Two Spacious Executive Action Cards */}
      {loading ? (
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="h-60 animate-pulse rounded-3xl bg-black/[0.05]" />
          <div className="h-60 animate-pulse rounded-3xl bg-black/[0.05]" />
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Action 1: Create New Dance Card */}
          <article className="surface-card surface-card-hover flex flex-col justify-between rounded-3xl p-7 sm:p-8 animate-fade-rise-1">
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#B91C1C]">
                  <Plus className="h-5 w-5" />
                </span>
                <StatusBadge
                  status={activeCard ? 'active' : primaryCard ? 'draft' : 'not_created'}
                  labelOverride={
                    activeCard ? 'Active on Account' : primaryCard ? 'Draft Saved' : 'Ready to Start'
                  }
                />
              </div>

              <h3 className="mt-6 text-xl font-bold tracking-[-0.025em] text-[#0B0D10]">
                {activeCard
                  ? 'Create New Dance Card'
                  : primaryCard
                    ? 'Continue My Draft'
                    : 'Create New Dance Card'}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[#525866]">
                {activeCard
                  ? 'This account already holds an active published Dance Card. Return to Edit My Dance Card to update your live dossier.'
                  : primaryCard
                    ? 'Pick up exactly where you left off in our split-screen editor with real-time live card preview.'
                    : 'Build your executive 3-step BNI profile with live side-by-side preview and claim your permanent PixelKey subdomain.'}
              </p>
            </div>

            <div className="mt-8 flex items-center justify-between gap-4 border-t border-black/[0.06] pt-6">
              <button
                type="button"
                onClick={handleCreateClick}
                disabled={creating}
                className={`btn-tactile inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold cursor-pointer ${
                  activeCard
                    ? 'border border-black/[0.1] bg-[#FAFAFA] text-[#525866] hover:bg-[#F4F4F5]'
                    : 'bg-[#B91C1C] text-white hover:bg-[#991B1B] shadow-[0_8px_20px_-8px_rgba(185,28,28,0.5)]'
                }`}
              >
                {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                {activeCard
                  ? 'View Details'
                  : primaryCard
                    ? 'Resume Editor'
                    : 'Create Dance Card'}
                <ArrowRight className="h-4 w-4" />
              </button>
              {!activeCard && (
                <span className="font-mono text-xs font-medium text-[#71717A] tabular-nums">
                  ₹{config.priceInr} one-time
                </span>
              )}
            </div>
          </article>

          {/* Action 2: Edit My Dance Card */}
          <article className="surface-card surface-card-hover flex flex-col justify-between rounded-3xl p-7 sm:p-8 animate-fade-rise-2">
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0B0D10] text-white">
                  <PenLine className="h-4.5 w-4.5" />
                </span>
                <StatusBadge
                  status={activeCard ? 'active' : primaryCard ? 'draft' : 'not_created'}
                  labelOverride={
                    activeCard
                      ? 'Unlimited Edits'
                      : primaryCard
                        ? `${completion}% Complete`
                        : 'No Card Yet'
                  }
                />
              </div>

              <h3 className="mt-6 text-xl font-bold tracking-[-0.025em] text-[#0B0D10]">
                Edit My Dance Card
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[#525866]">
                {activeCard
                  ? 'Refine your story, photo, GAINS worksheet, or referral asks anytime with unlimited updates. Your subdomain stays locked.'
                  : primaryCard
                    ? 'Polish your draft details, swap your portrait photo, and preview how your card appears before publishing.'
                    : 'Once you start or publish your Dance Card, return here anytime to make instant executive updates.'}
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] pt-6">
              <button
                type="button"
                onClick={handleEditClick}
                className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-black/[0.12] bg-white px-5 py-2.5 text-sm font-semibold text-[#0B0D10] hover:border-black/[0.24] hover:bg-[#FAFAFA] cursor-pointer"
              >
                Open Editor
                <ArrowRight className="h-4 w-4" />
              </button>

              {activeCard?.domain?.subdomain && (
                <Link
                  to={`/card/${activeCard.domain.subdomain}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C] hover:underline whitespace-nowrap"
                >
                  View Live Card
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </article>
        </div>
      )}

      {/* Free Live Color Palette Customizer */}
      {!loading && (
        <section className="mt-6 animate-fade-rise-3">
          <ColorPalettePicker
            value={palette}
            onChange={handlePaletteChange}
            subtitle="Customize your primary accent & background colors anytime for free."
          />
        </section>
      )}

      {/* Quiet Footer Band */}
      <section className="mt-10 flex flex-col gap-2 border-t border-black/[0.06] pt-6 sm:flex-row sm:items-center sm:justify-between text-xs text-[#71717A] animate-fade-rise-3">
        <span>“Stronger Relationships. Smarter Referrals. Bigger Business.”</span>
        <Link
          to="/dashboard/orders"
          className="font-semibold text-[#0B0D10] hover:text-[#B91C1C] transition-colors whitespace-nowrap"
        >
          Orders &amp; Invoices →
        </Link>
      </section>
    </DashboardLayout>
  );
}
