import { isSupabaseConfigured } from '../../lib/supabase/client.js';
import {
  calculateCompletion,
  type DanceCardRecord,
  type DomainInfo,
  type MemberProfile,
  type OrderRecord,
} from '../shared/types.ts';

const KEYS = {
  users: 'bni_dc_mock_users_v1',
  session: 'bni_dc_mock_session_v1',
  cards: 'bni_dc_mock_cards_v1',
  domains: 'bni_dc_mock_domains_v1',
  orders: 'bni_dc_mock_orders_v1',
  invoices: 'bni_dc_mock_invoices_v1',
} as const;

interface StoredMockUser {
  id: string;
  fullName: string;
  email: string;
  mobile: string;
  password: string;
  avatarUrl: string | null;
  createdAt: string;
}

interface StoredMockDomain extends DomainInfo {
  userId: string;
  danceCardId: string;
}

interface StoredMockOrder {
  id: string;
  userId: string;
  danceCardId: string;
  orderNumber: string;
  subdomainReserved: string;
  amountInr: number;
  paymentStatus: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  paidAt: string | null;
  createdAt: string;
}

interface StoredMockInvoice {
  id: string;
  orderId: string;
  userId: string;
  invoiceNumber: string;
  emailStatus: string;
  issuedAt: string;
}

/**
 * Returns true when VITE_MOCK_MODE=true OR when Supabase env vars are missing.
 * Keeps the app usable offline/frontend-only without touching Supabase code.
 */
export function isMockMode(): boolean {
  const rawFlag =
    (typeof import.meta !== 'undefined' &&
      (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_MOCK_MODE) ||
    '';
  if (String(rawFlag).toLowerCase() === 'true') {
    return true;
  }
  return !isSupabaseConfigured();
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    if (err instanceof DOMException && err.name === 'QuotaExceededError') {
      throw new Error('Browser demo storage is full. Please try uploading a smaller photo.');
    }
    throw err;
  }
}

function createId(prefix = 'mock'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function toMemberProfile(user: StoredMockUser): MemberProfile {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    mobile: user.mobile,
    avatarUrl: user.avatarUrl || null,
    authMethod: 'password',
    needsMobileOnboarding: !user.mobile,
    createdAt: user.createdAt,
  };
}

// ---------------------------------------------------------------------------
// Mock Authentication (localStorage)
// ---------------------------------------------------------------------------

export function mockGetCurrentMember(): MemberProfile | null {
  const sessionUserId = readJson<string | null>(KEYS.session, null);
  if (!sessionUserId) return null;
  const users = readJson<StoredMockUser[]>(KEYS.users, []);
  const user = users.find((u) => u.id === sessionUserId);
  return user ? toMemberProfile(user) : null;
}

export function mockSignup(input: {
  fullName: string;
  email: string;
  mobile: string;
  password: string;
}): MemberProfile {
  const email = input.email.trim().toLowerCase();
  const users = readJson<StoredMockUser[]>(KEYS.users, []);
  const existingIdx = users.findIndex((u) => u.email.toLowerCase() === email);

  const now = new Date().toISOString();
  let user: StoredMockUser;

  if (existingIdx >= 0) {
    user = {
      ...users[existingIdx],
      fullName: input.fullName.trim(),
      mobile: input.mobile.trim(),
      password: input.password,
    };
    users[existingIdx] = user;
  } else {
    user = {
      id: createId('user'),
      fullName: input.fullName.trim(),
      email,
      mobile: input.mobile.trim(),
      password: input.password,
      avatarUrl: null,
      createdAt: now,
    };
    users.push(user);
  }

  writeJson(KEYS.users, users);
  writeJson(KEYS.session, user.id);
  return toMemberProfile(user);
}

export function mockLogin(emailRaw: string, password: string): MemberProfile {
  const email = emailRaw.trim().toLowerCase();
  const users = readJson<StoredMockUser[]>(KEYS.users, []);
  const existing = users.find((u) => u.email.toLowerCase() === email);

  if (existing) {
    if (existing.password && existing.password !== password) {
      throw new Error('Incorrect password for this demo account.');
    }
    writeJson(KEYS.session, existing.id);
    return toMemberProfile(existing);
  }

  // Convenience for UI testing: auto-create a demo account on first login with any email
  const derivedName = email
    .split('@')[0]
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim() || 'BNI Member';

  return mockSignup({
    fullName: derivedName,
    email,
    mobile: '9822044120',
    password,
  });
}

