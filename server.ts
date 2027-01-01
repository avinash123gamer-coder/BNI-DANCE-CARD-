import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config();

import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, desc, eq, gt, isNull, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { createClient as createSupabaseServerClient } from './lib/supabase/server.js';
import { db } from './src/db/index.ts';
import {
  assets,
  danceCards,
  domains,
  invoices,
  orders,
  passwordResets,
  profiles,
  sessions,
} from './src/db/schema.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  detectImageMime,
  escapeHtml,
  generateOpaqueToken,
  generateReferenceCode,
  hashPassword,
  hashToken,
  sanitizeExternalUrl,
  signAssetUrl,
  verifyAssetSignature,
  verifyHmacSha256,
  verifyPassword,
} from './src/lib/security.ts';
import {
  calculateCompletion,
  normalizeIndianMobile,
  validateIndianMobile,
  validateSubdomain,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT'] || 3000);
const ROOT_DOMAIN = (process.env['ROOT_DOMAIN'] || process.env['VITE_ROOT_DOMAIN'] || 'dancecard.pixelkey.com').toLowerCase();
const PRICE_INR = Math.max(1, Number(process.env['DANCE_CARD_PRICE_INR'] || 499));
const RAZORPAY_KEY_ID = process.env['RAZORPAY_KEY_ID'] || '';
const RAZORPAY_KEY_SECRET = process.env['RAZORPAY_KEY_SECRET'] || '';
const RAZORPAY_WEBHOOK_SECRET = process.env['RAZORPAY_WEBHOOK_SECRET'] || '';
const RESEND_API_KEY = process.env['RESEND_API_KEY'] || '';
const RESEND_FROM_EMAIL = process.env['RESEND_FROM_EMAIL'] || 'invoices@pixelkey.com';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const app = express();
app.set('trust proxy', 1);

// ---------------------------------------------------------------------------
// Supabase SSR Cookie Helpers, OAuth Callback & Session Refresh Middleware
// ---------------------------------------------------------------------------
function parseCookieHeader(header: string | undefined): Array<{ name: string; value: string }> {
  if (!header) return [];
  return header
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const idx = part.indexOf('=');
      if (idx === -1) return null;
      const name = part.slice(0, idx).trim();
      const rawValue = part.slice(idx + 1).trim();
      try {
        return { name, value: decodeURIComponent(rawValue) };
      } catch {
        return { name, value: rawValue };
      }
    })
    .filter((entry): entry is { name: string; value: string } => Boolean(entry && entry.name));
}

function isRequestHttps(req: Request): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0]?.trim();
  return req.secure || req.protocol === 'https' || forwardedProto === 'https';
}

function getSafeRedirectPath(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return '/dashboard';
  }
  return value;
}

function createRequestSupabase(req: Request, res: Response) {
  const isHttps = isRequestHttps(req);
  const baseCookieOptions = {
    path: '/',
    sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
    secure: isHttps,
  };

  return createSupabaseServerClient({
    cookieOptions: baseCookieOptions,
    getAll: () => parseCookieHeader(req.headers.cookie),
    setAll: (cookiesToSet) => {
      for (const { name, value, options } of cookiesToSet) {
        const merged = {
          ...(options || {}),
          path: '/',
          sameSite: baseCookieOptions.sameSite,
          secure: baseCookieOptions.secure,
          // Keep Supabase auth cookies readable by @supabase/ssr browser client
          httpOnly: false,
        };
        res.cookie(name, value, merged);
      }
    },
  });
}

function hasSupabaseConfig(): boolean {
  return Boolean(
    String(process.env['NEXT_PUBLIC_SUPABASE_URL'] || '').trim() &&
      String(process.env['NEXT_PUBLIC_SUPABASE_ANON_KEY'] || '').trim(),
  );
}

// Guard against duplicate OAuth exchanges of the same code in concurrent requests
const recentExchangedCodes = new Map<string, number>();

app.get('/auth/callback', async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  const oauthError = typeof req.query.error === 'string' ? req.query.error : '';
  if (oauthError) {
    const reason = oauthError === 'access_denied' ? 'cancelled' : 'oauth_failed';
    res.redirect(302, `/login?auth_error=${encodeURIComponent(reason)}`);
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
  const nextPath = getSafeRedirectPath(req.query.next);

  if (!code) {
    res.redirect(302, '/login?auth_error=missing_code');
    return;
  }

  if (!hasSupabaseConfig()) {
    res.redirect(302, '/login?auth_error=not_configured');
    return;
  }

  // Prune old entries (> 60s)
  const now = Date.now();
  for (const [key, ts] of recentExchangedCodes.entries()) {
    if (now - ts > 60_000) recentExchangedCodes.delete(key);
  }
  if (recentExchangedCodes.has(code)) {
    const hasSessionCookie = parseCookieHeader(req.headers.cookie).some(
      ({ name }) => name.startsWith('sb-') && name.includes('-auth-token'),
    );
    res.redirect(302, hasSessionCookie ? nextPath : '/login?auth_error=exchange_failed');
    return;
  }

  try {
    const supabase = createRequestSupabase(req, res);
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) {
      res.redirect(302, '/login?auth_error=exchange_failed');
      return;
    }

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) {
      res.redirect(302, '/login?auth_error=verification_failed');
      return;
    }

    recentExchangedCodes.set(code, now);
    res.redirect(302, nextPath);
  } catch {
    res.redirect(302, '/login?auth_error=exchange_failed');
  }
});

// Clear any stale/chunked Supabase cookies cleanly on explicit logout
app.post('/auth/logout', (req: Request, res: Response) => {
  const isHttps = isRequestHttps(req);
  const cookies = parseCookieHeader(req.headers.cookie);
  for (const { name } of cookies) {
    if (name.startsWith('sb-')) {
      res.clearCookie(name, {
        path: '/',
        sameSite: isHttps ? 'none' : 'lax',
        secure: isHttps,
      });
    }
  }
  res.json({ ok: true });
});

// Express equivalent of Next.js middleware.js: refresh Supabase session cookies on page requests
app.use(async (req: Request, res: Response, next) => {
  if (
    req.method !== 'GET' ||
    !hasSupabaseConfig() ||
    req.path.startsWith('/api/') ||
    req.path.startsWith('/auth/') ||
    req.path.startsWith('/assets/') ||
    req.path.startsWith('/src/') ||
    req.path.startsWith('/@') ||
    req.path.startsWith('/node_modules/') ||
    /\.[a-z0-9]{1,8}$/i.test(req.path)
  ) {
    next();
    return;
  }

  const incomingCookies = parseCookieHeader(req.headers.cookie);
  const hasSbAuthCookie = incomingCookies.some(
    ({ name }) => name.startsWith('sb-') && name.includes('-auth-token'),
  );
  if (!hasSbAuthCookie) {
    next();
    return;
  }

  try {
    const supabase = createRequestSupabase(req, res);
    await supabase.auth.getUser();
  } catch {
    // Never block page rendering or trigger redirect loops on transient network hiccups
  }
  next();
});

