-- TAThouse — Brand Integrations & Content Library Support
-- Migration: 003_integrations_and_library.sql

CREATE TABLE IF NOT EXISTS public.brand_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('google_workspace', 'meta')),
  status text NOT NULL DEFAULT 'disconnected'
    CHECK (status IN ('disconnected', 'connected', 'error')),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  tokens jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_synced_at timestamptz,
  last_error text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT brand_integrations_brand_provider_unique UNIQUE (brand_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_brand_integrations_brand_id
  ON public.brand_integrations(brand_id);

DROP TRIGGER IF EXISTS trg_brand_integrations_updated_at ON public.brand_integrations;
CREATE TRIGGER trg_brand_integrations_updated_at
  BEFORE UPDATE ON public.brand_integrations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.brand_integrations ENABLE ROW LEVEL SECURITY;

-- Strict security invariant: Only agency team members can read or manage integrations/tokens.
-- Client users have zero access to brand_integrations.
DROP POLICY IF EXISTS brand_integrations_agency_all ON public.brand_integrations;
CREATE POLICY brand_integrations_agency_all
  ON public.brand_integrations FOR ALL
  TO authenticated
  USING (public.is_agency())
  WITH CHECK (public.is_agency());