export function mockLogout(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(KEYS.session);
}

export function mockUpdateProfile(
  userId: string,
  input: { fullName?: string; mobile?: string },
): MemberProfile {
  const users = readJson<StoredMockUser[]>(KEYS.users, []);
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) {
    throw new Error('Demo member account not found.');
  }

  const next: StoredMockUser = {
    ...users[idx],
    ...(typeof input.fullName === 'string' ? { fullName: input.fullName.trim() } : {}),
    ...(typeof input.mobile === 'string' ? { mobile: input.mobile.trim() } : {}),
  };
  users[idx] = next;
  writeJson(KEYS.users, users);
  return toMemberProfile(next);
}

// ---------------------------------------------------------------------------
// Mock Dance Cards & Questionnaire Storage
// ---------------------------------------------------------------------------

function attachCardRelations(
  card: DanceCardRecord,
  domains: StoredMockDomain[],
  owner?: MemberProfile | null,
): DanceCardRecord {
  const domain = domains.find((d) => d.danceCardId === card.id) || null;
  const users = owner ? [] : readJson<StoredMockUser[]>(KEYS.users, []);
  const fallbackUser = owner || users.find((u) => u.id === card.userId) || null;

  return {
    ...card,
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
    owner: fallbackUser
      ? {
          fullName: fallbackUser.fullName || 'BNI Member',
          email: fallbackUser.email || '',
          mobile: fallbackUser.mobile || '',
        }
      : card.owner,
  };
}

export function mockListDanceCards(userId: string, owner?: MemberProfile | null): DanceCardRecord[] {
  const cards = readJson<DanceCardRecord[]>(KEYS.cards, []);
  const domains = readJson<StoredMockDomain[]>(KEYS.domains, []);
  return cards
    .filter((c) => c.userId === userId)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .map((c) => attachCardRelations(c, domains, owner));
}

export function mockGetDanceCard(
  cardId: string,
  userId: string,
  owner?: MemberProfile | null,
): DanceCardRecord {
  const cards = readJson<DanceCardRecord[]>(KEYS.cards, []);
  const card = cards.find((c) => c.id === cardId && c.userId === userId);
  if (!card) {
    throw new Error('Dance Card not found.');
  }
  const domains = readJson<StoredMockDomain[]>(KEYS.domains, []);
  return attachCardRelations(card, domains, owner);
}

export function mockCreateDraftDanceCard(member: MemberProfile): DanceCardRecord {
  const cards = readJson<DanceCardRecord[]>(KEYS.cards, []);
  const domains = readJson<StoredMockDomain[]>(KEYS.domains, []);

  const userCards = cards
    .filter((c) => c.userId === member.id)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  const active = userCards.find((c) => c.status === 'active');
  if (active) {
    throw new Error('You already have an active published Dance Card. Open Edit My Dance Card to update it.');
  }

  const existingDraft = userCards.find((c) => c.status === 'draft' || c.status === 'payment_pending');
  if (existingDraft) {
    return attachCardRelations(existingDraft, domains, member);
  }

  const now = new Date().toISOString();
  const initialNetworking = {
    contactSphere: [],
    contactMobile: member.mobile || '',
    contactEmail: member.email || '',
  };
  const initialProfessional = {
    skills: [],
    strengths: [],
    topCustomers: [],
  };

  const newCard: DanceCardRecord = {
    id: createId('card'),
    userId: member.id,
    profilePhotoAssetId: null,
    profilePhotoUrl: null,
    personalInformation: {},
    businessInformation: {},
    familyInformation: {},
    personalInterests: {},
    professionalProfile: initialProfessional,
    networkingInformation: initialNetworking,
    status: 'draft',
    editCount: 0,
    maxFreeEdits: 999999,
    completionPercent: calculateCompletion({
      profilePhotoUrl: null,
      personalInformation: {},
      businessInformation: {},
      familyInformation: {},
      personalInterests: {},
      professionalProfile: initialProfessional,
      networkingInformation: initialNetworking,
    }),
    createdAt: now,
    updatedAt: now,
  };

  cards.push(newCard);
  writeJson(KEYS.cards, cards);
  return attachCardRelations(newCard, domains, member);
}