// ---------------------------------------------------------------------------
// Razorpay Webhook (requires raw body for HMAC verification BEFORE json())
// ---------------------------------------------------------------------------
app.post(
  '/api/payments/webhook',
  express.raw({ type: 'application/json', limit: '1mb' }),
  async (req: Request, res: Response) => {
    try {
      if (!RAZORPAY_WEBHOOK_SECRET) {
        res.status(503).json({ error: 'Razorpay webhook secret is not configured.' });
        return;
      }

      const signature = String(req.headers['x-razorpay-signature'] || '');
      const rawBody = req.body instanceof Buffer ? req.body : Buffer.from('');

      if (!verifyHmacSha256(rawBody, signature, RAZORPAY_WEBHOOK_SECRET)) {
        res.status(400).json({ error: 'Invalid webhook signature.' });
        return;
      }

      const payload = JSON.parse(rawBody.toString('utf8'));
      const event = String(payload?.event || '');

      if (event === 'payment.captured' || event === 'order.paid') {
        const paymentEntity = payload?.payload?.payment?.entity;
        const orderEntity = payload?.payload?.order?.entity;
        const razorpayOrderId = String(paymentEntity?.order_id || orderEntity?.id || '');
        const razorpayPaymentId = String(paymentEntity?.id || '');

        if (razorpayOrderId && razorpayPaymentId) {
          await finalizeVerifiedPayment({
            razorpayOrderId,
            razorpayPaymentId,
            razorpaySignature: signature,
          });
        }
      }

      res.json({ received: true });
    } catch (error) {
      console.error('Webhook processing error:', error);
      res.status(500).json({ error: 'Webhook processing failed.' });
    }
  },
);

app.use(express.json({ limit: '8mb' }));

// Basic security headers without breaking iframe preview
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ---------------------------------------------------------------------------
// Zod Validation Schemas
// ---------------------------------------------------------------------------
const signupSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name.').max(120),
  email: z.string().trim().email('Please enter a valid email address.').max(180),
  mobile: z.string().trim().refine(validateIndianMobile, 'Enter a valid 10-digit Indian mobile number.'),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  mobile: z.string().trim().refine(validateIndianMobile, 'Enter a valid 10-digit Indian mobile number.').optional(),
});

const danceCardPayloadSchema = z.object({
  profilePhotoAssetId: z.string().uuid().nullable().optional(),
  profilePhotoUrl: z.string().max(500).nullable().optional(),
  personalInformation: z
    .object({
      introduction: z.string().max(2000).optional(),
    })
    .optional(),
  businessInformation: z
    .object({
      companyName: z.string().max(180).optional(),
      businessCategory: z.string().max(180).optional(),
      yearsInBusiness: z.string().max(60).optional(),
      officeLocation: z.string().max(200).optional(),
      previousExperience: z.string().max(1500).optional(),
      chapterName: z.string().max(140).optional(),
      designation: z.string().max(140).optional(),
      website: z.string().max(250).optional(),
    })
    .optional(),
  familyInformation: z
    .object({
      fatherName: z.string().max(140).optional(),
      motherName: z.string().max(140).optional(),
      spouseName: z.string().max(140).optional(),
      childrenNames: z.string().max(220).optional(),
    })
    .optional(),
  personalInterests: z
    .object({
      hobbies: z.string().max(600).optional(),
      burningDesire: z.string().max(600).optional(),
      keyToSuccess: z.string().max(600).optional(),
      unknownFact: z.string().max(600).optional(),
    })
    .optional(),
  professionalProfile: z
    .object({
      professionalGoal: z.string().max(1000).optional(),
      accomplishments: z.string().max(1500).optional(),
      activitiesInterests: z.string().max(1000).optional(),
      networks: z.string().max(1000).optional(),
      skills: z.array(z.string().max(120)).max(25).optional(),
      strengths: z.array(z.string().max(120)).max(25).optional(),
      topCustomers: z.array(z.string().max(160)).max(25).optional(),
    })
    .optional(),
  networkingInformation: z
    .object({
      contactSphere: z
        .array(
          z.object({
            category: z.string().max(140),
            name: z.string().max(140).optional(),
          }),
        )
        .max(12)
        .optional(),
      specificReferrals: z.string().max(1200).optional(),
      targetConnections: z.string().max(1200).optional(),
      helpfulIntroductions: z.string().max(1200).optional(),
      officeAddress: z.string().max(500).optional(),
      contactMobile: z.string().max(40).optional(),
      contactEmail: z.string().max(180).optional(),
    })
    .optional(),
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
async function createSessionForUser(userId: string): Promise<string> {
  const token = generateOpaqueToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(sessions).values({ userId, tokenHash, expiresAt });
  return token;
}

function formatOwnerAssetUrl(rawUrl: string | null | undefined, ownerUserId: string, isPublic = false): string | null {
  if (!rawUrl) return null;
  if (isPublic) return rawUrl;
  const match = /^\/api\/assets\/([0-9a-f-]{36})(?:\?.*)?$/i.exec(rawUrl.trim());
  if (!match) return rawUrl;
  return signAssetUrl(match[1], ownerUserId);
}

async function getCardWithDomain(cardId: string) {
  const rows = await db
    .select({
      card: danceCards,
      domain: domains,
    })
    .from(danceCards)
    .leftJoin(domains, eq(domains.danceCardId, danceCards.id))
    .where(eq(danceCards.id, cardId))
    .limit(1);

  if (!rows[0]) return null;
  const { card, domain } = rows[0];
  const isCardPublic = card.status === 'active';
  return {
    ...card,
    profilePhotoUrl: formatOwnerAssetUrl(card.profilePhotoUrl, card.userId, isCardPublic),
    domain: domain
      ? {
          id: domain.id,
          subdomain: domain.subdomain,
          fullUrl: domain.fullUrl,
          status: domain.status,
          isLocked: domain.isLocked,
          confirmedAt: domain.confirmedAt,
        }
      : null,
  };
}

async function sendInvoiceEmail(params: {
  to: string;
  fullName: string;
  invoiceNumber: string;
  orderNumber: string;
  amountInr: number;
  fullUrl: string;
  paymentId: string;
}): Promise<'sent' | 'not_configured' | 'failed'> {
  if (!RESEND_API_KEY) {
    return 'not_configured';
  }
  try {
    const html = `
      <div style="font-family: 'DM Sans', Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1F2937; border: 1px solid #E2E8F0; border-radius: 10px; overflow: hidden;">
        <div style="background: #CF2030; color: #FFFFFF; padding: 24px 28px;">
          <div style="font-weight: 800; font-size: 20px; letter-spacing: -0.02em;">BNI Dance Card by PixelKey</div>
          <div style="font-size: 13px; opacity: 0.9; margin-top: 4px;">Payment Receipt & Tax Invoice</div>
        </div>
        <div style="padding: 28px;">
          <p style="margin: 0 0 16px;">Dear ${escapeHtml(params.fullName)},</p>
          <p style="margin: 0 0 20px; color: #475569;">Congratulations! Your BNI Dance Card payment has been verified and your digital card is now live.</p>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 20px;">
            <tr><td style="padding: 8px 0; color: #64748B;">Invoice Number</td><td style="padding: 8px 0; text-align: right; font-weight: 600;">${escapeHtml(params.invoiceNumber)}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748B;">Order Reference</td><td style="padding: 8px 0; text-align: right; font-weight: 600;">${escapeHtml(params.orderNumber)}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748B;">Payment ID</td><td style="padding: 8px 0; text-align: right;">${escapeHtml(params.paymentId)}</td></tr>
            <tr><td style="padding: 8px 0; color: #64748B;">Live URL</td><td style="padding: 8px 0; text-align: right; color: #CF2030; font-weight: 600;">https://${escapeHtml(params.fullUrl)}</td></tr>
            <tr style="border-top: 1px solid #E2E8F0;"><td style="padding: 12px 0; font-weight: 700;">Total Paid</td><td style="padding: 12px 0; text-align: right; font-weight: 700;">INR ${params.amountInr}</td></tr>
          </table>
          <p style="margin: 0; font-size: 13px; color: #64748B;">Givers Gain — Turn Every Connection Into Lasting Business Growth.</p>
        </div>
      </div>
    `;
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: RESEND_FROM_EMAIL,
        to: [params.to],
        subject: `Invoice ${params.invoiceNumber} — Your BNI Dance Card is Live`,
        html,
      }),
    });
    return response.ok ? 'sent' : 'failed';
  } catch (error) {
    console.error('Invoice email delivery failed:', error);
    return 'failed';
  }
}

