import { createClient, isSupabaseConfigured } from '../../lib/supabase/client.js';
import {
  isMockMode,
  mockCheckSubdomainAvailable,
  mockCompleteDummyCheckout,
  mockCreateDraftDanceCard,
  mockGetDanceCard,
  mockGetInvoiceDetail,
  mockGetPublicDanceCard,
  mockListDanceCards,
  mockListOrders,
  mockSaveDraftDanceCard,
  mockUpdateActiveDanceCard,
  mockUpdateProfile,
  mockUploadPortfolioImage,
  mockUploadProfilePhoto,
} from './mockMode.ts';
import {
  calculateCompletion,
  type DanceCardRecord,
  type DomainInfo,
  type MemberProfile,
  type OrderRecord,
} from '../shared/types.ts';

export const PROFILE_PHOTOS_BUCKET = 'dance-card-photos';

export { isSupabaseConfigured, isMockMode, mockCompleteDummyCheckout };

function getSupabase() {
  return createClient();
}

export function formatSupabaseError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (!error) return fallback;
  const raw =
    typeof error === 'string'
      ? error
      : typeof error === 'object' && 'message' in error && typeof error.message === 'string'
        ? error.message
        : fallback;

  if (
    raw.includes('relation "public.') &&
    raw.includes('does not exist')
  ) {
    return 'Supabase tables are not created yet. Open Supabase SQL Editor and run supabase/schema.sql once.';
  }
  if (raw.includes('Could not find the table') || raw.includes('PGRST205')) {
    return 'Supabase tables are not created yet. Open Supabase SQL Editor and run supabase/schema.sql once.';
  }
  if (raw.toLowerCase().includes('bucket not found')) {
    return 'Supabase Storage bucket "dance-card-photos" was not found. Please run supabase/schema.sql in Supabase SQL Editor.';
  }
  return raw;
}

interface ProfileRow {
  id: string;
  full_name: string | null;
  email: string | null;
  mobile: string | null;
  avatar_url: string | null;
  auth_method: string | null;
  needs_mobile_onboarding: boolean | null;
  created_at?: string | null;
}

interface DomainRow {
  id: string;
  subdomain: string;
  full_url: string;
  status: string;
  is_locked: boolean;
  confirmed_at: string | null;
  dance_card_id?: string;
}

interface DanceCardRow {
  id: string;
  user_id: string;
  profile_photo_asset_id: string | null;
  profile_photo_url: string | null;
  personal_information: DanceCardRecord['personalInformation'] | null;
  business_information: DanceCardRecord['businessInformation'] | null;
  family_information: DanceCardRecord['familyInformation'] | null;
  personal_interests: DanceCardRecord['personalInterests'] | null;
  professional_profile: DanceCardRecord['professionalProfile'] | null;
  networking_information: DanceCardRecord['networkingInformation'] | null;
  status: DanceCardRecord['status'];
  edit_count: number;
  max_free_edits: number;
  completion_percent: number;
  created_at: string;
  updated_at: string;
}

function mapProfile(row: ProfileRow): MemberProfile {
  return {
    id: row.id,
    fullName: row.full_name || '',
    email: row.email || '',
    mobile: row.mobile || '',
    avatarUrl: row.avatar_url || null,
    authMethod: row.auth_method === 'google' ? 'google' : 'password',
    needsMobileOnboarding: Boolean(row.needs_mobile_onboarding),
    createdAt: row.created_at || undefined,
  };
}

function mapDomain(row?: DomainRow | null): DomainInfo | null {
  if (!row) return null;
  return {
    id: row.id,
    subdomain: row.subdomain,
    fullUrl: row.full_url,
    status: row.status,
    isLocked: Boolean(row.is_locked),
    confirmedAt: row.confirmed_at || null,
  };
}