export interface MockDanceCardPayload {
  profilePhotoAssetId?: string | null;
  profilePhotoUrl?: string | null;
  personalInformation?: DanceCardRecord['personalInformation'];
  businessInformation?: DanceCardRecord['businessInformation'];
  familyInformation?: DanceCardRecord['familyInformation'];
  personalInterests?: DanceCardRecord['personalInterests'];
  professionalProfile?: DanceCardRecord['professionalProfile'];
  networkingInformation?: DanceCardRecord['networkingInformation'];
}

export function mockSaveDraftDanceCard(
  cardId: string,
  userId: string,
  payload: MockDanceCardPayload,
  owner?: MemberProfile | null,
): DanceCardRecord {
  const cards = readJson<DanceCardRecord[]>(KEYS.cards, []);
  const idx = cards.findIndex((c) => c.id === cardId && c.userId === userId);
  if (idx === -1) {
    throw new Error('Dance Card not found.');
  }

  const completionPercent = calculateCompletion(payload);
  const updated: DanceCardRecord = {
    ...cards[idx],
    profilePhotoAssetId: payload.profilePhotoAssetId ?? cards[idx].profilePhotoAssetId,
    profilePhotoUrl: payload.profilePhotoUrl !== undefined ? payload.profilePhotoUrl : cards[idx].profilePhotoUrl,
    personalInformation: payload.personalInformation || {},
    businessInformation: payload.businessInformation || {},
    familyInformation: payload.familyInformation || {},
    personalInterests: payload.personalInterests || {},
    professionalProfile: payload.professionalProfile || {},
    networkingInformation: payload.networkingInformation || {},
    completionPercent,
    updatedAt: new Date().toISOString(),
  };

  cards[idx] = updated;
  writeJson(KEYS.cards, cards);
  const domains = readJson<StoredMockDomain[]>(KEYS.domains, []);
  return attachCardRelations(updated, domains, owner);
}

export function mockUpdateActiveDanceCard(
  cardId: string,
  userId: string,
  currentEditCount: number,
  payload: MockDanceCardPayload,
  owner?: MemberProfile | null,
): DanceCardRecord {
  const cards = readJson<DanceCardRecord[]>(KEYS.cards, []);
  const idx = cards.findIndex((c) => c.id === cardId && c.userId === userId);
  if (idx === -1) {
    throw new Error('Dance Card not found.');
  }

  const completionPercent = calculateCompletion(payload);
  const updated: DanceCardRecord = {
    ...cards[idx],
    profilePhotoAssetId: payload.profilePhotoAssetId ?? cards[idx].profilePhotoAssetId,
    profilePhotoUrl: payload.profilePhotoUrl !== undefined ? payload.profilePhotoUrl : cards[idx].profilePhotoUrl,
    personalInformation: payload.personalInformation || {},
    businessInformation: payload.businessInformation || {},
    familyInformation: payload.familyInformation || {},
    personalInterests: payload.personalInterests || {},
    professionalProfile: payload.professionalProfile || {},
    networkingInformation: payload.networkingInformation || {},
    completionPercent,
    editCount: (currentEditCount || cards[idx].editCount || 0) + 1,
    updatedAt: new Date().toISOString(),
  };

  cards[idx] = updated;
  writeJson(KEYS.cards, cards);
  const domains = readJson<StoredMockDomain[]>(KEYS.domains, []);
  return attachCardRelations(updated, domains, owner);
}

function blobToCompactDataUrl(blob: Blob, fallbackMime: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result);
      // Keep localStorage small and fast by resizing portraits over ~350 KB
      if (blob.size <= 350 * 1024) {
        resolve(rawDataUrl);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(rawDataUrl);
      img.onload = () => {
        const maxDim = 640;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outputMime = fallbackMime === 'image/png' ? 'image/jpeg' : fallbackMime || 'image/jpeg';
        resolve(canvas.toDataURL(outputMime, 0.78));
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(blob);
  });
}

