import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Copy, ExternalLink } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  getOwnDanceCard,
  saveDraftDanceCard,
  updateActiveDanceCard,
} from '../lib/supabaseService.ts';
import {
  loadSavedPalette,
  sanitizePalette,
  savePaletteToLocalStorage,
} from '../lib/colorPalette.ts';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { DanceCardTemplate } from '../components/DanceCardTemplate.tsx';
import { ColorPalettePicker } from '../components/ColorPalettePicker.tsx';
import type { CardColorPalette, DanceCardRecord } from '../shared/types.ts';

export function PreviewPage() {
  const { id } = useParams<{ id: string }>();
  const { member } = useAuth();
  const navigate = useNavigate();
  const [card, setCard] = useState<DanceCardRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [palette, setPalette] = useState<CardColorPalette>(() => loadSavedPalette());

  useEffect(() => {
    let active = true;
    if (!id || !member) return;
    getOwnDanceCard(id, member.id, member)
      .then((res) => {
        if (active) {
          setCard(res);
          const initial = res.personalInformation?.colorPalette
            ? sanitizePalette(res.personalInformation.colorPalette)
            : loadSavedPalette();
          setPalette(initial);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load preview.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, member]);

  const handlePaletteChange = async (nextPalette: CardColorPalette) => {
    const clean = savePaletteToLocalStorage(nextPalette);
    setPalette(clean);
    if (!card || !member) return;

    const nextCard: DanceCardRecord = {
      ...card,
      personalInformation: {
        ...card.personalInformation,
        colorPalette: clean,
      },
    };
    setCard(nextCard);

    try {
      const payload = {
        profilePhotoAssetId: nextCard.profilePhotoAssetId,
        profilePhotoUrl: nextCard.profilePhotoUrl,
        personalInformation: nextCard.personalInformation,
        businessInformation: nextCard.businessInformation,
        familyInformation: nextCard.familyInformation,
        personalInterests: nextCard.personalInterests,
        professionalProfile: nextCard.professionalProfile,
        networkingInformation: nextCard.networkingInformation,
      };
      if (nextCard.status === 'active') {
        await updateActiveDanceCard(nextCard.id, member.id, nextCard.editCount, payload, member);
      } else {
        await saveDraftDanceCard(nextCard.id, member.id, payload, member);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save color palette.');
    }
  };

  const publicLink =
    typeof window !== 'undefined' && card?.domain?.subdomain
      ? `${window.location.origin}/card/${card.domain.subdomain}`
      : card?.domain?.fullUrl
        ? `https://${card.domain.fullUrl}`
        : '';

  const handleCopyPublicLink = async () => {
    if (!publicLink) return;
    try {
      await navigator.clipboard.writeText(publicLink);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <DashboardLayout
      title="Executive Preview"
      breadcrumb="Project by PixelKey / Full Preview"
      wide
      actions={
        card && (
          <div className="flex items-center gap-2">
            <Link
              to={`/dashboard/dance-card/edit/${card.id}`}
              className="btn-tactile inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#111827] hover:bg-[#FAFAFA] whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Edit
            </Link>
            {card.status === 'active' && card.domain?.subdomain ? (
              <>
                <button
                  type="button"
                  onClick={handleCopyPublicLink}
                  className="btn-tactile hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#111827] hover:bg-[#FAFAFA] whitespace-nowrap cursor-pointer"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedLink ? 'Copied' : 'Copy Link'}
                </button>
                <Link
                  to={`/card/${card.domain.subdomain}`}
                  className="btn-tactile inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991B1B] whitespace-nowrap"
                >
                  Live Card
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </>
            ) : (
              <button
                type="button"
                onClick={() => navigate(`/dashboard/dance-card/checkout/${card.id}`)}
                className="btn-tactile inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991B1B] whitespace-nowrap cursor-pointer"
              >
                Claim Domain
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )
      }
    >
      {error && (
        <div className="mb-5 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-[560px] animate-pulse rounded-3xl bg-black/[0.05]" />
      ) : card ? (
        <div className="mx-auto max-w-[1040px] space-y-5 sm:space-y-6 overflow-x-hidden">
          {/* Free Live Color Palette Customizer */}
          <div className="no-print">
            <ColorPalettePicker
              value={palette}
              onChange={handlePaletteChange}
              subtitle="Pick a preset or choose any custom primary & background color — updates your Dance Card live."
            />
          </div>

          <DanceCardTemplate
            card={card}
            isPreview={card.status !== 'active'}
            fullPage
            paletteOverride={palette}
          />

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-3 pt-2 no-print">
            <Link
              to={`/dashboard/dance-card/edit/${card.id}`}
              className="btn-tactile inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-5 py-2.5 text-sm font-semibold text-[#111827] hover:bg-[#FAFAFA]"
            >
              <ArrowLeft className="h-4 w-4" />
              Go Back and Edit
            </Link>
            {card.status !== 'active' && (
              <button
                type="button"
                disabled={!card.profilePhotoUrl}
                onClick={() => navigate(`/dashboard/dance-card/checkout/${card.id}`)}
                className="btn-tactile inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#B91C1C] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#991B1B] disabled:opacity-50 shadow-[0_8px_20px_-8px_rgba(185,28,28,0.45)] cursor-pointer"
              >
                Continue to Domain Selection
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
