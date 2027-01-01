import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import {
  checkSubdomainAvailabilitySupabase,
  getOwnDanceCard,
  mockCompleteDummyCheckout,
} from '../lib/supabaseService.ts';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import {
  formatInr,
  sanitizeSubdomain,
  validateSubdomain,
  type DanceCardRecord,
} from '../shared/types.ts';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

interface VerifiedResult {
  order: {
    orderNumber: string;
    amountInr: number;
    razorpayPaymentId: string;
  };
  domain: {
    subdomain: string;
    fullUrl: string;
  };
  invoice: {
    invoiceNumber: string;
    emailStatus: string;
  } | null;
}

export function CheckoutPage() {
  const { id } = useParams<{ id: string }>();
  const { member, config, mockMode } = useAuth();

  const [card, setCard] = useState<DanceCardRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [subdomain, setSubdomain] = useState('');
  const [checkingDomain, setCheckingDomain] = useState(false);
  const [domainStatus, setDomainStatus] = useState<{
    available: boolean;
    cleaned: string;
    fullUrl: string;
    error?: string;
  } | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [verified, setVerified] = useState<VerifiedResult | null>(null);

  useEffect(() => {
    let active = true;
    if (!id || !member) return;
    getOwnDanceCard(id, member.id, member)
      .then((res) => {
        if (!active) return;
        setCard(res);
        const suggested =
          res.domain?.subdomain || sanitizeSubdomain(res.owner?.fullName || member.fullName || '');
        setSubdomain(suggested);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load checkout.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, member]);

  useEffect(() => {
    const cleaned = sanitizeSubdomain(subdomain);
    if (!cleaned || !id) {
      setDomainStatus(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      setCheckingDomain(true);
      try {
        const validation = validateSubdomain(cleaned);
        if (!validation.valid) {
          setDomainStatus({
            available: false,
            cleaned: validation.cleaned,
            fullUrl: `${validation.cleaned}.${config.rootDomain}`,
            error: validation.error,
          });
          return;
        }
        const available = await checkSubdomainAvailabilitySupabase(validation.cleaned, id);
        setDomainStatus({
          available,
          cleaned: validation.cleaned,
          fullUrl: `${validation.cleaned}.${config.rootDomain}`,
          error: available ? undefined : 'That subdomain is already taken. Try another name.',
        });
      } catch {
        setDomainStatus(null);
      } finally {
        setCheckingDomain(false);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [subdomain, id, config.rootDomain]);

  const handleConfirmAndPay = async () => {
    if (!card || !domainStatus?.available) return;
    setConfirmOpen(false);
    setError('');
    setPaying(true);

    try {
      if (mockMode) {
        if (!member) {
          throw new Error('Please sign in to complete demo checkout.');
        }
        const dummyResult = mockCompleteDummyCheckout({
          member,
          cardId: card.id,
          subdomain: domainStatus.cleaned,
          rootDomain: config.rootDomain,
          amountInr: config.priceInr,
        });
        setVerified(dummyResult);
        setPaying(false);
        return;
      }

      const order = await apiFetch<{
        orderId: string;
        amount: number;
        currency: string;
        keyId: string;
        orderNumber: string;
        subdomain: string;
        fullUrl: string;
      }>('/api/payments/create-order', {
        method: 'POST',
        body: JSON.stringify({
          danceCardId: card.id,
          subdomain: domainStatus.cleaned,
          confirmedPermanent: true,
        }),
      });

      if (!window.Razorpay) {
        throw new Error('Razorpay checkout failed to load. Please refresh and try again.');
      }

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'BNI Dance Card by PixelKey',
        description: `Publish ${order.fullUrl}`,
        order_id: order.orderId,
        prefill: {
          name: member?.fullName || '',
          email: member?.email || '',
          contact: member?.mobile || '',
        },
        theme: { color: '#B91C1C' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await apiFetch<VerifiedResult>('/api/payments/verify', {
              method: 'POST',
              body: JSON.stringify(response),
            });
            setVerified(verifyRes);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Payment verification failed.');
          } finally {
            setPaying(false);
          }
        },
        modal: {
          ondismiss: () => {
            setPaying(false);
          },
        },
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Razorpay checkout.');
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout title="Subdomain & Checkout" breadcrumb="Workspace / Checkout">
        <div className="h-80 animate-pulse rounded-3xl bg-black/[0.05]" />
      </DashboardLayout>
    );
  }

  if (verified) {
    return (
      <DashboardLayout title="Dance Card Published" breadcrumb="Workspace / Success">
        <div className="surface-card mx-auto max-w-2xl rounded-3xl p-8 sm:p-11 text-center animate-modal-in">
          <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h2 className="mt-5 text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#0B0D10]">
            Your BNI Dance Card is Live
          </h2>
          <p className="mt-2 text-sm text-[#525866]">
            Subdomain locked, invoice issued, and your executive profile is ready to share.
          </p>

          <div className="mt-7 rounded-2xl border border-black/[0.07] bg-[#FAFAFA] p-5 text-left space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#71717A]">Live URL</span>
              <span className="font-mono font-semibold text-[#B91C1C] break-all">
                {verified.domain.fullUrl}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#71717A]">Order Reference</span>
              <span className="font-mono font-medium text-[#0B0D10]">
                {verified.order.orderNumber}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#71717A]">Amount Paid</span>
              <span className="font-mono font-semibold text-[#0B0D10] tabular-nums">
                {formatInr(verified.order.amountInr)}
              </span>
            </div>
            {verified.invoice && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#71717A]">Invoice Number</span>
                <span className="font-mono font-medium text-[#0B0D10]">
                  {verified.invoice.invoiceNumber}
                </span>
              </div>
            )}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={`/card/${verified.domain.subdomain}`}
              className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#B91C1C] px-6 py-3 text-sm font-semibold text-white hover:bg-[#991B1B]"
            >
              View Live Dance Card
              <ExternalLink className="h-4 w-4" />
            </Link>
            <Link
              to="/dashboard"
              className="btn-tactile inline-flex items-center rounded-xl border border-black/[0.12] bg-white px-5 py-3 text-sm font-semibold text-[#0B0D10] hover:bg-[#FAFAFA]"
            >
              Back to Workspace
            </Link>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="Subdomain & Checkout" breadcrumb="Workspace / Checkout">
      {error && (
        <div
          className="mb-5 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
          role="alert"
        >
          {error}
        </div>
      )}

      {!mockMode && !config.razorpayConfigured && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
          <div>
            <div className="font-semibold">Razorpay Keys Required Before Taking Payments</div>
            <p className="mt-0.5 leading-relaxed">
              Configure <span className="font-mono">RAZORPAY_KEY_ID</span> and{' '}
              <span className="font-mono">RAZORPAY_KEY_SECRET</span> in your environment secrets to accept live payments.
            </p>
          </div>
        </div>
      )}

      {card && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Subdomain Selection */}
          <div className="surface-card lg:col-span-7 rounded-3xl p-7 sm:p-8 space-y-6">
            <div>
              <h2 className="flex items-center gap-2.5 text-lg font-bold tracking-[-0.02em] text-[#0B0D10]">
                <Globe className="h-5 w-5 text-[#B91C1C]" />
                Claim Your Subdomain
              </h2>
              <p className="mt-1.5 text-sm text-[#525866]">
                Your executive Dance Card will be published permanently under PixelKey’s domain.
              </p>
            </div>

            <div>
              <label htmlFor="subdomain-input" className="block text-xs font-semibold text-[#0B0D10]">
                Personal Prefix
              </label>
              <div className="mt-1.5 flex rounded-xl border border-black/[0.13] bg-white overflow-hidden transition-all focus-within:border-[#B91C1C] focus-within:ring-[3px] focus-within:ring-[#B91C1C]/10 hover:border-black/[0.24]">
                <input
                  id="subdomain-input"
                  type="text"
                  value={subdomain}
                  onChange={(e) => setSubdomain(sanitizeSubdomain(e.target.value))}
                  placeholder="your-name"
                  className="flex-1 px-4 py-3 font-mono text-sm text-[#0B0D10] outline-none placeholder:text-[#9CA3AF]"
                />
                <span className="flex items-center bg-[#FAFAFA] px-3.5 font-mono text-xs text-[#525866] border-l border-black/[0.08] whitespace-nowrap">
                  .{config.rootDomain}
                </span>
              </div>

              <div className="mt-2.5 min-h-[20px] text-xs">
                {checkingDomain ? (
                  <span className="inline-flex items-center gap-1.5 text-[#71717A]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Checking availability...
                  </span>
                ) : domainStatus?.available ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                    <Check className="h-3.5 w-3.5" />
                    Available: <span className="font-mono">{domainStatus.fullUrl}</span>
                  </span>
                ) : domainStatus?.error ? (
                  <span className="font-medium text-[#B91C1C]">{domainStatus.error}</span>
                ) : null}
              </div>
            </div>

            <div className="rounded-2xl bg-[#FAFAFA] border border-black/[0.07] p-4 flex items-start gap-3">
              <Lock className="h-4 w-4 text-[#525866] shrink-0 mt-0.5" />
              <p className="text-xs leading-relaxed text-[#525866]">
                Your selected subdomain is permanently locked only after successful publishing—you can test availability freely before confirming.
              </p>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Link
                to={`/dashboard/dance-card/preview/${card.id}`}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#525866] hover:text-[#0B0D10] transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Preview
              </Link>
              <button
                type="button"
                disabled={!domainStatus?.available || !card.profilePhotoUrl || paying}
                onClick={() => setConfirmOpen(true)}
                className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#B91C1C] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#991B1B] disabled:opacity-50 shadow-[0_8px_20px_-8px_rgba(185,28,28,0.45)] cursor-pointer"
              >
                {paying && <Loader2 className="h-4 w-4 animate-spin" />}
                Continue to Publish
              </button>
            </div>
          </div>

          {/* Order Summary */}
          <aside className="surface-card lg:col-span-5 rounded-3xl p-7 space-y-5 h-fit">
            <h3 className="text-base font-bold tracking-[-0.02em] text-[#0B0D10]">Order Summary</h3>
            <div className="space-y-3 border-y border-black/[0.06] py-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#525866]">BNI Dance Card Publishing</span>
                <span className="font-mono font-semibold text-[#0B0D10] tabular-nums">
                  {formatInr(config.priceInr)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 text-xs text-[#71717A]">
                <span>Post-publish editing</span>
                <span className="font-semibold text-[#0B0D10]">Unlimited updates</span>
              </div>
              <div className="flex items-center justify-between gap-3 text-xs text-[#71717A]">
                <span>Subdomain</span>
                <span className="font-mono text-[#0B0D10] truncate max-w-[190px]">
                  {domainStatus?.fullUrl || `—.${config.rootDomain}`}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between text-base font-bold text-[#0B0D10]">
              <span>Total Payable</span>
              <span className="font-mono tabular-nums">{formatInr(config.priceInr)}</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#71717A]">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                {mockMode
                  ? 'Demo mode active — completes instantly without payment'
                  : 'Secured by server-verified Razorpay checkout'}
              </span>
            </div>
          </aside>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmOpen && domainStatus && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0D10]/55 backdrop-blur-sm p-4"
          onClick={() => setConfirmOpen(false)}
        >
          <div
            className="animate-modal-in w-full max-w-[460px] rounded-3xl bg-white border border-black/[0.08] p-7 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h2 className="text-lg font-bold tracking-[-0.02em] text-[#0B0D10]">
                Confirm your Dance Card URL
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#525866]">
                Your selected subdomain will be permanently linked to your Dance Card after publishing and cannot be changed later.
              </p>
            </div>

            <div className="rounded-2xl border border-black/[0.07] bg-[#FAFAFA] p-4 space-y-1.5">
              <div className="text-[11px] font-medium text-[#71717A]">Selected Prefix</div>
              <div className="font-mono text-sm font-bold text-[#0B0D10]">
                {domainStatus.cleaned}
              </div>
              <div className="pt-2 text-[11px] font-medium text-[#71717A]">Complete Live URL</div>
              <div className="font-mono text-sm font-semibold text-[#B91C1C] break-all">
                {domainStatus.fullUrl}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="btn-tactile rounded-xl border border-black/[0.12] bg-white px-4 py-2.5 text-sm font-semibold text-[#0B0D10] hover:bg-[#FAFAFA] cursor-pointer"
              >
                Go Back
              </button>
              <button
                type="button"
                onClick={handleConfirmAndPay}
                className="btn-tactile rounded-xl bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#991B1B] cursor-pointer"
              >
                Confirm &amp; Publish
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