export async function mockUploadProfilePhoto(
  userId: string,
  cardId: string,
  file: Blob,
  mimeType: string,
): Promise<{ publicUrl: string; storagePath: string }> {
  const dataUrl = await blobToCompactDataUrl(file, mimeType);

  const cards = readJson<DanceCardRecord[]>(KEYS.cards, []);
  const cardIdx = cards.findIndex((c) => c.id === cardId && c.userId === userId);
  if (cardIdx !== -1) {
    cards[cardIdx] = {
      ...cards[cardIdx],
      profilePhotoAssetId: null,
      profilePhotoUrl: dataUrl,
      updatedAt: new Date().toISOString(),
    };
    writeJson(KEYS.cards, cards);
  }

  const users = readJson<StoredMockUser[]>(KEYS.users, []);
  const userIdx = users.findIndex((u) => u.id === userId);
  if (userIdx !== -1) {
    users[userIdx] = { ...users[userIdx], avatarUrl: dataUrl };
    writeJson(KEYS.users, users);
  }

  return { publicUrl: dataUrl, storagePath: `mock/${userId}/${cardId}` };
}

export async function mockUploadPortfolioImage(
  userId: string,
  cardId: string,
  file: Blob,
  mimeType: string,
): Promise<{ publicUrl: string; storagePath: string }> {
  const dataUrl = await blobToCompactDataUrl(file, mimeType);
  return { publicUrl: dataUrl, storagePath: `mock/${userId}/${cardId}/portfolio-${Date.now()}` };
}

// ---------------------------------------------------------------------------
// Mock Domains, Dummy Checkout, Orders, Invoices & Public Cards
// ---------------------------------------------------------------------------

export function mockCheckSubdomainAvailable(subdomain: string, cardId: string): boolean {
  const cleaned = subdomain.toLowerCase();
  if (cleaned === 'rohan-deshmukh') return false;
  const domains = readJson<StoredMockDomain[]>(KEYS.domains, []);
  const taken = domains.find(
    (d) =>
      d.subdomain.toLowerCase() === cleaned &&
      d.danceCardId !== cardId &&
      (d.isLocked || d.status === 'active' || d.status === 'reserved'),
  );
  return !taken;
}

export function mockGetPublicDanceCard(subdomain: string): DanceCardRecord | null {
  const cleaned = subdomain.toLowerCase();
  const domains = readJson<StoredMockDomain[]>(KEYS.domains, []);
  const domain = domains.find(
    (d) => d.subdomain.toLowerCase() === cleaned && d.status === 'active',
  );
  if (!domain) return null;

  const cards = readJson<DanceCardRecord[]>(KEYS.cards, []);
  const card = cards.find((c) => c.id === domain.danceCardId && c.status === 'active');
  if (!card) return null;

  return attachCardRelations(card, domains);
}

export function mockCompleteDummyCheckout(input: {
  member: MemberProfile;
  cardId: string;
  subdomain: string;
  rootDomain: string;
  amountInr: number;
}) {
  const cleaned = input.subdomain.toLowerCase().trim();
  if (!mockCheckSubdomainAvailable(cleaned, input.cardId)) {
    throw new Error('That subdomain is already taken. Try another name.');
  }

  const now = new Date().toISOString();
  const fullUrl = `${cleaned}.${input.rootDomain}`;
  const cards = readJson<DanceCardRecord[]>(KEYS.cards, []);
  const cardIdx = cards.findIndex((c) => c.id === input.cardId && c.userId === input.member.id);
  if (cardIdx === -1) {
    throw new Error('Dance Card not found.');
  }

  // Activate the Dance Card
  cards[cardIdx] = {
    ...cards[cardIdx],
    status: 'active',
    updatedAt: now,
  };
  writeJson(KEYS.cards, cards);

  // Lock the selected subdomain permanently in mock domains
  const domains = readJson<StoredMockDomain[]>(KEYS.domains, []);
  const domIdx = domains.findIndex((d) => d.danceCardId === input.cardId);
  const newDomain: StoredMockDomain = {
    id: domIdx >= 0 ? domains[domIdx].id : createId('domain'),
    userId: input.member.id,
    danceCardId: input.cardId,
    subdomain: cleaned,
    fullUrl,
    status: 'active',
    isLocked: true,
    confirmedAt: now,
  };
  if (domIdx >= 0) {
    domains[domIdx] = newDomain;
  } else {
    domains.push(newDomain);
  }
  writeJson(KEYS.domains, domains);

  // Create dummy paid order
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  const orderNumber = `PK-DEMO-${suffix}`;
  const razorpayOrderId = `order_demo_${suffix.toLowerCase()}`;
  const razorpayPaymentId = `pay_demo_${suffix.toLowerCase()}`;
  const orderId = createId('order');

  const orders = readJson<StoredMockOrder[]>(KEYS.orders, []);
  orders.push({
    id: orderId,
    userId: input.member.id,
    danceCardId: input.cardId,
    orderNumber,
    subdomainReserved: cleaned,
    amountInr: input.amountInr,
    paymentStatus: 'paid',
    razorpayOrderId,
    razorpayPaymentId,
    paidAt: now,
    createdAt: now,
  });
  writeJson(KEYS.orders, orders);

  // Create dummy invoice
  const invoiceNumber = `INV-DEMO-${suffix}`;
  const invoices = readJson<StoredMockInvoice[]>(KEYS.invoices, []);
  invoices.push({
    id: createId('inv'),
    orderId,
    userId: input.member.id,
    invoiceNumber,
    emailStatus: 'sent',
    issuedAt: now,
  });
  writeJson(KEYS.invoices, invoices);

  return {
    order: {
      orderNumber,
      amountInr: input.amountInr,
      razorpayPaymentId,
    },
    domain: {
      subdomain: cleaned,
      fullUrl,
    },
    invoice: {
      invoiceNumber,
      emailStatus: 'sent',
    },
  };
}