async function finalizeVerifiedPayment(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}) {
  const result = await db.transaction(async (tx) => {
    const existingOrders = await tx
      .select()
      .from(orders)
      .where(eq(orders.razorpayOrderId, params.razorpayOrderId))
      .limit(1);

    const orderRow = existingOrders[0];
    if (!orderRow) {
      throw new Error('Order not found for payment verification.');
    }

    // Idempotent return if already processed
    if (orderRow.paymentStatus === 'paid') {
      const existingInv = await tx
        .select()
        .from(invoices)
        .where(eq(invoices.orderId, orderRow.id))
        .limit(1);
      const existingDomain = await tx
        .select()
        .from(domains)
        .where(eq(domains.danceCardId, orderRow.danceCardId))
        .limit(1);
      return {
        order: orderRow,
        invoice: existingInv[0] || null,
        domain: existingDomain[0] || null,
        newlyActivated: false,
      };
    }

    const paidAt = new Date();
    const fullUrl = `${orderRow.subdomainReserved}.${ROOT_DOMAIN}`;

    const [updatedOrder] = await tx
      .update(orders)
      .set({
        paymentStatus: 'paid',
        razorpayPaymentId: params.razorpayPaymentId,
        razorpaySignature: params.razorpaySignature,
        paidAt,
      })
      .where(eq(orders.id, orderRow.id))
      .returning();

    // Activate card
    const [updatedCard] = await tx
      .update(danceCards)
      .set({
        status: 'active',
        updatedAt: paidAt,
      })
      .where(eq(danceCards.id, orderRow.danceCardId))
      .returning();

    // Publish associated profile photo asset strictly after payment
    if (updatedCard?.profilePhotoAssetId) {
      await tx
        .update(assets)
        .set({ isPublic: true, danceCardId: updatedCard.id })
        .where(and(eq(assets.id, updatedCard.profilePhotoAssetId), eq(assets.userId, orderRow.userId)));
    }

    // Lock subdomain permanently
    const [domainRow] = await tx
      .insert(domains)
      .values({
        userId: orderRow.userId,
        danceCardId: orderRow.danceCardId,
        subdomain: orderRow.subdomainReserved,
        fullUrl,
        status: 'active',
        isLocked: true,
        confirmedAt: paidAt,
      })
      .onConflictDoUpdate({
        target: domains.danceCardId,
        set: {
          subdomain: orderRow.subdomainReserved,
          fullUrl,
          status: 'active',
          isLocked: true,
          confirmedAt: paidAt,
        },
      })
      .returning();

    // Create invoice idempotently
    const invoiceNumber = generateReferenceCode('PK-INV');
    const existingInv = await tx
      .select()
      .from(invoices)
      .where(eq(invoices.orderId, orderRow.id))
      .limit(1);

    let invoiceRow = existingInv[0];
    if (!invoiceRow) {
      const [createdInv] = await tx
        .insert(invoices)
        .values({
          orderId: orderRow.id,
          userId: orderRow.userId,
          invoiceNumber,
          emailStatus: 'pending',
          issuedAt: paidAt,
        })
        .returning();
      invoiceRow = createdInv;
    }

    return {
      order: updatedOrder,
      invoice: invoiceRow,
      domain: domainRow,
      newlyActivated: true,
    };
  });

  if (result.newlyActivated && result.invoice && result.domain) {
    const profileRows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, result.order.userId))
      .limit(1);
    const member = profileRows[0];
    if (member) {
      const emailStatus = await sendInvoiceEmail({
        to: member.email,
        fullName: member.fullName,
        invoiceNumber: result.invoice.invoiceNumber,
        orderNumber: result.order.orderNumber,
        amountInr: result.order.amountInr,
        fullUrl: result.domain.fullUrl,
        paymentId: params.razorpayPaymentId,
      });
      await db
        .update(invoices)
        .set({ emailStatus })
        .where(eq(invoices.id, result.invoice.id));
      result.invoice.emailStatus = emailStatus;
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Public Config & Multi-Tenant Host Resolution
// ---------------------------------------------------------------------------
app.get('/api/config', (_req, res) => {
  res.json({
    rootDomain: ROOT_DOMAIN,
    priceInr: PRICE_INR,
    razorpayKeyId: RAZORPAY_KEY_ID || null,
    razorpayConfigured: Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET),
    emailConfigured: Boolean(RESEND_API_KEY),
  });
});

app.get('/api/public/resolve-host', async (req, res) => {
  try {
    const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase()
      .split(':')[0];

    const rootSuffix = `.${ROOT_DOMAIN}`;
    if (!forwardedHost || !forwardedHost.endsWith(rootSuffix)) {
      res.json({ subdomain: null });
      return;
    }

    const subdomain = forwardedHost.slice(0, -rootSuffix.length);
    if (!subdomain || subdomain === 'www' || subdomain.includes('.')) {
      res.json({ subdomain: null });
      return;
    }

    const card = await fetchPublicCardBySubdomain(subdomain);
    res.json({ subdomain, card });
  } catch (error) {
    console.error('Host resolution error:', error);
    res.status(500).json({ error: 'Unable to resolve domain.' });
  }
});

