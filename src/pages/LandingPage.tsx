import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Check, Globe, Layers, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { BrandMark } from '../components/BrandMark.tsx';
import { DanceCardTemplate } from '../components/DanceCardTemplate.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import { DEMO_ASSETS } from '../lib/demoAssets.ts';
import { SHOWCASE_EXECUTIVE_CARD, formatInr } from '../shared/types.ts';

export function LandingPage() {
  const { member, config } = useAuth();
  const sampleUrl = `rohan-deshmukh.${config.rootDomain}`;

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#0B0D10]">
      {/* Restrained Glass Sticky Header (3-Zone Contract) */}
      <header className="glass-header sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-6 px-6">
          <Link to="/" className="whitespace-nowrap shrink-0 focus:outline-none">
            <BrandMark />
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-[13.5px] font-medium text-[#525866]">
            <a href="#preview" className="hover:text-[#0B0D10] transition-colors whitespace-nowrap shrink-0">
              Sample Dossier
            </a>
            <a href="#how-it-works" className="hover:text-[#0B0D10] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#pricing" className="hover:text-[#0B0D10] transition-colors whitespace-nowrap shrink-0">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to={member ? '/dashboard' : '/login'}
              className="hidden sm:inline-flex items-center rounded-lg px-3.5 py-2 text-[13px] font-semibold text-[#525866] hover:text-[#0B0D10] transition-colors whitespace-nowrap shrink-0"
            >
              {member ? 'Dashboard' : 'Log In'}
            </Link>
            <Link
              to={member ? '/dashboard' : '/signup'}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-lg bg-[#B91C1C] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#991B1B] shadow-[0_6px_18px_-8px_rgba(185,28,28,0.55)] whitespace-nowrap shrink-0"
            >
              {member ? 'Open Workspace' : 'Create Dance Card'}
            </Link>
          </div>
        </div>
      </header>

      {/* Executive Hero Section */}
      <section className="relative overflow-hidden border-b border-black/[0.06]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(55% 60% at 15% 15%, rgba(185,28,28,0.045) 0%, rgba(185,28,28,0) 70%), radial-gradient(45% 50% at 88% 75%, rgba(11,13,16,0.045) 0%, rgba(11,13,16,0) 70%)',
          }}
        />
        <div className="relative mx-auto grid max-w-[1240px] grid-cols-1 items-center gap-12 px-6 py-16 lg:grid-cols-12 lg:py-24">
          <div className="lg:col-span-6 animate-fade-rise">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B91C1C]">
              Project by PixelKey · Executive Profile Platform
            </p>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.06] tracking-[-0.035em] text-[#0B0D10] sm:text-[54px]">
              Be remembered before the meeting even ends.
            </h1>
            <p className="mt-6 max-w-[50ch] text-[16px] leading-[1.7] text-[#525866]">
              Craft a cinematic digital BNI Dance Card with real-time live preview, claim your permanent PixelKey subdomain, and share a referral-ready executive dossier at every chapter meeting.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3.5">
              <Link
                to={member ? '/dashboard' : '/signup'}
                className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#B91C1C] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#991B1B] shadow-[0_12px_28px_-10px_rgba(185,28,28,0.55)] whitespace-nowrap"
              >
                Start Your Dance Card
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#preview"
                className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-black/[0.12] bg-white px-5 py-3.5 text-sm font-semibold text-[#0B0D10] hover:border-black/[0.22] hover:bg-[#F4F4F5]/60 whitespace-nowrap"
              >
                View Sample Card
                <ArrowUpRight className="h-4 w-4 text-[#71717A]" />
              </a>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-black/[0.07] pt-6 text-xs font-medium text-[#525866]">
              <span className="tabular-nums">{formatInr(config.priceInr)} one-time publishing</span>
              <span className="text-black/20" aria-hidden="true">·</span>
              <span>Unlimited edits &amp; updates</span>
              <span className="text-black/20" aria-hidden="true">·</span>
              <span>Built for Givers Gain®</span>
            </div>
          </div>

          <div className="lg:col-span-6 animate-fade-rise-1">
            <div className="surface-obsidian relative overflow-hidden rounded-3xl p-2">
              <div className="relative aspect-[4/3] sm:aspect-[16/11] overflow-hidden rounded-2xl bg-[#111318]">
                <img
                  src={DEMO_ASSETS.heroNetworkingScene}
                  alt="Indian business executives networking at a chapter meeting"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover opacity-90"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D10]/90 via-[#0B0D10]/20 to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 rounded-2xl border border-white/15 bg-[#0B0D10]/60 backdrop-blur-md p-4 flex items-center gap-3.5 text-white">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/25">
                    <SafeImage
                      src={DEMO_ASSETS.memberFemaleAvatar}
                      alt="Meera Kulkarni, BNI member portrait"
                      fallbackName="Meera Kulkarni"
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-semibold tracking-tight truncate">
                      Every great referral starts with a clear story.
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[11px] text-white/70">
                      your-name.{config.rootDomain}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Executive Pillars */}
      <section className="border-b border-black/[0.06] bg-white">
        <div className="mx-auto grid max-w-[1240px] grid-cols-1 divide-y divide-black/[0.06] px-6 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {[
            {
              icon: Globe,
              title: 'Permanent PixelKey Subdomain',
              desc: (
                <>
                  Publish once at <span className="font-mono text-[12px] text-[#0B0D10]">name.{config.rootDomain}</span> with instant direct link sharing and one-tap vCard saving.
                </>
              ),
            },
            {
              icon: Layers,
              title: 'Structured Around BNI GAINS',
              desc: 'Organize Goals, Accomplishments, Contact Sphere, Skills, Clients, and Referral Asks with live side-by-side preview.',
            },
            {
              icon: ShieldCheck,
              title: 'Unlimited Executive Updates',
              desc: 'Refine your story, photo, or asks anytime your business grows—your live link remains permanently unchanged.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="py-10 sm:px-8 first:sm:pl-0 last:sm:pr-0">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B0D10] text-white">
                  <Icon className="h-4 w-4" />
                </span>
                <h2 className="mt-4 text-[15px] font-bold tracking-[-0.015em] text-[#0B0D10]">
                  {item.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#525866]">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Three-Step Process */}
      <section id="how-it-works" className="mx-auto max-w-[1240px] px-6 py-20 lg:py-24">
        <div className="max-w-xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B91C1C]">
            The Workflow
          </p>
          <h2 className="mt-3 text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[#0B0D10]">
            From draft to published dossier in three steps.
          </h2>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
          {[
            {
              num: '01',
              title: 'Shape your profile',
              desc: 'Enter your personal introduction, business story, GAINS worksheet, Contact Sphere, and referral asks with real-time live preview.',
            },
            {
              num: '02',
              title: 'Review & claim URL',
              desc: 'Inspect your executive dossier with empty sections hidden automatically, then select your personal PixelKey subdomain.',
            },
            {
              num: '03',
              title: 'Publish & share live',
              desc: `Complete the one-time ${formatInr(config.priceInr)} checkout to unlock your permanent link, QR code, invoice, and unlimited edits.`,
            },
          ].map((step) => (
            <div key={step.num} className="surface-card surface-card-hover rounded-2xl p-7">
              <div className="font-mono text-xs font-semibold text-[#B91C1C] tabular-nums">
                {step.num}
              </div>
              <h3 className="mt-4 text-lg font-bold tracking-[-0.02em] text-[#0B0D10]">
                {step.title}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[#525866]">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Red & White Showcase Section */}
      <section id="preview" className="relative overflow-hidden border-y border-[#E5E7EB] bg-[#FAFAFA] py-20 lg:py-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(50% 45% at 50% 0%, rgba(185,28,28,0.06) 0%, rgba(185,28,28,0) 70%)',
          }}
        />
        <div className="relative mx-auto max-w-[1160px] px-6">
          <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B91C1C]">
                Live Dossier Preview
              </p>
              <h2 className="mt-3 text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[#0B0D10]">
                Executive presence on every screen.
              </h2>
            </div>
            <Link
              to="/card/rohan-deshmukh"
              className="inline-flex items-center gap-1.5 font-mono text-xs text-[#525866] hover:text-[#B91C1C] transition-colors whitespace-nowrap"
            >
              {sampleUrl}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <DanceCardTemplate
            card={{
              ...SHOWCASE_EXECUTIVE_CARD,
              profilePhotoUrl: DEMO_ASSETS.executivePortrait,
              domain: {
                ...SHOWCASE_EXECUTIVE_CARD.domain!,
                fullUrl: sampleUrl,
              },
            }}
          />
        </div>
      </section>

      {/* Minimal Executive Pricing */}
      <section id="pricing" className="mx-auto max-w-[1240px] px-6 py-20 lg:py-24">
        <div className="surface-card mx-auto max-w-3xl overflow-hidden rounded-3xl">
          <div className="bg-[#0B0D10] px-8 py-9 sm:px-10 text-white flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#FCA5A5]">
                For BNI Members
              </p>
              <h2 className="mt-2.5 text-2xl sm:text-3xl font-bold tracking-[-0.025em]">
                One-Time Publishing
              </h2>
              <p className="mt-2 max-w-[42ch] text-sm leading-relaxed text-white/65">
                Transparent single fee with zero hidden renewals. Edit your card anytime your business evolves.
              </p>
            </div>
            <div className="shrink-0 sm:text-right">
              <div className="font-mono text-4xl sm:text-5xl font-bold tracking-tight tabular-nums">
                {formatInr(config.priceInr)}
              </div>
              <div className="mt-1 text-xs text-white/55">One-time · Inclusive</div>
            </div>
          </div>

          <div className="p-8 sm:p-10">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 text-sm text-[#3F3F46]">
              {[
                `Dedicated subdomain on ${config.rootDomain}`,
                'Split-screen editor with real-time live preview',
                'Executive dossier layout with direct link sharing',
                'Unlimited post-publish edits & regeneration',
                'Instant order history & printable invoice',
                'One-tap Call, WhatsApp, Email & vCard save',
              ].map((feature) => (
                <div key={feature} className="flex items-start gap-2.5">
                  <Check className="h-4 w-4 text-[#B91C1C] shrink-0 mt-0.5" />
                  <span>{feature}</span>
                </div>
              ))}
            </div>

            <div className="mt-9 flex flex-wrap items-center gap-4 border-t border-black/[0.06] pt-7">
              <Link
                to={member ? '/dashboard' : '/signup'}
                className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#B91C1C] px-6 py-3 text-sm font-semibold text-white hover:bg-[#991B1B] shadow-[0_10px_24px_-10px_rgba(185,28,28,0.5)]"
              >
                {member ? 'Go to Dashboard' : 'Create My Account'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/card/rohan-deshmukh"
                className="text-sm font-semibold text-[#525866] hover:text-[#0B0D10] transition-colors"
              >
                Open full sample view →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-black/[0.06] bg-white">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-4 px-6 py-8 sm:flex-row sm:items-center sm:justify-between text-xs text-[#71717A]">
          <div className="flex items-center gap-3">
            <BrandMark compact />
            <span>BNI Dance Card by PixelKey · © {new Date().getFullYear()}</span>
          </div>
          <div className="flex items-center gap-6 font-medium">
            <Link to="/login" className="hover:text-[#0B0D10] transition-colors">
              Member Login
            </Link>
            <Link to="/signup" className="hover:text-[#0B0D10] transition-colors">
              Sign Up
            </Link>
            <Link to="/dashboard" className="hover:text-[#0B0D10] transition-colors">
              Dashboard
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