export function mockListOrders(userId: string): OrderRecord[] {
  const orders = readJson<StoredMockOrder[]>(KEYS.orders, []);
  const invoices = readJson<StoredMockInvoice[]>(KEYS.invoices, []);
  const cards = readJson<DanceCardRecord[]>(KEYS.cards, []);
  const domains = readJson<StoredMockDomain[]>(KEYS.domains, []);

  return orders
    .filter((o) => o.userId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((o) => {
      const inv = invoices.find((i) => i.orderId === o.id);
      const card = cards.find((c) => c.id === o.danceCardId);
      const domain = domains.find((d) => d.danceCardId === o.danceCardId);
      return {
        id: o.id,
        danceCardId: o.danceCardId,
        orderNumber: o.orderNumber,
        subdomainReserved: o.subdomainReserved,
        amountInr: o.amountInr,
        paymentStatus: o.paymentStatus,
        razorpayOrderId: o.razorpayOrderId,
        razorpayPaymentId: o.razorpayPaymentId,
        paidAt: o.paidAt,
        createdAt: o.createdAt,
        companyName: card?.businessInformation?.companyName || null,
        fullUrl: domain?.fullUrl || `${o.subdomainReserved}.dancecard.pixelkey.com`,
        invoice: inv
          ? {
              id: inv.id,
              invoiceNumber: inv.invoiceNumber,
              emailStatus: inv.emailStatus,
              issuedAt: inv.issuedAt,
            }
          : null,
      };
    });
}

export function mockGetInvoiceDetail(invoiceId: string, member: MemberProfile) {
  const invoices = readJson<StoredMockInvoice[]>(KEYS.invoices, []);
  const inv = invoices.find((i) => i.id === invoiceId && i.userId === member.id);
  if (!inv) {
    throw new Error('Invoice not found.');
  }

  const orders = readJson<StoredMockOrder[]>(KEYS.orders, []);
  const order = orders.find((o) => o.id === inv.orderId && o.userId === member.id);
  if (!order) {
    throw new Error('Related order not found.');
  }

  const cards = readJson<DanceCardRecord[]>(KEYS.cards, []);
  const card = cards.find((c) => c.id === order.danceCardId);
  const domains = readJson<StoredMockDomain[]>(KEYS.domains, []);
  const domain = domains.find((d) => d.danceCardId === order.danceCardId);

  return {
    invoice: {
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      emailStatus: inv.emailStatus,
      issuedAt: inv.issuedAt,
    },
    order: {
      orderNumber: order.orderNumber,
      amountInr: order.amountInr,
      razorpayPaymentId: order.razorpayPaymentId,
      razorpayOrderId: order.razorpayOrderId,
      paidAt: order.paidAt,
    },
    customer: {
      fullName: member.fullName,
      email: member.email,
      mobile: member.mobile,
    },
    companyName: card?.businessInformation?.companyName || null,
    fullUrl: domain?.fullUrl || `${order.subdomainReserved}.dancecard.pixelkey.com`,
  };
}
