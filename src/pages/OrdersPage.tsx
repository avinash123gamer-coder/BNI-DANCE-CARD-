import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Printer, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  getOwnInvoiceDetailSupabase,
  listOwnOrdersSupabase,
} from '../lib/supabaseService.ts';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { BrandMark, StatusBadge, StatusText } from '../components/BrandMark.tsx';
import { formatDate, formatInr, type OrderRecord } from '../shared/types.ts';

interface InvoiceDetail {
  invoice: {
    id: string;
    invoiceNumber: string;
    emailStatus: string;
    issuedAt: string;
  };
  order: {
    orderNumber: string;
    amountInr: number;
    razorpayPaymentId: string | null;
    razorpayOrderId: string | null;
    paidAt: string | null;
  };
  customer: {
    fullName: string;
    email: string;
    mobile: string;
  };
  companyName: string | null;
  fullUrl: string;
}

export function OrdersPage() {
  const { member } = useAuth();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [invoiceModal, setInvoiceModal] = useState<InvoiceDetail | null>(null);

  useEffect(() => {
    let active = true;
    if (!member) return;
    listOwnOrdersSupabase(member.id)
      .then((res) => {
        if (active) setOrders(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load orders.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [member]);

  const openInvoice = async (invoiceId: string) => {
    if (!member) return;
    try {
      const detail = await getOwnInvoiceDetailSupabase(invoiceId, member);
      setInvoiceModal(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open invoice.');
    }
  };

  return (
    <DashboardLayout title="Orders & Invoices" breadcrumb="Workspace / Orders">
      {error && (
        <div className="mb-5 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-56 animate-pulse rounded-3xl bg-black/[0.05]" />
      ) : orders.length === 0 ? (
        <div className="surface-card rounded-3xl border-dashed px-6 py-16 text-center">
          <p className="text-lg font-bold tracking-[-0.02em] text-[#0B0D10]">No orders yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#525866] leading-relaxed">
            Once you complete your Dance Card checkout, your transaction record and printable PixelKey invoice will appear here.
          </p>
          <Link
            to="/dashboard/my-card"
            className="btn-tactile mt-7 inline-flex items-center rounded-xl bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#991B1B]"
          >
            Go to My Dance Card
          </Link>
        </div>
      ) : (
        <div className="surface-card overflow-hidden rounded-3xl">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-black/[0.06] bg-[#FAFAFA] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#71717A]">
                <tr>
                  <th className="px-5 py-3.5">Order ID</th>
                  <th className="px-5 py-3.5">Dance Card</th>
                  <th className="px-5 py-3.5">Date</th>
                  <th className="px-5 py-3.5 text-right">Amount</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Transaction</th>
                  <th className="px-5 py-3.5 text-right">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#FAFAFA]/80 transition-colors">
                    <td className="px-5 py-4 font-mono text-xs font-semibold text-[#0B0D10] tabular-nums">
                      {order.orderNumber}
                    </td>
                    <td className="px-5 py-4">
                      <div className="font-semibold text-[#0B0D10]">
                        {order.companyName || 'BNI Dance Card'}
                      </div>
                      <div className="font-mono text-[11px] text-[#71717A]">{order.fullUrl}</div>
                    </td>
                    <td className="px-5 py-4 text-xs text-[#525866] tabular-nums">
                      {formatDate(order.paidAt || order.createdAt)}
                    </td>
                    <td className="px-5 py-4 text-right font-mono font-semibold text-[#0B0D10] tabular-nums">
                      {formatInr(order.amountInr)}
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={order.paymentStatus} />
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-[#71717A]">
                      {order.razorpayPaymentId || '—'}
                    </td>
                    <td className="px-5 py-4 text-right">
                      {order.invoice ? (
                        <button
                          type="button"
                          onClick={() => openInvoice(order.invoice!.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Invoice
                        </button>
                      ) : (
                        <span className="text-xs text-[#9CA3AF]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="divide-y divide-black/[0.06] md:hidden">
            {orders.map((order) => (
              <div key={order.id} className="p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#0B0D10]">
                    {order.orderNumber}
                  </span>
                  <StatusBadge status={order.paymentStatus} />
                </div>
                <div className="text-sm font-semibold text-[#0B0D10]">
                  {order.companyName || 'BNI Dance Card'}
                </div>
                <div className="font-mono text-xs text-[#71717A] break-all">{order.fullUrl}</div>
                <div className="flex items-center justify-between pt-1 text-xs text-[#525866]">
                  <span className="tabular-nums">{formatDate(order.paidAt || order.createdAt)}</span>
                  <span className="font-mono font-semibold text-[#0B0D10] tabular-nums">
                    {formatInr(order.amountInr)}
                  </span>
                </div>
                {order.invoice && (
                  <button
                    type="button"
                    onClick={() => openInvoice(order.invoice!.id)}
                    className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-[#B91C1C] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Invoice ({order.invoice.invoiceNumber})
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Printable Invoice Modal */}
      {invoiceModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0D10]/55 backdrop-blur-sm p-4"
          onClick={() => setInvoiceModal(null)}
        >
          <div
            className="animate-modal-in w-full max-w-[640px] rounded-3xl bg-white border border-black/[0.08] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-black/[0.06] px-6 py-4 no-print">
              <span className="text-sm font-bold text-[#0B0D10]">PixelKey Invoice</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-lg bg-[#B91C1C] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#991B1B] cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceModal(null)}
                  className="rounded-lg p-1.5 text-[#71717A] hover:bg-[#F4F4F5] hover:text-[#0B0D10] cursor-pointer"
                  aria-label="Close invoice"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-black/[0.06] pb-6">
                <div>
                  <BrandMark />
                  <p className="mt-2 text-xs text-[#71717A]">PixelKey Digital Platforms · India</p>
                </div>
                <div className="sm:text-right text-xs text-[#525866]">
                  <div className="font-mono font-bold text-sm text-[#0B0D10]">
                    {invoiceModal.invoice.invoiceNumber}
                  </div>
                  <div className="mt-1 tabular-nums">
                    Issued {formatDate(invoiceModal.invoice.issuedAt)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                <div>
                  <div className="font-semibold text-[#71717A] uppercase tracking-[0.12em]">
                    Billed To
                  </div>
                  <div className="mt-2 text-sm font-semibold text-[#0B0D10]">
                    {invoiceModal.customer.fullName}
                  </div>
                  <div className="text-[#525866]">{invoiceModal.customer.email}</div>
                  {invoiceModal.customer.mobile && (
                    <div className="text-[#525866] tabular-nums">{invoiceModal.customer.mobile}</div>
                  )}
                </div>
                <div>
                  <div className="font-semibold text-[#71717A] uppercase tracking-[0.12em]">
                    Payment Reference
                  </div>
                  <div className="mt-2 font-mono text-[#0B0D10]">
                    Order: {invoiceModal.order.orderNumber}
                  </div>
                  <div className="font-mono text-[#525866]">
                    Txn: {invoiceModal.order.razorpayPaymentId || '—'}
                  </div>
                  <div className="mt-1 font-mono text-[#B91C1C] break-all">
                    {invoiceModal.fullUrl}
                  </div>
                </div>
              </div>

              <table className="w-full text-sm border-t border-black/[0.08]">
                <thead>
                  <tr className="border-b border-black/[0.06] text-xs text-[#71717A]">
                    <th className="py-3 text-left font-medium">Description</th>
                    <th className="py-3 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="py-4">
                      <div className="font-semibold text-[#0B0D10]">
                        BNI Digital Dance Card Publishing
                      </div>
                      <div className="text-xs text-[#71717A]">
                        {invoiceModal.companyName || invoiceModal.customer.fullName} · Includes unlimited edits
                      </div>
                    </td>
                    <td className="py-4 text-right font-mono font-semibold text-[#0B0D10] tabular-nums">
                      {formatInr(invoiceModal.order.amountInr)}
                    </td>
                  </tr>
                  <tr className="border-t border-black/[0.08] font-bold">
                    <td className="py-4 text-[#0B0D10]">Total Paid (INR)</td>
                    <td className="py-4 text-right font-mono text-[#0B0D10] tabular-nums">
                      {formatInr(invoiceModal.order.amountInr)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <p className="text-xs text-[#71717A]">
                Email delivery status: <StatusText status={invoiceModal.invoice.emailStatus} />
              </p>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