async function fetchPublicCardBySubdomain(rawSubdomain: string) {
  const { valid, cleaned } = validateSubdomain(rawSubdomain);
  if (!valid) return null;

  const rows = await db
    .select({
      domain: domains,
      card: danceCards,
      ownerName: profiles.fullName,
      ownerEmail: profiles.email,
      ownerMobile: profiles.mobile,
    })
    .from(domains)
    .innerJoin(danceCards, eq(domains.danceCardId, danceCards.id))
    .innerJoin(profiles, eq(danceCards.userId, profiles.id))
    .where(
      and(
        eq(domains.subdomain, cleaned),
        eq(domains.status, 'active'),
        eq(domains.isLocked, true),
        eq(danceCards.status, 'active'),
      ),
    )
    .limit(1);

  if (!rows[0]) return null;
  const { domain, card, ownerName, ownerEmail, ownerMobile } = rows[0];

  return {
    id: card.id,
    userId: card.userId,
    profilePhotoAssetId: card.profilePhotoAssetId,
    profilePhotoUrl: card.profilePhotoUrl,
    personalInformation: card.personalInformation,
    businessInformation: card.businessInformation,
    familyInformation: card.familyInformation,
    personalInterests: card.personalInterests,
    professionalProfile: card.professionalProfile,
    networkingInformation: card.networkingInformation,
    status: card.status,
    editCount: card.editCount,
    maxFreeEdits: card.maxFreeEdits,
    completionPercent: card.completionPercent,
    createdAt: card.createdAt,
    updatedAt: card.updatedAt,
    domain: {
      id: domain.id,
      subdomain: domain.subdomain,
      fullUrl: domain.fullUrl,
      status: domain.status,
      isLocked: domain.isLocked,
      confirmedAt: domain.confirmedAt,
    },
    owner: {
      fullName: ownerName,
      email: ownerEmail,
      mobile: ownerMobile,
    },
  };
}

app.get('/api/public/card/:subdomain', async (req, res) => {
  try {
    const card = await fetchPublicCardBySubdomain(req.params.subdomain);
    if (!card) {
      res.status(404).json({ error: 'Dance Card not found or not yet published.' });
      return;
    }
    res.json({ card });
  } catch (error) {
    console.error('Public card lookup failed:', error);
    res.status(500).json({ error: 'Unable to load Dance Card.' });
  }
});

// ---------------------------------------------------------------------------
// Authentication Routes
// ---------------------------------------------------------------------------
app.post('/api/auth/signup', async (req, res) => {
  try {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid signup data.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const mobile = normalizeIndianMobile(parsed.data.mobile);
    const existing = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(eq(profiles.email, email))
      .limit(1);

    if (existing[0]) {
      res.status(409).json({ error: 'An account with this email already exists. Please log in.' });
      return;
    }

    const passwordHash = hashPassword(parsed.data.password);
    const [created] = await db
      .insert(profiles)
      .values({
        fullName: parsed.data.fullName,
        email,
        mobile,
        passwordHash,
      })
      .returning({
        id: profiles.id,
        fullName: profiles.fullName,
        email: profiles.email,
        mobile: profiles.mobile,
        avatarUrl: profiles.avatarUrl,
        createdAt: profiles.createdAt,
      });

    const token = await createSessionForUser(created.id);
    res.status(201).json({
      token,
      member: {
        ...created,
        authMethod: 'password',
        needsMobileOnboarding: !created.mobile,
      },
    });
  } catch (error) {
    console.error('Signup failed:', error);
    res.status(500).json({ error: 'Unable to create account right now.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const rows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, email))
      .limit(1);

    const profileRow = rows[0];
    if (!profileRow || !profileRow.passwordHash) {
      res.status(401).json({
        error: 'Invalid email or password.',
      });
      return;
    }

    if (!verifyPassword(parsed.data.password, profileRow.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = await createSessionForUser(profileRow.id);
    res.json({
      token,
      member: {
        id: profileRow.id,
        fullName: profileRow.fullName,
        email: profileRow.email,
        mobile: profileRow.mobile,
        avatarUrl: profileRow.avatarUrl,
        authMethod: 'password',
        needsMobileOnboarding: !profileRow.mobile,
        createdAt: profileRow.createdAt,
      },
    });
  } catch (error) {
    console.error('Login failed:', error);
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  try {
    const header = req.headers.authorization;
    if (header?.startsWith('Bearer ')) {
      const token = header.slice('Bearer '.length).trim();
      if (/^[a-f0-9]{64}$/i.test(token)) {
        await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
      }
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Logout error:', error);
    res.json({ ok: true });
  }
});

app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const email = z.string().trim().email().safeParse(req.body?.email);
    if (!email.success) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const rows = await db
      .select({ id: profiles.id, fullName: profiles.fullName, email: profiles.email })
      .from(profiles)
      .where(eq(profiles.email, email.data.toLowerCase()))
      .limit(1);

    let emailSent = false;
    if (rows[0]) {
      const rawToken = generateOpaqueToken();
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
      await db.insert(passwordResets).values({
        userId: rows[0].id,
        tokenHash,
        expiresAt,
      });

      if (RESEND_API_KEY) {
        const baseUrl = process.env['APP_URL'] || `https://${ROOT_DOMAIN}`;
        const resetLink = `${baseUrl.replace(/\/$/, '')}/forgot-password?token=${rawToken}`;
        const r = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: RESEND_FROM_EMAIL,
            to: [rows[0].email],
            subject: 'Reset your BNI Dance Card password',
            html: `<p>Hello ${escapeHtml(rows[0].fullName)},</p><p>Use the link below to reset your password (valid for 1 hour):</p><p><a href="${escapeHtml(resetLink)}">${escapeHtml(resetLink)}</a></p>`,
          }),
        });
        emailSent = r.ok;
      }
    }

    res.json({
      ok: true,
      emailConfigured: Boolean(RESEND_API_KEY),
      message: RESEND_API_KEY && emailSent
        ? 'If an account matches that email, a password reset link has been sent.'
        : 'Password reset email delivery requires RESEND_API_KEY to be configured in Settings. If you use Google sign-in, continue directly with Google.',
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: 'Unable to process password reset request.' });
  }
});