function mapDanceCard(
  row: DanceCardRow,
  domainRow?: DomainRow | null,
  owner?: MemberProfile | null,
): DanceCardRecord {
  return {
    id: row.id,
    userId: row.user_id,
    profilePhotoAssetId: row.profile_photo_asset_id || null,
    profilePhotoUrl: row.profile_photo_url || null,
    personalInformation: row.personal_information || {},
    businessInformation: row.business_information || {},
    familyInformation: row.family_information || {},
    personalInterests: row.personal_interests || {},
    professionalProfile: row.professional_profile || {},
    networkingInformation: row.networking_information || {},
    status: row.status,
    editCount: row.edit_count ?? 0,
    maxFreeEdits: row.max_free_edits ?? 999999,
    completionPercent: row.completion_percent ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    domain: mapDomain(domainRow),
    owner: owner
      ? {
          fullName: owner.fullName || 'BNI Member',
          email: owner.email || '',
          mobile: owner.mobile || '',
        }
      : undefined,
  };
}

export async function getSupabaseAccessToken(): Promise<string | null> {
  if (isMockMode() || !isSupabaseConfigured()) return null;
  const supabase = getSupabase();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token || null;
}

export async function ensureOwnProfile(user: {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
  app_metadata?: Record<string, unknown>;
}): Promise<MemberProfile> {
  const supabase = getSupabase();

  const { data: existing, error: selectErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (selectErr) {
    // Gracefully fall back to auth metadata if the table hasn't been created yet
    const fallbackName = String(
      user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split('@')[0] ||
        'BNI Member',
    );
    const fallbackMobile = String(user.user_metadata?.mobile || '');
    const fallbackAvatar =
      typeof user.user_metadata?.avatar_url === 'string'
        ? user.user_metadata.avatar_url
        : typeof user.user_metadata?.picture === 'string'
          ? user.user_metadata.picture
          : null;
    if (
      selectErr.message?.includes('does not exist') ||
      selectErr.message?.includes('PGRST205') ||
      selectErr.message?.includes('Could not find the table')
    ) {
      return {
        id: user.id,
        fullName: fallbackName,
        email: user.email || '',
        mobile: fallbackMobile,
        avatarUrl: fallbackAvatar,
        authMethod: 'password',
        needsMobileOnboarding: !fallbackMobile,
      };
    }
    throw new Error(formatSupabaseError(selectErr, 'Unable to load your profile.'));
  }

  if (existing) {
    return mapProfile(existing as ProfileRow);
  }

  const fullName = String(
    user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      user.email?.split('@')[0] ||
      'BNI Member',
  );
  const mobile = String(user.user_metadata?.mobile || '');
  const avatarUrl =
    typeof user.user_metadata?.avatar_url === 'string'
      ? user.user_metadata.avatar_url
      : typeof user.user_metadata?.picture === 'string'
        ? user.user_metadata.picture
        : null;
  const authMethod = 'password';

  const { data: inserted, error: insertErr } = await supabase
    .from('profiles')
    .upsert(
      {
        id: user.id,
        full_name: fullName,
        email: user.email || '',
        mobile,
        avatar_url: avatarUrl,
        auth_method: authMethod,
        needs_mobile_onboarding: !mobile,
      },
      { onConflict: 'id' },
    )
    .select('*')
    .single();

  if (insertErr || !inserted) {
    throw new Error(formatSupabaseError(insertErr, 'Unable to initialize your profile.'));
  }

  return mapProfile(inserted as ProfileRow);
}

export async function updateOwnProfile(
  userId: string,
  input: { fullName?: string; mobile?: string },
): Promise<MemberProfile> {
  if (isMockMode()) {
    return mockUpdateProfile(userId, input);
  }
  const supabase = getSupabase();
  const patch: Record<string, unknown> = {};
  if (typeof input.fullName === 'string') patch.full_name = input.fullName.trim();
  if (typeof input.mobile === 'string') {
    patch.mobile = input.mobile.trim();
    patch.needs_mobile_onboarding = input.mobile.trim().length === 0;
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(patch)
    .eq('id', userId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(formatSupabaseError(error, 'Unable to update your profile.'));
  }

  return mapProfile(data as ProfileRow);
}

export async function listOwnDanceCards(userId: string, owner?: MemberProfile | null): Promise<DanceCardRecord[]> {
  if (isMockMode()) {
    return mockListDanceCards(userId, owner);
  }
  const supabase = getSupabase();

  const { data: cardRows, error: cardsErr } = await supabase
    .from('dance_cards')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (cardsErr) {
    throw new Error(formatSupabaseError(cardsErr, 'Unable to load your Dance Cards.'));
  }

  const rows = (cardRows || []) as DanceCardRow[];
  if (rows.length === 0) return [];

  const { data: domainRows } = await supabase
    .from('domains')
    .select('*')
    .eq('user_id', userId);

  const domainsByCardId = new Map<string, DomainRow>();
  for (const d of (domainRows || []) as DomainRow[]) {
    if (d.dance_card_id) domainsByCardId.set(d.dance_card_id, d);
  }

  return rows.map((row) => mapDanceCard(row, domainsByCardId.get(row.id) || null, owner));
}

export async function getOwnDanceCard(
  cardId: string,
  userId: string,
  owner?: MemberProfile | null,
): Promise<DanceCardRecord> {
  if (isMockMode()) {
    return mockGetDanceCard(cardId, userId, owner);
  }
  const supabase = getSupabase();

  const { data: row, error } = await supabase
    .from('dance_cards')
    .select('*')
    .eq('id', cardId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Unable to load Dance Card.'));
  }
  if (!row) {
    throw new Error('Dance Card not found.');
  }

  const { data: domainRow } = await supabase
    .from('domains')
    .select('*')
    .eq('dance_card_id', cardId)
    .maybeSingle();

  return mapDanceCard(row as DanceCardRow, (domainRow as DomainRow | null) || null, owner);
}

export async function createDraftDanceCard(member: MemberProfile): Promise<DanceCardRecord> {
  if (isMockMode()) {
    return mockCreateDraftDanceCard(member);
  }
  const supabase = getSupabase();

  // Reuse an existing non-active draft so members don't accumulate duplicate drafts
  const { data: existingDrafts, error: lookupErr } = await supabase
    .from('dance_cards')
    .select('*')
    .eq('user_id', member.id)
    .order('updated_at', { ascending: false });

  if (lookupErr) {
    throw new Error(formatSupabaseError(lookupErr, 'Unable to check existing Dance Cards.'));
  }

  const rows = (existingDrafts || []) as DanceCardRow[];
  const existingActive = rows.find((r) => r.status === 'active');
  if (existingActive) {
    throw new Error('You already have an active published Dance Card. Open Edit My Dance Card to update it.');
  }
  const existingDraft = rows.find((r) => r.status === 'draft' || r.status === 'payment_pending');
  if (existingDraft) {
    return getOwnDanceCard(existingDraft.id, member.id, member);
  }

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

  const completionPercent = calculateCompletion({
    profilePhotoUrl: null,
    personalInformation: {},
    businessInformation: {},
    familyInformation: {},
    personalInterests: {},
    professionalProfile: initialProfessional,
    networkingInformation: initialNetworking,
  });

  const { data: created, error: insertErr } = await supabase
    .from('dance_cards')
    .insert({
      user_id: member.id,
      personal_information: {},
      business_information: {},
      family_information: {},
      personal_interests: {},
      professional_profile: initialProfessional,
      networking_information: initialNetworking,
      status: 'draft',
      edit_count: 0,
      max_free_edits: 999999,
      completion_percent: completionPercent,
    })
    .select('*')
    .single();

  if (insertErr || !created) {
    throw new Error(formatSupabaseError(insertErr, 'Unable to create Dance Card draft.'));
  }

  return mapDanceCard(created as DanceCardRow, null, member);
}

export interface DanceCardSavePayload {
  profilePhotoAssetId?: string | null;
  profilePhotoUrl?: string | null;
  personalInformation?: DanceCardRecord['personalInformation'];
  businessInformation?: DanceCardRecord['businessInformation'];
  familyInformation?: DanceCardRecord['familyInformation'];
  personalInterests?: DanceCardRecord['personalInterests'];
  professionalProfile?: DanceCardRecord['professionalProfile'];
  networkingInformation?: DanceCardRecord['networkingInformation'];
}

export async function saveDraftDanceCard(
  cardId: string,
  userId: string,
  payload: DanceCardSavePayload,
  owner?: MemberProfile | null,
): Promise<DanceCardRecord> {
  if (isMockMode()) {
    return mockSaveDraftDanceCard(cardId, userId, payload, owner);
  }
  const supabase = getSupabase();
  const completionPercent = calculateCompletion(payload);

  const { data, error } = await supabase
    .from('dance_cards')
    .update({
      profile_photo_asset_id: payload.profilePhotoAssetId ?? null,
      profile_photo_url: payload.profilePhotoUrl ?? null,
      personal_information: payload.personalInformation || {},
      business_information: payload.businessInformation || {},
      family_information: payload.familyInformation || {},
      personal_interests: payload.personalInterests || {},
      professional_profile: payload.professionalProfile || {},
      networking_information: payload.networkingInformation || {},
      completion_percent: completionPercent,
    })
    .eq('id', cardId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(formatSupabaseError(error, 'Auto-save failed. Please check your connection.'));
  }

  return mapDanceCard(data as DanceCardRow, null, owner);
}

export async function updateActiveDanceCard(
  cardId: string,
  userId: string,
  currentEditCount: number,
  payload: DanceCardSavePayload,
  owner?: MemberProfile | null,
): Promise<DanceCardRecord> {
  if (isMockMode()) {
    return mockUpdateActiveDanceCard(cardId, userId, currentEditCount, payload, owner);
  }
  const supabase = getSupabase();
  const completionPercent = calculateCompletion(payload);

  // Unlimited edits allowed for published Dance Cards; locked subdomain stays untouched
  const { data, error } = await supabase
    .from('dance_cards')
    .update({
      profile_photo_asset_id: payload.profilePhotoAssetId ?? null,
      profile_photo_url: payload.profilePhotoUrl ?? null,
      personal_information: payload.personalInformation || {},
      business_information: payload.businessInformation || {},
      family_information: payload.familyInformation || {},
      personal_interests: payload.personalInterests || {},
      professional_profile: payload.professionalProfile || {},
      networking_information: payload.networkingInformation || {},
      completion_percent: completionPercent,
      edit_count: (currentEditCount || 0) + 1,
    })
    .eq('id', cardId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(formatSupabaseError(error, 'Failed to update published Dance Card.'));
  }

  return mapDanceCard(data as DanceCardRow, null, owner);
}

function extractStoragePath(publicUrl: string | null | undefined): string | null {
  if (!publicUrl) return null;
  const marker = `/storage/v1/object/public/${PROFILE_PHOTOS_BUCKET}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;
  const rawPath = publicUrl.slice(idx + marker.length).split('?')[0];
  return rawPath ? decodeURIComponent(rawPath) : null;
}

export async function uploadProfilePhotoToSupabase(
  userId: string,
  cardId: string,
  file: Blob,
  mimeType: string,
  previousPhotoUrl?: string | null,
): Promise<{ publicUrl: string; storagePath: string }> {
  if (isMockMode()) {
    return mockUploadProfilePhoto(userId, cardId, file, mimeType);
  }
  const supabase = getSupabase();
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const storagePath = `${userId}/${cardId}-${Date.now()}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from(PROFILE_PHOTOS_BUCKET)
    .upload(storagePath, file, {
      contentType: mimeType,
      upsert: false,
      cacheControl: '3600',
    });

  if (uploadErr) {
    throw new Error(formatSupabaseError(uploadErr, 'Unable to upload profile photograph to Supabase Storage.'));
  }

  const { data: pub } = supabase.storage.from(PROFILE_PHOTOS_BUCKET).getPublicUrl(storagePath);
  const publicUrl = pub.publicUrl;

  // Save the clean permanent public URL directly to dance_cards and profiles
  const { error: cardUpdateErr } = await supabase
    .from('dance_cards')
    .update({
      profile_photo_url: publicUrl,
      profile_photo_asset_id: null,
    })
    .eq('id', cardId)
    .eq('user_id', userId);

  if (cardUpdateErr) {
    await supabase.storage.from(PROFILE_PHOTOS_BUCKET).remove([storagePath]);
    throw new Error(formatSupabaseError(cardUpdateErr, 'Photo uploaded, but could not link it to your Dance Card.'));
  }

  await supabase.from('profiles').update({ avatar_url: publicUrl }).eq('id', userId);

  // Clean up old replaced file only after the new one is safely saved
  const oldPath = extractStoragePath(previousPhotoUrl);
  if (oldPath && oldPath !== storagePath && oldPath.startsWith(`${userId}/`)) {
    await supabase.storage.from(PROFILE_PHOTOS_BUCKET).remove([oldPath]);
  }

  return { publicUrl, storagePath };
}

export async function uploadPortfolioImageToSupabase(
  userId: string,
  cardId: string,
  file: Blob,
  mimeType: string,
): Promise<{ publicUrl: string; storagePath: string }> {
  if (isMockMode()) {
    return mockUploadPortfolioImage(userId, cardId, file, mimeType);
  }
  const supabase = getSupabase();
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const storagePath = `${userId}/${cardId}-work-${Date.now()}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from(PROFILE_PHOTOS_BUCKET)
    .upload(storagePath, file, {
      contentType: mimeType,
      upsert: false,
      cacheControl: '3600',
    });

  if (uploadErr) {
    throw new Error(formatSupabaseError(uploadErr, 'Unable to upload project image.'));
  }

  const { data: pub } = supabase.storage.from(PROFILE_PHOTOS_BUCKET).getPublicUrl(storagePath);
  return { publicUrl: pub.publicUrl, storagePath };
}

export async function checkSubdomainAvailabilitySupabase(
  subdomain: string,
  cardId: string,
): Promise<boolean> {
  if (isMockMode()) {
    return mockCheckSubdomainAvailable(subdomain, cardId);
  }
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('check_subdomain_available', {
    p_subdomain: subdomain,
    p_card_id: cardId,
  });

  if (error) {
    // Fallback query if RPC wasn't created yet
    const { data: existing } = await supabase
      .from('domains')
      .select('id, dance_card_id')
      .eq('subdomain', subdomain.toLowerCase())
      .maybeSingle();
    if (!existing) return true;
    return existing.dance_card_id === cardId;
  }

  return Boolean(data);
}

export async function getPublicDanceCardSupabase(subdomain: string): Promise<DanceCardRecord | null> {
  if (isMockMode()) {
    return mockGetPublicDanceCard(subdomain);
  }
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('get_public_dance_card', {
    p_subdomain: subdomain.toLowerCase(),
  });

  if (error || !data) return null;
  return data as DanceCardRecord;
}

export async function listOwnOrdersSupabase(userId: string): Promise<OrderRecord[]> {
  if (isMockMode()) {
    return mockListOrders(userId);
  }
  const supabase = getSupabase();
  const { data: ordersData, error: ordersErr } = await supabase
    .from('orders')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (ordersErr) {
    throw new Error(formatSupabaseError(ordersErr, 'Unable to load order history.'));
  }

  const orderRows = (ordersData || []) as Array<{
    id: string;
    dance_card_id: string;
    order_number: string;
    subdomain_reserved: string;
    amount_inr: number;
    payment_status: string;
    razorpay_order_id: string | null;
    razorpay_payment_id: string | null;
    paid_at: string | null;
    created_at: string;
  }>;

  if (orderRows.length === 0) return [];

  const [{ data: invoicesData }, { data: cardsData }, { data: domainsData }] = await Promise.all([
    supabase.from('invoices').select('*').eq('user_id', userId),
    supabase.from('dance_cards').select('id, business_information').eq('user_id', userId),
    supabase.from('domains').select('dance_card_id, full_url').eq('user_id', userId),
  ]);

  const invoiceByOrderId = new Map<string, OrderRecord['invoice']>();
  for (const inv of (invoicesData || []) as Array<{
    id: string;
    order_id: string;
    invoice_number: string;
    email_status: string;
    issued_at: string;
  }>) {
    invoiceByOrderId.set(inv.order_id, {
      id: inv.id,
      invoiceNumber: inv.invoice_number,
      emailStatus: inv.email_status,
      issuedAt: inv.issued_at,
    });
  }

  const companyByCardId = new Map<string, string | null>();
  for (const c of (cardsData || []) as Array<{ id: string; business_information: { companyName?: string } | null }>) {
    companyByCardId.set(c.id, c.business_information?.companyName || null);
  }

  const urlByCardId = new Map<string, string>();
  for (const d of (domainsData || []) as Array<{ dance_card_id: string; full_url: string }>) {
    urlByCardId.set(d.dance_card_id, d.full_url);
  }

  return orderRows.map((o) => ({
    id: o.id,
    danceCardId: o.dance_card_id,
    orderNumber: o.order_number,
    subdomainReserved: o.subdomain_reserved,
    amountInr: o.amount_inr,
    paymentStatus: o.payment_status,
    razorpayOrderId: o.razorpay_order_id,
    razorpayPaymentId: o.razorpay_payment_id,
    paidAt: o.paid_at,
    createdAt: o.created_at,
    companyName: companyByCardId.get(o.dance_card_id) || null,
    fullUrl: urlByCardId.get(o.dance_card_id) || `${o.subdomain_reserved}.dancecard.pixelkey.com`,
    invoice: invoiceByOrderId.get(o.id) || null,
  }));
}

export async function getOwnInvoiceDetailSupabase(invoiceId: string, member: MemberProfile) {
  if (isMockMode()) {
    return mockGetInvoiceDetail(invoiceId, member);
  }
  const supabase = getSupabase();
  const { data: inv, error: invErr } = await supabase
    .from('invoices')
    .select('*')
    .eq('id', invoiceId)
    .eq('user_id', member.id)
    .maybeSingle();

  if (invErr || !inv) {
    throw new Error(formatSupabaseError(invErr, 'Invoice not found.'));
  }

  const { data: order, error: ordErr } = await supabase
    .from('orders')
    .select('*')
    .eq('id', inv.order_id)
    .eq('user_id', member.id)
    .maybeSingle();

  if (ordErr || !order) {
    throw new Error(formatSupabaseError(ordErr, 'Related order not found.'));
  }

  const [{ data: card }, { data: domain }] = await Promise.all([
    supabase
      .from('dance_cards')
      .select('business_information')
      .eq('id', order.dance_card_id)
      .maybeSingle(),
    supabase
      .from('domains')
      .select('full_url')
      .eq('dance_card_id', order.dance_card_id)
      .maybeSingle(),
  ]);

  return {
    invoice: {
      id: inv.id as string,
      invoiceNumber: inv.invoice_number as string,
      emailStatus: inv.email_status as string,
      issuedAt: inv.issued_at as string,
    },
    order: {
      orderNumber: order.order_number as string,
      amountInr: order.amount_inr as number,
      razorpayPaymentId: (order.razorpay_payment_id as string | null) || null,
      razorpayOrderId: (order.razorpay_order_id as string | null) || null,
      paidAt: (order.paid_at as string | null) || null,
    },
    customer: {
      fullName: member.fullName,
      email: member.email,
      mobile: member.mobile,
    },
    companyName:
      ((card as { business_information?: { companyName?: string } } | null)?.business_information?.companyName) ||
      null,
    fullUrl:
      ((domain as { full_url?: string } | null)?.full_url) ||
      `${order.subdomain_reserved}.dancecard.pixelkey.com`,
  };
}
