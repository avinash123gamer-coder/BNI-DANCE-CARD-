import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink, Eye, Loader2, PenLine, PlusCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { createDraftDanceCard, listOwnDanceCards } from '../lib/supabaseService.ts';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { CompletionRing, StatusBadge } from '../components/BrandMark.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import { formatDate, type DanceCardRecord } from '../shared/types.ts';

export function MyDanceCardPage() {
  const { member } = useAuth();
  const navigate = useNavigate();
  const [cards, setCards] = useState<DanceCardRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!member) return;
    listOwnDanceCards(member.id, member)
      .then((res) => {
        if (active) setCards(res);
      })
      .catch((err) => {
        if (active)
          setError(err instanceof Error ? err.message : 'Unable to load Dance Card.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [member]);

  const handleCreate = async () => {
    if (!member || creating) return;
    setCreating(true);
    setError('');
    try {
      const created = await createDraftDanceCard(member);
      navigate(`/dashboard/dance-card/edit/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create Dance Card.');
    } finally {
      setCreating(false);
    }
  };

  const card = cards[0] || null;

  return (
    <DashboardLayout title="My Dance Card" breadcrumb="Workspace / My Dance Card">
      {error && (
        <div className="mb-5 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-64 animate-pulse rounded-3xl bg-black/[0.05]" />
      ) : !card ? (
        <div className="surface-card rounded-3xl border-dashed px-6 py-16 text-center">
          <p className="text-lg font-bold tracking-[-0.02em] text-[#0B0D10]">No Dance Card yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#525866] leading-relaxed">
            Every great referral starts with a clear story. Create your executive BNI Dance Card with real-time live preview and claim your subdomain.
          </p>
          <button
            type="button"
            onClick={handleCreate}
            disabled={creating}
            className="btn-tactile mt-7 inline-flex items-center gap-2 rounded-xl bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#991B1B] shadow-[0_8px_20px_-8px_rgba(185,28,28,0.45)] cursor-pointer"
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlusCircle className="h-4 w-4" />}
            Create New Card
          </button>
        </div>
      ) : (
        <div className="surface-card overflow-hidden rounded-3xl">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Obsidian Thumbnail Panel */}
            <div className="surface-obsidian relative p-8 text-white lg:col-span-4 flex flex-col justify-between rounded-none border-0">
              <div className="flex items-center gap-4">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl ring-1 ring-white/20 bg-white/5">
                  <SafeImage
                    src={card.profilePhotoUrl}
                    alt={card.owner?.fullName || 'Member'}
                    fallbackName={card.owner?.fullName || 'BNI'}
                    className="h-full w-full object-cover object-top text-xl"
                  />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-lg font-bold tracking-tight">
                    {card.owner?.fullName}
                  </div>
                  <div className="truncate text-xs text-white/60">
                    {card.businessInformation?.companyName || 'Company not added'}
                  </div>
                </div>
              </div>

              <div className="mt-10 border-t border-white/10 pt-4 text-xs">
                <div className="text-white/45 uppercase tracking-[0.14em] text-[10px] font-semibold">
                  Subdomain
                </div>
                <div className="mt-1.5 truncate font-mono text-white/90">
                  {card.domain?.fullUrl || 'Selected after preview'}
                </div>
              </div>
            </div>

            {/* Details & Actions */}
            <div className="p-7 sm:p-9 lg:col-span-8 flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5 text-xs text-[#71717A]">
                      <StatusBadge status={card.status} />
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Created {formatDate(card.createdAt)}</span>
                    </div>
                    <h2 className="mt-3 text-2xl font-bold tracking-[-0.025em] text-[#0B0D10]">
                      {card.businessInformation?.companyName || `${card.owner?.fullName}'s Dance Card`}
                    </h2>
                    <p className="mt-1 text-sm text-[#525866]">
                      {card.businessInformation?.businessCategory || 'Add your business category in Step 1'}
                    </p>
                  </div>
                  <CompletionRing percent={card.completionPercent} size={62} strokeWidth={5} />
                </div>

                <div className="mt-7 grid grid-cols-1 gap-5 border-y border-black/[0.06] py-5 sm:grid-cols-3 text-sm">
                  <div>
                    <div className="text-[11px] font-medium text-[#71717A]">Last Updated</div>
                    <div className="mt-1 font-semibold text-[#0B0D10] tabular-nums">
                      {formatDate(card.updatedAt)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-[#71717A]">Domain Lock</div>
                    <div className="mt-1 font-semibold text-[#0B0D10]">
                      {card.domain?.isLocked ? 'Permanently Locked' : 'Not locked yet'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-[#71717A]">Editing Access</div>
                    <div className="mt-1 font-semibold text-[#0B0D10]">
                      {card.status === 'active' ? 'Unlimited updates' : 'Draft editable'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                {card.status === 'active' && card.domain?.subdomain ? (
                  <>
                    <Link
                      to={`/card/${card.domain.subdomain}`}
                      className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#991B1B]"
                    >
                      <ExternalLink className="h-4 w-4" />
                      View Live Card
                    </Link>
                    <Link
                      to={`/dashboard/dance-card/edit/${card.id}`}
                      className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-black/[0.12] px-5 py-2.5 text-sm font-semibold text-[#0B0D10] hover:bg-[#FAFAFA]"
                    >
                      <PenLine className="h-4 w-4" />
                      Edit Card
                    </Link>
                  </>
                ) : card.status === 'payment_pending' ? (
                  <>
                    <Link
                      to={`/dashboard/dance-card/checkout/${card.id}`}
                      className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#991B1B]"
                    >
                      Resume Checkout
                    </Link>
                    <Link
                      to={`/dashboard/dance-card/edit/${card.id}`}
                      className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-black/[0.12] px-5 py-2.5 text-sm font-semibold text-[#0B0D10] hover:bg-[#FAFAFA]"
                    >
                      Continue Editing
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      to={`/dashboard/dance-card/edit/${card.id}`}
                      className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#991B1B]"
                    >
                      <PenLine className="h-4 w-4" />
                      Continue Editing
                    </Link>
                    <Link
                      to={`/dashboard/dance-card/preview/${card.id}`}
                      className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-black/[0.12] px-5 py-2.5 text-sm font-semibold text-[#0B0D10] hover:bg-[#FAFAFA]"
                    >
                      <Eye className="h-4 w-4" />
                      Full Preview
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
