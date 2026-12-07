-- Agency OS — Initial Multi-Tenant Schema
-- Migration: 001_initial_schema.sql

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Generic trigger function to keep updated_at current
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. Tenants / Brands
CREATE TABLE IF NOT EXISTS public.brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  industry text,
  website_url text,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_brands_updated_at
  BEFORE UPDATE ON public.brands
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. User Profiles (linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text,
  role text NOT NULL DEFAULT 'client'
    CHECK (role IN ('agency_admin', 'agency_member', 'client')),
  brand_id uuid REFERENCES public.brands(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_client_requires_brand CHECK (role <> 'client' OR brand_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_profiles_brand_id ON public.profiles(brand_id);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. Brand Brain Documents (single source of truth synced from brands/<slug>/)
CREATE TABLE IF NOT EXISTS public.brand_docs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  slug text NOT NULL,
  title text NOT NULL,
  doc_type text NOT NULL DEFAULT 'other'
    CHECK (doc_type IN ('positioning', 'products', 'skill', 'guideline', 'other')),
  content text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT brand_docs_brand_slug_unique UNIQUE (brand_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_brand_docs_brand_id ON public.brand_docs(brand_id);
CREATE INDEX IF NOT EXISTS idx_brand_docs_brand_doc_type ON public.brand_docs(brand_id, doc_type);

CREATE TRIGGER trg_brand_docs_updated_at
  BEFORE UPDATE ON public.brand_docs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 4. Content Calendar & Production Pipeline Items
CREATE TABLE IF NOT EXISTS public.content_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  title text NOT NULL,
  platform text NOT NULL DEFAULT 'instagram_reel',
  content_type text NOT NULL DEFAULT 'short_video',
  status text NOT NULL DEFAULT 'idea'
    CHECK (status IN (
      'idea',
      'drafting',
      'client_review',
      'approved',
      'shooting',
      'editing',
      'scheduled',
      'published'
    )),
  hook text,
  script_body text,
  caption text,
  visual_notes text,
  scheduled_date date,
  published_url text,
  client_feedback text,
  feedback_requested_at timestamptz,
  approved_at timestamptz,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_content_items_brand_id ON public.content_items(brand_id);
CREATE INDEX IF NOT EXISTS idx_content_items_brand_status ON public.content_items(brand_id, status);
CREATE INDEX IF NOT EXISTS idx_content_items_brand_scheduled ON public.content_items(brand_id, scheduled_date);

CREATE TRIGGER trg_content_items_updated_at
  BEFORE UPDATE ON public.content_items
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 5. Weekly AI Research & Performance Analytics Reports
CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  report_type text NOT NULL
    CHECK (report_type IN ('weekly_research', 'weekly_analytics', 'campaign', 'audit')),
  title text NOT NULL,
  period_start date,
  period_end date,
  summary text,
  content_markdown text NOT NULL,
  metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_client_visible boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reports_brand_id ON public.reports(brand_id);
CREATE INDEX IF NOT EXISTS idx_reports_brand_type_created ON public.reports(brand_id, report_type, created_at DESC);

CREATE TRIGGER trg_reports_updated_at
  BEFORE UPDATE ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 6. Scoped Chat History (Internal Agency vs Client Portal)
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  portal text NOT NULL CHECK (portal IN ('internal', 'client')),
  role text NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
  content text NOT NULL,
  tool_calls jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_brand_id ON public.chat_messages(brand_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_thread ON public.chat_messages(brand_id, user_id, portal, created_at);

-- Seed Tenant #1: Better Nutrition
INSERT INTO public.brands (slug, name, industry, website_url, settings)
VALUES (
  'better-nutrition',
  'Better Nutrition',
  'Biofortified Food & Staples',
  'https://betternutrition.in',
  jsonb_build_object(
    'primary_language', 'Hinglish',
    'caption_style', 'lowercase-2-5-word-frames-no-punctuation',
    'compliance_mode', 'strict-seed-soil-biofortified-xrf'
  )
)
ON CONFLICT (slug) DO NOTHING;