app.post('/api/auth/reset-password', async (req, res) => {
  try {
    const schema = z.object({
      token: z.string().regex(/^[a-f0-9]{64}$/i, 'Invalid reset token.'),
      password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid request.' });
      return;
    }

    const tokenHash = hashToken(parsed.data.token);
    const rows = await db
      .select()
      .from(passwordResets)
      .where(
        and(
          eq(passwordResets.tokenHash, tokenHash),
          gt(passwordResets.expiresAt, new Date()),
          isNull(passwordResets.usedAt),
        ),
      )
      .limit(1);

    if (!rows[0]) {
      res.status(400).json({ error: 'This reset link is invalid or has expired.' });
      return;
    }

    const newHash = hashPassword(parsed.data.password);
    await db.transaction(async (tx) => {
      await tx.update(profiles).set({ passwordHash: newHash, updatedAt: new Date() }).where(eq(profiles.id, rows[0].userId));
      await tx.update(passwordResets).set({ usedAt: new Date() }).where(eq(passwordResets.id, rows[0].id));
      await tx.delete(sessions).where(eq(sessions.userId, rows[0].userId));
    });

    res.json({ ok: true, message: 'Password updated. Please sign in with your new password.' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Unable to reset password.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  res.json({
    member: {
      ...req.member!,
      avatarUrl: formatOwnerAssetUrl(req.member!.avatarUrl, req.member!.id, false),
      needsMobileOnboarding: !req.member!.mobile,
    },
  });
});

app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile update.' });
      return;
    }

    const updates: Partial<typeof profiles.$inferInsert> = { updatedAt: new Date() };
    if (parsed.data.fullName) updates.fullName = parsed.data.fullName;
    if (parsed.data.mobile) updates.mobile = normalizeIndianMobile(parsed.data.mobile);

    const [updated] = await db
      .update(profiles)
      .set(updates)
      .where(eq(profiles.id, req.member!.id))
      .returning({
        id: profiles.id,
        fullName: profiles.fullName,
        email: profiles.email,
        mobile: profiles.mobile,
        avatarUrl: profiles.avatarUrl,
      });

    res.json({
      member: {
        ...updated,
        avatarUrl: formatOwnerAssetUrl(updated.avatarUrl, updated.id, false),
        authMethod: req.member!.authMethod,
        needsMobileOnboarding: !updated.mobile,
      },
    });
  } catch (error) {
    console.error('Profile update failed:', error);
    res.status(500).json({ error: 'Unable to update profile.' });
  }
});

// ---------------------------------------------------------------------------
// Secure Photo Upload & Serving
// ---------------------------------------------------------------------------
app.post('/api/uploads/photo', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dataUrl = String(req.body?.dataUrl || '');
    const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Only PNG and JPG images are supported.' });
      return;
    }

    const base64Body = match[2];
    const buffer = Buffer.from(base64Body, 'base64');
    if (buffer.length === 0 || buffer.length > 3 * 1024 * 1024) {
      res.status(400).json({ error: 'Profile photograph must be smaller than 3 MB.' });
      return;
    }

    const detectedMime = detectImageMime(buffer);
    if (!detectedMime) {
      res.status(400).json({ error: 'Uploaded file is not a valid PNG or JPG image.' });
      return;
    }

    const danceCardId = typeof req.body?.danceCardId === 'string' ? req.body.danceCardId : null;
    let validCardId: string | null = null;
    let previousAssetId: string | null = null;
    let isPublic = false;

    if (danceCardId && /^[0-9a-f-]{36}$/i.test(danceCardId)) {
      const cardRows = await db
        .select({
          id: danceCards.id,
          userId: danceCards.userId,
          status: danceCards.status,
          profilePhotoAssetId: danceCards.profilePhotoAssetId,
        })
        .from(danceCards)
        .where(and(eq(danceCards.id, danceCardId), eq(danceCards.userId, req.member!.id)))
        .limit(1);
      if (cardRows[0]) {
        validCardId = cardRows[0].id;
        previousAssetId = cardRows[0].profilePhotoAssetId;
        isPublic = cardRows[0].status === 'active';
      }
    }

    const [created] = await db
      .insert(assets)
      .values({
        userId: req.member!.id,
        danceCardId: validCardId,
        mimeType: detectedMime,
        sizeBytes: buffer.length,
        base64Data: base64Body,
        isPublic,
      })
      .returning({ id: assets.id });

    // Store clean permanent path in DB (never temporary blob URLs or expiring query params)
    const storageUrl = `/api/assets/${created.id}`;
    await db
      .update(profiles)
      .set({ avatarUrl: storageUrl, updatedAt: new Date() })
      .where(eq(profiles.id, req.member!.id));

    if (validCardId) {
      await db
        .update(danceCards)
        .set({
          profilePhotoAssetId: created.id,
          profilePhotoUrl: storageUrl,
          updatedAt: new Date(),
        })
        .where(and(eq(danceCards.id, validCardId), eq(danceCards.userId, req.member!.id)));
    }

    // Safely remove obsolete replaced photo asset after new upload & DB reference succeed
    if (previousAssetId && previousAssetId !== created.id) {
      const stillReferenced = await db
        .select({ id: danceCards.id })
        .from(danceCards)
        .where(eq(danceCards.profilePhotoAssetId, previousAssetId))
        .limit(1);
      if (!stillReferenced[0]) {
        await db
          .delete(assets)
          .where(and(eq(assets.id, previousAssetId), eq(assets.userId, req.member!.id)));
      }
    }

    const displayUrl = isPublic ? storageUrl : signAssetUrl(created.id, req.member!.id);
    res.status(201).json({
      assetId: created.id,
      url: displayUrl,
      storageUrl,
    });
  } catch (error) {
    console.error('Photo upload failed:', error);
    res.status(500).json({ error: 'Unable to upload profile photograph.' });
  }
});

app.get('/api/assets/:id', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const id = req.params.id;
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      res.status(404).end();
      return;
    }

    const rows = await db
      .select()
      .from(assets)
      .where(eq(assets.id, id))
      .limit(1);

    const asset = rows[0];
    if (!asset) {
      res.status(404).end();
      return;
    }

    const isOwner = Boolean(req.member && req.member.id === asset.userId);
    const hasValidSig = verifyAssetSignature(asset.id, asset.userId, req.query.exp, req.query.sig);

    if (!asset.isPublic && !isOwner && !hasValidSig) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const buffer = Buffer.from(asset.base64Data, 'base64');
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Cache-Control', asset.isPublic ? 'public, max-age=86400' : 'private, max-age=3600');
    res.send(buffer);
  } catch (error) {
    console.error('Asset fetch failed:', error);
    res.status(500).end();
  }
});

// ---------------------------------------------------------------------------
// Dance Cards CRUD & Autosave
// ---------------------------------------------------------------------------
app.get('/api/dance-cards', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        card: danceCards,
        domain: domains,
      })
      .from(danceCards)
      .leftJoin(domains, eq(domains.danceCardId, danceCards.id))
      .where(eq(danceCards.userId, req.member!.id))
      .orderBy(desc(danceCards.updatedAt));

    const cards = rows.map(({ card, domain }) => ({
      ...card,
      profilePhotoUrl: formatOwnerAssetUrl(card.profilePhotoUrl, card.userId, card.status === 'active'),
      domain: domain
        ? {
            id: domain.id,
            subdomain: domain.subdomain,
            fullUrl: domain.fullUrl,
            status: domain.status,
            isLocked: domain.isLocked,
            confirmedAt: domain.confirmedAt,
          }
        : null,
      owner: {
        fullName: req.member!.fullName,
        email: req.member!.email,
        mobile: req.member!.mobile,
      },
    }));

    res.json({ cards });
  } catch (error) {
    console.error('Fetch dance cards failed:', error);
    res.status(500).json({ error: 'Unable to load your Dance Cards.' });
  }
});

