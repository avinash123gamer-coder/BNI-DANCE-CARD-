-- =============================================================================
-- BNI Dance Card SaaS by PixelKey — Complete Supabase Schema
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Safe to re-run (idempotent).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

-- Member Profiles (linked 1-to-1 with Supabase Auth users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  mobile TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  auth_method TEXT NOT NULL DEFAULT 'password',
  needs_mobile_onboarding BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Digital Dance Cards (autosaved drafts & published cards with unlimited editing)
CREATE TABLE IF NOT EXISTS public.dance_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_photo_asset_id UUID,
  profile_photo_url TEXT,
  personal_information JSONB NOT NULL DEFAULT '{}'::jsonb,
  business_information JSONB NOT NULL DEFAULT '{}'::jsonb,
  family_information JSONB NOT NULL DEFAULT '{}'::jsonb,
  personal_interests JSONB NOT NULL DEFAULT '{}'::jsonb,
  professional_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  networking_information JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'payment_pending', 'active', 'expired')),
  edit_count INTEGER NOT NULL DEFAULT 0,
  max_free_edits INTEGER NOT NULL DEFAULT 999999,
  completion_percent INTEGER NOT NULL DEFAULT 0 CHECK (completion_percent >= 0 AND completion_percent <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS dance_cards_user_id_idx ON public.dance_cards(user_id);
CREATE INDEX IF NOT EXISTS dance_cards_status_idx ON public.dance_cards(status);

-- Member Subdomains (permanently locked after verified purchase)
CREATE TABLE IF NOT EXISTS public.domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dance_card_id UUID NOT NULL UNIQUE REFERENCES public.dance_cards(id) ON DELETE CASCADE,
  subdomain TEXT NOT NULL UNIQUE,
  full_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'reserved')),
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS domains_user_id_idx ON public.domains(user_id);
CREATE INDEX IF NOT EXISTS domains_subdomain_idx ON public.domains(lower(subdomain));

-- Payment Orders (Razorpay references & status)
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dance_card_id UUID NOT NULL REFERENCES public.dance_cards(id) ON DELETE CASCADE,
  order_number TEXT NOT NULL UNIQUE,
  subdomain_reserved TEXT NOT NULL,
  amount_inr INTEGER NOT NULL DEFAULT 499,
  currency TEXT NOT NULL DEFAULT 'INR',
  payment_status TEXT NOT NULL DEFAULT 'created' CHECK (payment_status IN ('created', 'pending', 'paid', 'failed', 'refunded')),
  razorpay_order_id TEXT UNIQUE,
  razorpay_payment_id TEXT UNIQUE,
  razorpay_signature TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS orders_user_id_idx ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS orders_dance_card_id_idx ON public.orders(dance_card_id);

-- Invoices (linked to paid orders)
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL UNIQUE,
  email_status TEXT NOT NULL DEFAULT 'pending' CHECK (email_status IN ('pending', 'sent', 'failed', 'not_configured')),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS invoices_user_id_idx ON public.invoices(user_id);

-- -----------------------------------------------------------------------------
-- 2. Utility Triggers (updated_at, locked domain guard, auto-create profile)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_set_updated_at ON public.profiles;
CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS dance_cards_set_updated_at ON public.dance_cards;
CREATE TRIGGER dance_cards_set_updated_at
  BEFORE UPDATE ON public.dance_cards
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS domains_set_updated_at ON public.domains;
CREATE TRIGGER domains_set_updated_at
  BEFORE UPDATE ON public.domains
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS orders_set_updated_at ON public.orders;
CREATE TRIGGER orders_set_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Prevent changing a subdomain once permanently locked after purchase
CREATE OR REPLACE FUNCTION public.prevent_locked_domain_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.is_locked = TRUE AND (NEW.subdomain IS DISTINCT FROM OLD.subdomain OR NEW.is_locked = FALSE) THEN
    RAISE EXCEPTION 'Locked subdomains cannot be changed after publishing.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS domains_lock_guard ON public.domains;
CREATE TRIGGER domains_lock_guard
  BEFORE UPDATE ON public.domains
  FOR EACH ROW EXECUTE FUNCTION public.prevent_locked_domain_change();

-- Automatically create a profiles row whenever a new user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_mobile TEXT;
  v_avatar TEXT;
  v_provider TEXT;
