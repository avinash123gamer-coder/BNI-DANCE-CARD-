import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  CreditCard,
  Home,
  IdCard,
  LogOut,
  Menu,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { BrandMark } from './BrandMark.tsx';
import { SafeImage } from './SafeImage.tsx';
import { validateIndianMobile } from '../shared/types.ts';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: Home, exact: true },
  { to: '/dashboard/my-card', label: 'My Dance Card', icon: IdCard, exact: false },
  { to: '/dashboard/orders', label: 'Orders & Invoices', icon: CreditCard, exact: false },
  { to: '/dashboard/account', label: 'Account', icon: User, exact: false },
];

export function DashboardLayout({
  title,
  breadcrumb,
  actions,
  wide = false,
  children,
}: {
  title?: string;
  breadcrumb?: string;
  actions?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  const { member, logout, updateProfile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileInput, setMobileInput] = useState('');
  const [mobileSaving, setMobileSaving] = useState(false);
  const [mobileError, setMobileError] = useState('');

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleMobileSave = async (e: FormEvent) => {
    e.preventDefault();
    setMobileError('');
    if (!validateIndianMobile(mobileInput)) {
      setMobileError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setMobileSaving(true);
    try {
      await updateProfile({ mobile: mobileInput.trim() });
    } catch (err) {
      setMobileError(err instanceof Error ? err.message : 'Unable to save mobile number.');
    } finally {
      setMobileSaving(false);
    }
  };

  const isNavActive = (item: (typeof NAV_ITEMS)[number]) => {
    if (item.exact) return location.pathname === item.to;
    if (item.to === '/dashboard/my-card' && location.pathname.startsWith('/dashboard/dance-card')) {
      return true;
    }
    return location.pathname.startsWith(item.to);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-black/[0.07]">
      <div className="flex items-center justify-between px-5 h-16 border-b border-black/[0.06]">
        <Link to="/dashboard" onClick={() => setDrawerOpen(false)} className="focus:outline-none">
          <BrandMark />
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden rounded-lg p-2 text-[#525866] hover:bg-[#F4F4F5] hover:text-[#0B0D10] cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-0.5" aria-label="Dashboard navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item);
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setDrawerOpen(false)}
              className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13.5px] font-medium transition-all duration-200 whitespace-nowrap ${
                active
                  ? 'bg-[#0B0D10] text-white shadow-[0_6px_16px_-8px_rgba(11,13,16,0.45)]'
                  : 'text-[#525866] hover:bg-[#F4F4F5] hover:text-[#0B0D10]'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 transition-colors ${
                  active ? 'text-[#FCA5A5]' : 'text-[#71717A] group-hover:text-[#0B0D10]'
                }`}
              />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-black/[0.06] p-4 space-y-3">
        <div className="flex items-center gap-3 px-1">
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full ring-1 ring-black/10 bg-[#F4F4F5]">
            <SafeImage
              src={member?.avatarUrl}
              alt={member?.fullName || 'Member'}
              fallbackName={member?.fullName || 'BNI'}
              className="h-full w-full object-cover object-top text-xs"
            />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-[#0B0D10]">
              {member?.fullName}
            </div>
            <div className="truncate text-[11.5px] text-[#71717A]">{member?.email}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="btn-tactile flex w-full items-center gap-2 rounded-lg border border-black/[0.07] bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-[#525866] hover:border-[#B91C1C]/25 hover:bg-[#FEF2F2] hover:text-[#B91C1C] cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex text-[#0B0D10]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0B0D10]/45 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-[272px] max-w-[85vw] h-full shadow-2xl animate-step-in">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="glass-header sticky top-0 z-30 flex items-center justify-between gap-4 px-4 h-16 sm:px-8 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="lg:hidden rounded-lg p-2 text-[#525866] hover:bg-black/[0.05] shrink-0 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              {breadcrumb && (
                <div className="text-[11px] font-medium text-[#71717A] truncate tracking-wide">
                  {breadcrumb}
                </div>
              )}
              {title && (
                <h1 className="text-[15px] sm:text-[17px] font-bold tracking-[-0.025em] text-[#0B0D10] truncate">
                  {title}
                </h1>
              )}
            </div>
          </div>
          {actions && <div className="flex items-center gap-2.5 shrink-0">{actions}</div>}
        </header>

        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <div className={`mx-auto w-full ${wide ? 'max-w-[1440px]' : 'max-w-[1120px]'} animate-fade-rise`}>
            {member?.needsMobileOnboarding && (
              <form
                onSubmit={handleMobileSave}
                className="mb-6 flex flex-col gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:justify-between no-print"
              >
                <div>
                  <div className="text-sm font-semibold text-amber-950">
                    Add your Indian mobile number
                  </div>
                  <div className="text-xs text-amber-800/90">
                    We prefill this on your Dance Card contact details and order invoices.
                  </div>
                  {mobileError && (
                    <div className="mt-1 text-xs font-medium text-[#B91C1C]">{mobileError}</div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="tel"
                    value={mobileInput}
                    onChange={(e) => setMobileInput(e.target.value)}
                    placeholder="98220 44120"
                    className="input-exec w-40 px-3 py-2 text-sm tabular-nums"
                  />
                  <button
                    type="submit"
                    disabled={mobileSaving}
                    className="btn-tactile rounded-lg bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991B1B] whitespace-nowrap cursor-pointer"
                  >
                    {mobileSaving ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </form>
            )}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