app.get('/api/dance-cards/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) {
      res.status(404).json({ error: 'Dance Card not found.' });
      return;
    }

    const card = await getCardWithDomain(req.params.id);
    if (!card || card.userId !== req.member!.id) {
      res.status(404).json({ error: 'Dance Card not found.' });
      return;
    }

    res.json({
      card: {
        ...card,
        owner: {
          fullName: req.member!.fullName,
          email: req.member!.email,
          mobile: req.member!.mobile,
        },
      },
    });
  } catch (error) {
    console.error('Get dance card failed:', error);
    res.status(500).json({ error: 'Unable to load Dance Card.' });
  }
});

app.post('/api/dance-cards', requireAuth, async (req: AuthRequest, res) => {
  try {
    const existingRows = await db
      .select()
      .from(danceCards)
      .where(eq(danceCards.userId, req.member!.id))
      .orderBy(desc(danceCards.updatedAt));

    const activeCard = existingRows.find((c) => c.status === 'active');
    if (activeCard) {
      res.status(409).json({
        error: 'You already have an active published Dance Card. Use Edit My Dance Card to update it.',
        cardId: activeCard.id,
      });
      return;
    }

    const draftCard = existingRows.find((c) => c.status === 'draft' || c.status === 'payment_pending');
    if (draftCard) {
      const fullCard = await getCardWithDomain(draftCard.id);
      res.json({
        card: {
          ...fullCard,
          owner: {
            fullName: req.member!.fullName,
            email: req.member!.email,
            mobile: req.member!.mobile,
          },
        },
        reused: true,
      });
      return;
    }

    const [created] = await db
      .insert(danceCards)
      .values({
        userId: req.member!.id,
        profilePhotoUrl: req.member!.avatarUrl?.startsWith('/api/assets/') ? req.member!.avatarUrl : null,
        networkingInformation: {
          contactMobile: req.member!.mobile,
          contactEmail: req.member!.email,
          contactSphere: [],
        },
        professionalProfile: {
          skills: [],
          strengths: [],
          topCustomers: [],
        },
        status: 'draft',
        editCount: 0,
        maxFreeEdits: 3,
        completionPercent: 0,
      })
      .returning();

    res.status(201).json({
      card: {
        ...created,
        profilePhotoUrl: formatOwnerAssetUrl(created.profilePhotoUrl, req.member!.id, false),
        domain: null,
        owner: {
          fullName: req.member!.fullName,
          email: req.member!.email,
          mobile: req.member!.mobile,
        },
      },
      reused: false,
    });
  } catch (error) {
    console.error('Create dance card failed:', error);
    res.status(500).json({ error: 'Unable to create Dance Card.' });
  }
});

function sanitizeCardData(data: z.infer<typeof danceCardPayloadSchema>) {
  const businessInfo = data.businessInformation
    ? {
        ...data.businessInformation,
        website: sanitizeExternalUrl(data.businessInformation.website),
      }
    : undefined;

  const profProfile = data.professionalProfile
    ? {
        ...data.professionalProfile,
        skills: (data.professionalProfile.skills || []).map((s) => s.trim()).filter(Boolean),
        strengths: (data.professionalProfile.strengths || []).map((s) => s.trim()).filter(Boolean),
        topCustomers: (data.professionalProfile.topCustomers || []).map((s) => s.trim()).filter(Boolean),
      }
    : undefined;

  const netInfo = data.networkingInformation
    ? {
        ...data.networkingInformation,
        contactSphere: (data.networkingInformation.contactSphere || []).filter(
          (item) => item.category.trim() || (item.name && item.name.trim()),
        ),
      }
    : undefined;

  return {
    businessInfo,
    profProfile,
    netInfo,
  };
}

app.patch('/api/dance-cards/:id/draft', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) {
      res.status(404).json({ error: 'Dance Card not found.' });
      return;
    }

    const parsed = danceCardPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid questionnaire data.' });
      return;
    }

    const existingRows = await db
      .select()
      .from(danceCards)
      .where(and(eq(danceCards.id, req.params.id), eq(danceCards.userId, req.member!.id)))
      .limit(1);

    const current = existingRows[0];
    if (!current) {
      res.status(404).json({ error: 'Dance Card not found.' });
      return;
    }

    // Active cards must use the atomic /regenerate endpoint for saving changes
    if (current.status === 'active') {
      res.status(400).json({
        error: 'Published Dance Cards must be saved via Update & Regenerate.',
      });
      return;
    }

    const { businessInfo, profProfile, netInfo } = sanitizeCardData(parsed.data);

    // Ensure any assetId belongs strictly to this user
    let photoAssetId = current.profilePhotoAssetId;
    let photoUrl = current.profilePhotoUrl;
    if (parsed.data.profilePhotoAssetId !== undefined) {
      if (parsed.data.profilePhotoAssetId === null) {
        photoAssetId = null;
        photoUrl = null;
      } else {
        const assetRows = await db
          .select({ id: assets.id })
          .from(assets)
          .where(and(eq(assets.id, parsed.data.profilePhotoAssetId), eq(assets.userId, req.member!.id)))
          .limit(1);
        if (assetRows[0]) {
          photoAssetId = assetRows[0].id;
          photoUrl = `/api/assets/${assetRows[0].id}`;
        }
      }
    }

    const merged = {
      profilePhotoAssetId: photoAssetId,
      profilePhotoUrl: photoUrl,
      personalInformation: parsed.data.personalInformation ?? current.personalInformation,
      businessInformation: businessInfo ?? current.businessInformation,
      familyInformation: parsed.data.familyInformation ?? current.familyInformation,
      personalInterests: parsed.data.personalInterests ?? current.personalInterests,
      professionalProfile: profProfile ?? current.professionalProfile,
      networkingInformation: netInfo ?? current.networkingInformation,
    };

    const completionPercent = calculateCompletion(merged);

    const [updated] = await db
      .update(danceCards)
      .set({
        ...merged,
        completionPercent,
        updatedAt: new Date(),
      })
      .where(and(eq(danceCards.id, current.id), eq(danceCards.userId, req.member!.id)))
      .returning();

    res.json({
      card: {
        ...updated,
        profilePhotoUrl: formatOwnerAssetUrl(updated.profilePhotoUrl, req.member!.id, updated.status === 'active'),
      },
      savedAt: updated.updatedAt,
    });
  } catch (error) {
    console.error('Draft autosave failed:', error);
    res.status(500).json({ error: 'Failed to save draft.' });
  }
});

