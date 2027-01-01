import { useEffect, useState, type FormEvent } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { validateIndianMobile } from '../shared/types.ts';

export function AccountPage() {
  const { member, config, updateProfile } = useAuth();
  const [fullName, setFullName] = useState(member?.fullName || '');
  const [mobile, setMobile] = useState(member?.mobile || '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (member) {
      setFullName(member.fullName || '');
      setMobile(member.mobile || '');
    }
  }, [member?.id, member?.fullName, member?.mobile]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSaved(false);
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!validateIndianMobile(mobile)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    setSaving(true);
    try {
      await updateProfile({ fullName: fullName.trim(), mobile: mobile.trim() });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout title="Account Settings" breadcrumb="Workspace / Account">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="surface-card lg:col-span-7 rounded-3xl p-7 sm:p-8">
          <h2 className="text-lg font-bold tracking-[-0.02em] text-[#0B0D10]">Member Details</h2>
          <p className="mt-1 text-sm text-[#525866]">
            These account details automatically prefill your Dance Card and order invoices.
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
              {error}
            </div>
          )}
          {saved && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 animate-step-in">
              <Check className="h-4 w-4" />
              Profile updated.
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="acc-name" className="block text-xs font-semibold text-[#0B0D10]">
                Full Name
              </label>
              <input
                id="acc-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0B0D10]">Email Address</label>
              <input
                type="email"
                disabled
                value={member?.email || ''}
                className="mt-1.5 w-full rounded-[10px] border border-black/[0.07] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#71717A]"
              />
            </div>

            <div>
              <label htmlFor="acc-mobile" className="block text-xs font-semibold text-[#0B0D10]">
                Mobile Number (India)
              </label>
              <input
                id="acc-mobile"
                type="tel"
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="+91 98220 44120"
                className="input-exec mt-1.5 px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="btn-tactile mt-2 inline-flex items-center gap-2 rounded-xl bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#991B1B] disabled:opacity-60 cursor-pointer"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Changes
            </button>
          </form>
        </div>

        <div className="surface-card lg:col-span-5 rounded-3xl p-7 space-y-4 h-fit">
          <h2 className="text-base font-bold tracking-[-0.02em] text-[#0B0D10]">
            Wildcard Subdomain Setup
          </h2>
          <p className="text-xs leading-relaxed text-[#525866]">
            Member cards resolve dynamically by subdomain on your root domain. For production DNS under PixelKey:
          </p>
          <div className="rounded-2xl bg-[#0B0D10] p-4 font-mono text-xs text-white/85 space-y-1.5">
            <div>Type: CNAME (or A Record)</div>
            <div>Host: *.{config.rootDomain}</div>
            <div>Target: Your hosting gateway</div>
          </div>
          <p className="text-xs leading-relaxed text-[#71717A]">
            Published cards are also accessible immediately via{' '}
            <span className="font-mono text-[#0B0D10]">/card/your-subdomain</span>.
          </p>
        </div>
      </div>
    </DashboardLayout>
  );
}
