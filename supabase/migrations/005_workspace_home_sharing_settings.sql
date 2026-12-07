-- TAThouse v2 — Multi-Brand Homepage, Sharing Invites, Settings & Performance
-- Migration: 005_workspace_home_sharing_settings.sql

-- 1. Extend brands with optional logo_url & Share access mode, clean legacy caption keys
ALTER TABLE public.brands
  ADD COLUMN IF NOT EXISTS logo_url text;

ALTER TABLE public.brands
  ADD COLUMN IF NOT EXISTS link_access_mode text NOT NULL DEFAULT 'restricted';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'brands_link_access_mode_check'
  ) THEN
    ALTER TABLE public.brands
      ADD CONSTRAINT brands_link_access_mode_check
      CHECK (link_access_mode IN ('restricted', 'anyone_with_link'));
  END IF;
END $$;

UPDATE public.brands
SET settings = settings - 'primary_language' - 'caption_style'
WHERE settings ? 'primary_language' OR settings ? 'caption_style';

-- 2. Extend profiles with per-user preferences & promote Super Admin seed
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS preferences jsonb NOT NULL DEFAULT '{}'::jsonb;

UPDATE public.profiles
SET role = 'agency_admin',
    brand_id = NULL
WHERE lower(email) = 'dhruvmehta4343@gmail.com';

-- 3. Global Platform Settings (Single Row: 'global')
CREATE TABLE IF NOT EXISTS public.platform_settings (
  id text PRIMARY KEY DEFAULT 'global',
  allow_internal_brand_creation boolean NOT NULL DEFAULT true,
  default_ai_cadence text NOT NULL DEFAULT 'weekly'
    CHECK (default_ai_cadence IN ('weekly', 'biweekly', 'monthly')),
  default_theme text NOT NULL DEFAULT 'light'
    CHECK (default_theme IN ('light', 'dark', 'system')),
  default_gemini_model text,
  global_notification_emails text[] NOT NULL DEFAULT ARRAY[]::text[],
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_platform_settings_updated_at ON public.platform_settings;
CREATE TRIGGER trg_platform_settings_updated_at
  BEFORE UPDATE ON public.platform_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.platform_settings (id)
VALUES ('global')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_settings_auth_select ON public.platform_settings;
CREATE POLICY platform_settings_auth_select
  ON public.platform_settings FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS platform_settings_admin_write ON public.platform_settings;
CREATE POLICY platform_settings_admin_write
  ON public.platform_settings FOR ALL
  TO authenticated
  USING (public.is_agency_admin())
  WITH CHECK (public.is_agency_admin());

-- 4. Update brand creation policy: internal team allowed when enabled by Admin
DROP POLICY IF EXISTS brands_agency_admin_insert ON public.brands;
DROP POLICY IF EXISTS brands_internal_or_admin_insert ON public.brands;
CREATE POLICY brands_internal_or_admin_insert
  ON public.brands FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_agency_admin()
    OR (
      public.is_agency()
      AND COALESCE(
        (SELECT allow_internal_brand_creation FROM public.platform_settings WHERE id = 'global'),
        true
      )
    )
  );

-- 5. Google-Docs-Style Brand Invites & Access Control
CREATE TABLE IF NOT EXISTS public.brand_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  email text NOT NULL,
  assigned_role text NOT NULL DEFAULT 'client'
    CHECK (assigned_role IN ('agency_admin', 'agency_member', 'client')),
  token uuid NOT NULL DEFAULT gen_random_uuid(),
  invited_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_brand_invites_brand_email_unique
  ON public.brand_invites(brand_id, lower(email));

CREATE INDEX IF NOT EXISTS idx_brand_invites_lower_email
  ON public.brand_invites(lower(email));

ALTER TABLE public.brand_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS brand_invites_agency_select ON public.brand_invites;
CREATE POLICY brand_invites_agency_select
  ON public.brand_invites FOR SELECT
  TO authenticated
  USING (public.is_agency());

DROP POLICY IF EXISTS brand_invites_agency_insert ON public.brand_invites;
CREATE POLICY brand_invites_agency_insert
  ON public.brand_invites FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_agency_admin()
    OR (public.is_agency() AND assigned_role <> 'agency_admin')
  );

DROP POLICY IF EXISTS brand_invites_agency_update ON public.brand_invites;
CREATE POLICY brand_invites_agency_update
  ON public.brand_invites FOR UPDATE
  TO authenticated
  USING (
    public.is_agency_admin()
    OR (public.is_agency() AND assigned_role <> 'agency_admin')
  )
  WITH CHECK (
    public.is_agency_admin()
    OR (public.is_agency() AND assigned_role <> 'agency_admin')
  );

DROP POLICY IF EXISTS brand_invites_agency_delete ON public.brand_invites;
CREATE POLICY brand_invites_agency_delete
  ON public.brand_invites FOR DELETE
  TO authenticated
  USING (
    public.is_agency_admin()
    OR (public.is_agency() AND assigned_role <> 'agency_admin')
  );

-- 6. Performance composite indexes & Realtime multi-user content updates
CREATE INDEX IF NOT EXISTS idx_content_items_brand_status_updated
  ON public.content_items(brand_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_reports_brand_visible_created
  ON public.reports(brand_id, is_client_visible, created_at DESC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.content_items;
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;

-- 7. Supabase Storage bucket & RLS for WebP Brand Logos
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'brand-assets',
  'brand-assets',
  true,
  2097152,
  ARRAY['image/webp', 'image/png', 'image/jpeg', 'image/svg+xml']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS brand_assets_public_read ON storage.objects;
CREATE POLICY brand_assets_public_read
  ON storage.objects FOR SELECT
  USING (bucket_id = 'brand-assets');

DROP POLICY IF EXISTS brand_assets_agency_insert ON storage.objects;
CREATE POLICY brand_assets_agency_insert
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'brand-assets' AND public.is_agency());

DROP POLICY IF EXISTS brand_assets_agency_update ON storage.objects;
CREATE POLICY brand_assets_agency_update
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'brand-assets' AND public.is_agency())
  WITH CHECK (bucket_id = 'brand-assets' AND public.is_agency());

DROP POLICY IF EXISTS brand_assets_agency_delete ON storage.objects;
CREATE POLICY brand_assets_agency_delete
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'brand-assets' AND public.is_agency());