BEGIN
  v_full_name := COALESCE(
    NEW.raw_user_meta_data ->> 'full_name',
    NEW.raw_user_meta_data ->> 'name',
    split_part(COALESCE(NEW.email, 'member'), '@', 1)
  );
  v_mobile := COALESCE(NEW.raw_user_meta_data ->> 'mobile', '');
  v_avatar := COALESCE(
    NEW.raw_user_meta_data ->> 'avatar_url',
    NEW.raw_user_meta_data ->> 'picture',
    NULL
  );
  v_provider := COALESCE(NEW.raw_app_meta_data ->> 'provider', 'password');

  INSERT INTO public.profiles (id, full_name, email, mobile, avatar_url, auth_method, needs_mobile_onboarding)
  VALUES (
    NEW.id,
    v_full_name,
    COALESCE(NEW.email, ''),
    v_mobile,
    v_avatar,
    CASE WHEN v_provider = 'google' THEN 'google' ELSE 'password' END,
    (v_mobile = '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 3. Row Level Security (RLS) Policies
-- -----------------------------------------------------------------------------

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dance_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

-- PROFILES: Users can read, insert, and update ONLY their own profile
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- DANCE CARDS: Users manage ONLY their own cards; published active cards are publicly readable
DROP POLICY IF EXISTS "dance_cards_select_own" ON public.dance_cards;
CREATE POLICY "dance_cards_select_own" ON public.dance_cards
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "dance_cards_select_public_active" ON public.dance_cards;
CREATE POLICY "dance_cards_select_public_active" ON public.dance_cards
  FOR SELECT USING (status = 'active');

DROP POLICY IF EXISTS "dance_cards_insert_own" ON public.dance_cards;
CREATE POLICY "dance_cards_insert_own" ON public.dance_cards
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "dance_cards_update_own" ON public.dance_cards;
CREATE POLICY "dance_cards_update_own" ON public.dance_cards
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "dance_cards_delete_own" ON public.dance_cards;
CREATE POLICY "dance_cards_delete_own" ON public.dance_cards
  FOR DELETE USING (auth.uid() = user_id);

-- DOMAINS: Users manage ONLY their own domains; active domains resolve publicly
DROP POLICY IF EXISTS "domains_select_own" ON public.domains;
CREATE POLICY "domains_select_own" ON public.domains
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "domains_select_public_active" ON public.domains;
CREATE POLICY "domains_select_public_active" ON public.domains
  FOR SELECT USING (status = 'active');

DROP POLICY IF EXISTS "domains_insert_own" ON public.domains;
CREATE POLICY "domains_insert_own" ON public.domains
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "domains_update_own" ON public.domains;
CREATE POLICY "domains_update_own" ON public.domains
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ORDERS: Users can view and create ONLY their own orders
DROP POLICY IF EXISTS "orders_select_own" ON public.orders;
CREATE POLICY "orders_select_own" ON public.orders
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "orders_insert_own" ON public.orders;
CREATE POLICY "orders_insert_own" ON public.orders
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- INVOICES: Users can view ONLY their own invoices
DROP POLICY IF EXISTS "invoices_select_own" ON public.invoices;
CREATE POLICY "invoices_select_own" ON public.invoices
  FOR SELECT USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 4. Safe Public Helper RPC Functions
-- -----------------------------------------------------------------------------

-- Check if a subdomain is already taken without exposing other members' rows
CREATE OR REPLACE FUNCTION public.check_subdomain_available(
  p_subdomain TEXT,
  p_card_id UUID DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_taken BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.domains d
    WHERE lower(d.subdomain) = lower(p_subdomain)
      AND (p_card_id IS NULL OR d.dance_card_id <> p_card_id)
      AND (d.is_locked = TRUE OR d.status IN ('active', 'reserved'))
  ) INTO v_taken;

  RETURN NOT v_taken;
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_subdomain_available(TEXT, UUID) TO anon, authenticated;

-- Fetch a published Dance Card cleanly for /card/:subdomain without exposing private profile/order data
CREATE OR REPLACE FUNCTION public.get_public_dance_card(p_subdomain TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'id', dc.id,
    'userId', dc.user_id,
    'profilePhotoAssetId', dc.profile_photo_asset_id,
    'profilePhotoUrl', dc.profile_photo_url,
    'personalInformation', dc.personal_information,
    'businessInformation', dc.business_information,
    'familyInformation', dc.family_information,
    'personalInterests', dc.personal_interests,
    'professionalProfile', dc.professional_profile,
    'networkingInformation', dc.networking_information,
    'status', dc.status,
    'editCount', dc.edit_count,
    'maxFreeEdits', dc.max_free_edits,
    'completionPercent', dc.completion_percent,
    'createdAt', dc.created_at,
    'updatedAt', dc.updated_at,
    'domain', jsonb_build_object(
      'id', d.id,
      'subdomain', d.subdomain,
      'fullUrl', d.full_url,
      'status', d.status,
      'isLocked', d.is_locked,
      'confirmedAt', d.confirmed_at
    ),
    'owner', jsonb_build_object(
      'fullName', COALESCE(p.full_name, 'BNI Member'),
      'email', COALESCE(dc.networking_information ->> 'contactEmail', ''),
      'mobile', COALESCE(dc.networking_information ->> 'contactMobile', '')
    )
  )
  INTO v_result
  FROM public.domains d
  INNER JOIN public.dance_cards dc ON dc.id = d.dance_card_id
  LEFT JOIN public.profiles p ON p.id = dc.user_id
  WHERE lower(d.subdomain) = lower(p_subdomain)
    AND d.status = 'active'
    AND dc.status = 'active'
  LIMIT 1;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_dance_card(TEXT) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. Supabase Storage Bucket Setup (Profile Photographs)
-- -----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'dance-card-photos',
  'dance-card-photos',
  TRUE,
  5242880, -- 5 MB max file size
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = TRUE,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp'];

-- Anyone can view uploaded Dance Card profile photos
DROP POLICY IF EXISTS "dance_card_photos_public_read" ON storage.objects;
CREATE POLICY "dance_card_photos_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'dance-card-photos');

-- Authenticated users can upload ONLY inside their own folder: <user_id>/<filename>
DROP POLICY IF EXISTS "dance_card_photos_auth_insert" ON storage.objects;
CREATE POLICY "dance_card_photos_auth_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'dance-card-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Authenticated users can update ONLY their own photos
DROP POLICY IF EXISTS "dance_card_photos_auth_update" ON storage.objects;
CREATE POLICY "dance_card_photos_auth_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'dance-card-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'dance-card-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Authenticated users can delete ONLY their own photos
DROP POLICY IF EXISTS "dance_card_photos_auth_delete" ON storage.objects;
CREATE POLICY "dance_card_photos_auth_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'dance-card-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
