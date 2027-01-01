import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { BrandMark } from '../components/BrandMark.tsx';
import { DanceCardTemplate } from '../components/DanceCardTemplate.tsx';
import { apiFetch } from '../lib/api.ts';
import {
  getPublicDanceCardSupabase,
  isMockMode,
  isSupabaseConfigured,
} from '../lib/supabaseService.ts';
import { DEMO_ASSETS } from '../lib/demoAssets.ts';
import { SHOWCASE_EXECUTIVE_CARD, type DanceCardRecord } from '../shared/types.ts';

export function PublicCardPage({ subdomainOverride }: { subdomainOverride?: string }) {
  const params = useParams<{ subdomain: string }>();
  const subdomain = (subdomainOverride || params.subdomain || '').toLowerCase();

  const [card, setCard] = useState<DanceCardRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let active = true;
    if (!subdomain) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    if (subdomain === 'rohan-deshmukh') {
      setCard({
        ...SHOWCASE_EXECUTIVE_CARD,
        profilePhotoUrl: DEMO_ASSETS.executivePortrait,
      });
      setLoading(false);
      return;
    }

    async function loadCard() {
      try {
        if (isMockMode() || isSupabaseConfigured()) {
          const sbCard = await getPublicDanceCardSupabase(subdomain);
          if (sbCard) {
            if (active) setCard(sbCard);
            return;
          }
          if (isMockMode()) {
            if (active) setNotFound(true);
            return;
          }
        }
        const res = await apiFetch<{ card: DanceCardRecord }>(
          `/api/public/card/${encodeURIComponent(subdomain)}`,
          {},
          { requireAuth: false },
        );
        if (active) setCard(res.card);
      } catch {
        if (active) setNotFound(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadCard();

    return () => {
      active = false;
    };
  }, [subdomain]);

  if (loading) {
    return (
      <div className="bg-arch-grid min-h-screen sm:px-6 sm:py-10">
        <div className="mx-auto max-w-[1040px] h-[640px] animate-pulse bg-[#FEF2F2] sm:rounded-[30px]" />
      </div>
    );
  }

  if (notFound || !card) {
    return (
      <div className="bg-arch-grid min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <BrandMark />
        <h1 className="mt-7 text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#111827]">
          Dance Card Not Found
        </h1>
        <p className="mt-2.5 max-w-md text-sm text-[#525866] leading-relaxed">
          The address <span className="font-mono text-[#111827]">{subdomain}</span> is not currently published or has not completed verification.
        </p>
        <div className="mt-7 flex items-center gap-3">
          <Link
            to="/"
            className="btn-tactile rounded-full bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#991B1B]"
          >
            Back to PixelKey
          </Link>
          <Link
            to="/signup"
            className="btn-tactile rounded-full border border-[#FECACA] bg-white px-5 py-2.5 text-sm font-semibold text-[#111827] hover:bg-[#FEF2F2]"
          >
            Create Your Card
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-arch-grid min-h-screen sm:px-6 sm:py-8">
      <div className="mx-auto max-w-[1040px] hidden sm:flex items-center justify-between mb-5 text-xs">
        <Link to="/" className="hover:opacity-85 transition-opacity">
          <BrandMark />
        </Link>
        <Link
          to="/signup"
          className="inline-flex items-center gap-1 font-semibold text-[#64748B] hover:text-[#B91C1C] transition-colors"
        >
          Create your own BNI Dance Card
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="animate-fade-rise">
        <DanceCardTemplate card={card} fullPage />
      </div>
    </div>
  );
}