app.post('/api/dance-cards/:id/regenerate', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) {
      res.status(404).json({ error: 'Dance Card not found.' });
      return;
    }

    const parsed = danceCardPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid card details.' });
      return;
    }

    const { businessInfo, profProfile, netInfo } = sanitizeCardData(parsed.data);

    const result = await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(danceCards)
        .where(and(eq(danceCards.id, req.params.id), eq(danceCards.userId, req.member!.id)))
        .limit(1);

      const current = rows[0];
      if (!current) {
        return { kind: 'not_found' as const };
      }
      if (current.status !== 'active') {
        return { kind: 'not_active' as const };
      }

      let photoAssetId = current.profilePhotoAssetId;
      let photoUrl = current.profilePhotoUrl;
      if (parsed.data.profilePhotoAssetId && parsed.data.profilePhotoAssetId !== current.profilePhotoAssetId) {
        const assetRows = await tx
          .select({ id: assets.id })
          .from(assets)
          .where(and(eq(assets.id, parsed.data.profilePhotoAssetId), eq(assets.userId, req.member!.id)))
          .limit(1);
        if (assetRows[0]) {
          photoAssetId = assetRows[0].id;
          photoUrl = `/api/assets/${assetRows[0].id}`;
          await tx
            .update(assets)
            .set({ isPublic: true, danceCardId: current.id })
            .where(eq(assets.id, assetRows[0].id));
        }
      }

      const merged = {
        profilePhotoAssetId: photoAssetId,
        profilePhotoUrl: photoUrl,
        personalInformation: parsed.data.personalInformation ?? current.personalInformation,
        businessInformation: businessInfo ?? current.businessInformation,
        familyInformation: parsed.data.familyInformation ?? current.familyInformation,
        personalInterests: parsed.data.personalInterests ?? current.personalInterests,
        professionalProfile: profProfile ?? current.professionalProfile,
        networkingInformation: netInfo ?? current.networkingInformation,
      };
      const completionPercent = calculateCompletion(merged);

      // Unlimited updates for published Dance Cards; locked domain remains unchanged
      const updatedRows = await tx
        .update(danceCards)
        .set({
          ...merged,
          completionPercent,
          editCount: sql`${danceCards.editCount} + 1`,
          updatedAt: new Date(),
        })
        .where(and(eq(danceCards.id, current.id), eq(danceCards.userId, req.member!.id)))
        .returning();

      return { kind: 'ok' as const, card: updatedRows[0] };
    });

    if (result.kind === 'not_found') {
      res.status(404).json({ error: 'Dance Card not found.' });
      return;
    }
    if (result.kind === 'not_active') {
      res.status(400).json({ error: 'Publish this Dance Card first before regenerating it.' });
      return;
    }

    res.json({
      card: {
        ...result.card,
        profilePhotoUrl: formatOwnerAssetUrl(result.card.profilePhotoUrl, req.member!.id, true),
      },
    });
  } catch (error) {
    console.error('Card regeneration failed:', error);
    res.status(500).json({ error: 'Failed to update published Dance Card. Please try again.' });
  }
});

// ---------------------------------------------------------------------------
// Subdomain Availability Check
// ---------------------------------------------------------------------------
app.get('/api/domains/check', requireAuth, async (req: AuthRequest, res) => {
  try {
    const raw = String(req.query.subdomain || '');
    const cardId = String(req.query.cardId || '');
    const check = validateSubdomain(raw);
    if (!check.valid) {
      res.json({
        available: false,
        cleaned: check.cleaned,
        fullUrl: check.cleaned ? `${check.cleaned}.${ROOT_DOMAIN}` : '',
        error: check.error,
      });
      return;
    }

    const existing = await db
      .select({ id: domains.id, danceCardId: domains.danceCardId, isLocked: domains.isLocked })
      .from(domains)
      .where(
        cardId && /^[0-9a-f-]{36}$/i.test(cardId)
          ? and(eq(domains.subdomain, check.cleaned), ne(domains.danceCardId, cardId))
          : eq(domains.subdomain, check.cleaned),
      )
      .limit(1);

    if (existing[0]) {
      res.json({
        available: false,
        cleaned: check.cleaned,
        fullUrl: `${check.cleaned}.${ROOT_DOMAIN}`,
        error: 'This subdomain is already taken. Please try another name.',
      });
      return;
    }

    // Check if another user has a recent paid order reserving this exact subdomain
    const paidOrder = await db
      .select({ id: orders.id })
      .from(orders)
      .where(
        and(
          eq(orders.subdomainReserved, check.cleaned),
          eq(orders.paymentStatus, 'paid'),
          cardId && /^[0-9a-f-]{36}$/i.test(cardId) ? ne(orders.danceCardId, cardId) : sql`true`,
        ),
      )
      .limit(1);

    if (paidOrder[0]) {
      res.json({
        available: false,
        cleaned: check.cleaned,
        fullUrl: `${check.cleaned}.${ROOT_DOMAIN}`,
        error: 'This subdomain is permanently reserved by another member.',
      });
      return;
    }

    res.json({
      available: true,
      cleaned: check.cleaned,
      fullUrl: `${check.cleaned}.${ROOT_DOMAIN}`,
    });
  } catch (error) {
    console.error('Domain check failed:', error);
    res.status(500).json({ error: 'Unable to check subdomain availability.' });
  }
});

// ---------------------------------------------------------------------------
// Razorpay Checkout & Verification
// ---------------------------------------------------------------------------
app.post('/api/payments/create-order', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      danceCardId: z.string().uuid(),
      subdomain: z.string().min(3).max(48),
      confirmedPermanent: z.literal(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please confirm that your selected subdomain cannot be changed after purchase.',
      });
      return;
    }

    const subCheck = validateSubdomain(parsed.data.subdomain);
    if (!subCheck.valid) {
      res.status(400).json({ error: subCheck.error || 'Invalid subdomain.' });
      return;
    }

    const cardRows = await db
      .select()
      .from(danceCards)
      .where(and(eq(danceCards.id, parsed.data.danceCardId), eq(danceCards.userId, req.member!.id)))
      .limit(1);

    const card = cardRows[0];
    if (!card) {
      res.status(404).json({ error: 'Dance Card not found.' });
      return;
    }
    if (card.status === 'active') {
      res.status(409).json({ error: 'This Dance Card is already published and active.' });
      return;
    }
    if (!card.profilePhotoUrl) {
      res.status(400).json({ error: 'Please upload a profile photograph before proceeding to payment.' });
      return;
    }

    // Double-check domain uniqueness immediately before creating order
    const takenDomain = await db
      .select({ id: domains.id })
      .from(domains)
      .where(and(eq(domains.subdomain, subCheck.cleaned), ne(domains.danceCardId, card.id)))
      .limit(1);
    if (takenDomain[0]) {
      res.status(409).json({ error: 'This subdomain was just reserved by another member. Please choose another.' });
      return;
    }

    if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
      res.status(503).json({
        error:
          'Razorpay credentials are not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings → Secrets to accept live or test payments.',
        code: 'RAZORPAY_NOT_CONFIGURED',
      });
      return;
    }

    const orderNumber = generateReferenceCode('PK-ORD');
    const authToken = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');

    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: PRICE_INR * 100, // paise
        currency: 'INR',
        receipt: orderNumber,
        notes: {
          danceCardId: card.id,
          userId: req.member!.id,
          subdomain: subCheck.cleaned,
        },
      }),
    });

    if (!rzpRes.ok) {
      const errBody = await rzpRes.text();
      console.error('Razorpay order creation failed:', errBody);
      res.status(502).json({ error: 'Could not initialize payment with Razorpay. Please check your credentials.' });
      return;
    }

    const rzpOrder = (await rzpRes.json()) as { id: string; amount: number; currency: string };

    await db.transaction(async (tx) => {
      await tx
        .update(danceCards)
        .set({ status: 'payment_pending', updatedAt: new Date() })
        .where(eq(danceCards.id, card.id));

      await tx.insert(orders).values({
        userId: req.member!.id,
        danceCardId: card.id,
        orderNumber,
        subdomainReserved: subCheck.cleaned,
        amountInr: PRICE_INR,
        paymentStatus: 'pending',
        razorpayOrderId: rzpOrder.id,
      });
    });

    res.json({
      orderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      keyId: RAZORPAY_KEY_ID,
      orderNumber,
      subdomain: subCheck.cleaned,
      fullUrl: `${subCheck.cleaned}.${ROOT_DOMAIN}`,
    });
  } catch (error) {
    console.error('Create payment order error:', error);
    res.status(500).json({ error: 'Unable to initiate checkout.' });
  }
});

app.post('/api/payments/verify', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      razorpay_order_id: z.string().min(1),
      razorpay_payment_id: z.string().min(1),
      razorpay_signature: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Missing payment verification details.' });
      return;
    }

    if (!RAZORPAY_KEY_SECRET) {
      res.status(503).json({ error: 'Razorpay secret is not configured.' });
      return;
    }

    // Confirm order belongs to this user
    const ownerCheck = await db
      .select({ id: orders.id, userId: orders.userId })
      .from(orders)
      .where(eq(orders.razorpayOrderId, parsed.data.razorpay_order_id))
      .limit(1);

    if (!ownerCheck[0] || ownerCheck[0].userId !== req.member!.id) {
      res.status(404).json({ error: 'Order not found for your account.' });
      return;
    }

    const payload = `${parsed.data.razorpay_order_id}|${parsed.data.razorpay_payment_id}`;
    if (!verifyHmacSha256(payload, parsed.data.razorpay_signature, RAZORPAY_KEY_SECRET)) {
      res.status(400).json({ error: 'Payment signature verification failed. Please contact support.' });
      return;
    }

    const finalized = await finalizeVerifiedPayment({
      razorpayOrderId: parsed.data.razorpay_order_id,
      razorpayPaymentId: parsed.data.razorpay_payment_id,
      razorpaySignature: parsed.data.razorpay_signature,
    });

    res.json({
      verified: true,
      order: {
        id: finalized.order.id,
        orderNumber: finalized.order.orderNumber,
        amountInr: finalized.order.amountInr,
        razorpayPaymentId: finalized.order.razorpayPaymentId,
        paidAt: finalized.order.paidAt,
      },
      domain: finalized.domain,
      invoice: finalized.invoice,
    });
  } catch (error) {
    console.error('Payment verification error:', error);
    res.status(500).json({ error: 'Payment verification failed.' });
  }
});

// ---------------------------------------------------------------------------
// Orders & Invoices
// ---------------------------------------------------------------------------
app.get('/api/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        order: orders,
        invoice: invoices,
        cardBusiness: danceCards.businessInformation,
        domainUrl: domains.fullUrl,
      })
      .from(orders)
      .leftJoin(invoices, eq(invoices.orderId, orders.id))
      .leftJoin(danceCards, eq(danceCards.id, orders.danceCardId))
      .leftJoin(domains, eq(domains.danceCardId, orders.danceCardId))
      .where(eq(orders.userId, req.member!.id))
      .orderBy(desc(orders.createdAt));

    const result = rows.map(({ order, invoice, cardBusiness, domainUrl }) => ({
      id: order.id,
      danceCardId: order.danceCardId,
      orderNumber: order.orderNumber,
      subdomainReserved: order.subdomainReserved,
      amountInr: order.amountInr,
      paymentStatus: order.paymentStatus,
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId: order.razorpayPaymentId,
      paidAt: order.paidAt,
      createdAt: order.createdAt,
      companyName: cardBusiness?.companyName || null,
      fullUrl: domainUrl || `${order.subdomainReserved}.${ROOT_DOMAIN}`,
      invoice: invoice
        ? {
            id: invoice.id,
            invoiceNumber: invoice.invoiceNumber,
            emailStatus: invoice.emailStatus,
            issuedAt: invoice.issuedAt,
          }
        : null,
    }));

    res.json({ orders: result });
  } catch (error) {
    console.error('Fetch orders failed:', error);
    res.status(500).json({ error: 'Unable to load order history.' });
  }
});

app.get('/api/invoices/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }

    const rows = await db
      .select({
        invoice: invoices,
        order: orders,
        owner: {
          fullName: profiles.fullName,
          email: profiles.email,
          mobile: profiles.mobile,
        },
        businessInfo: danceCards.businessInformation,
        domainUrl: domains.fullUrl,
      })
      .from(invoices)
      .innerJoin(orders, eq(invoices.orderId, orders.id))
      .innerJoin(profiles, eq(invoices.userId, profiles.id))
      .innerJoin(danceCards, eq(orders.danceCardId, danceCards.id))
      .leftJoin(domains, eq(domains.danceCardId, danceCards.id))
      .where(and(eq(invoices.id, req.params.id), eq(invoices.userId, req.member!.id)))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }

    res.json({
      invoice: rows[0].invoice,
      order: {
        orderNumber: rows[0].order.orderNumber,
        amountInr: rows[0].order.amountInr,
        razorpayPaymentId: rows[0].order.razorpayPaymentId,
        razorpayOrderId: rows[0].order.razorpayOrderId,
        paidAt: rows[0].order.paidAt,
      },
      customer: rows[0].owner,
      companyName: rows[0].businessInfo?.companyName || null,
      fullUrl: rows[0].domainUrl || `${rows[0].order.subdomainReserved}.${ROOT_DOMAIN}`,
    });
  } catch (error) {
    console.error('Invoice fetch failed:', error);
    res.status(500).json({ error: 'Unable to load invoice.' });
  }
});

// ---------------------------------------------------------------------------
// Frontend Hosting (Vite dev middleware in dev, static dist in prod)
// ---------------------------------------------------------------------------
async function startServer() {
  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        next();
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BNI Dance Card server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
