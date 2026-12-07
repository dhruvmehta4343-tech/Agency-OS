-- Agency OS — Multi-Tenant Row-Level Security Policies
-- Migration: 002_rls_policies.sql

-- Helper functions (SECURITY DEFINER avoids recursive RLS evaluation on profiles)
CREATE OR REPLACE FUNCTION public.is_agency()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('agency_admin', 'agency_member')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_agency_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'agency_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_brand_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT brand_id
  FROM public.profiles
  WHERE id = auth.uid()
  LIMIT 1;
$$;

-- Prevent non-admin users from escalating their own role or reassigning brand_id
CREATE OR REPLACE FUNCTION public.guard_profile_self_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_agency_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Only agency_admin may change profile role';
    END IF;
    IF NEW.brand_id IS DISTINCT FROM OLD.brand_id THEN
      RAISE EXCEPTION 'Only agency_admin may change profile brand_id';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_self_update ON public.profiles;
CREATE TRIGGER trg_guard_profile_self_update
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_self_update();

-- Enforce Client Read + Comment + Approve invariant at the DB layer
CREATE OR REPLACE FUNCTION public.guard_client_content_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Allow service-role / direct admin SQL (auth.uid() IS NULL) and agency team
  IF auth.uid() IS NULL OR public.is_agency() THEN
    RETURN NEW;
  END IF;

  IF OLD.brand_id IS DISTINCT FROM public.current_user_brand_id() THEN
    RAISE EXCEPTION 'Cross-tenant content update forbidden';
  END IF;

  IF OLD.status = 'idea' THEN
    RAISE EXCEPTION 'Clients cannot access or modify internal idea items';
  END IF;

  -- Clients may only change approval/feedback columns; lock all editorial & tenant fields
  IF NEW.brand_id IS DISTINCT FROM OLD.brand_id
     OR NEW.title IS DISTINCT FROM OLD.title
     OR NEW.platform IS DISTINCT FROM OLD.platform
     OR NEW.content_type IS DISTINCT FROM OLD.content_type
     OR NEW.hook IS DISTINCT FROM OLD.hook
     OR NEW.script_body IS DISTINCT FROM OLD.script_body
     OR NEW.caption IS DISTINCT FROM OLD.caption
     OR NEW.visual_notes IS DISTINCT FROM OLD.visual_notes
     OR NEW.scheduled_date IS DISTINCT FROM OLD.scheduled_date
     OR NEW.published_url IS DISTINCT FROM OLD.published_url
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.metadata IS DISTINCT FROM OLD.metadata THEN
    RAISE EXCEPTION 'Clients may only approve scripts or submit feedback';
  END IF;

  IF NEW.status NOT IN ('drafting', 'client_review', 'approved') THEN
    RAISE EXCEPTION 'Invalid client status transition to %', NEW.status;
  END IF;

  IF NEW.status = 'approved' THEN
    NEW.approved_by := auth.uid();
    NEW.approved_at := COALESCE(NEW.approved_at, now());
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_client_content_update ON public.content_items;
CREATE TRIGGER trg_guard_client_content_update
  BEFORE UPDATE ON public.content_items
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_client_content_update();

-- Enable Row-Level Security on all operational and identity tables
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brand_docs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 1. brands policies
-- ============================================================================
CREATE POLICY brands_agency_select
  ON public.brands FOR SELECT
  TO authenticated
  USING (public.is_agency());

CREATE POLICY brands_client_select_own
  ON public.brands FOR SELECT
  TO authenticated
  USING (id = public.current_user_brand_id());

CREATE POLICY brands_agency_admin_insert
  ON public.brands FOR INSERT
  TO authenticated
  WITH CHECK (public.is_agency_admin());

CREATE POLICY brands_agency_update
  ON public.brands FOR UPDATE
  TO authenticated
  USING (public.is_agency())
  WITH CHECK (public.is_agency());

CREATE POLICY brands_agency_admin_delete
  ON public.brands FOR DELETE
  TO authenticated
  USING (public.is_agency_admin());

-- ============================================================================
-- 2. profiles policies
-- ============================================================================
CREATE POLICY profiles_select_own
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid());

CREATE POLICY profiles_agency_select_all
  ON public.profiles FOR SELECT
  TO authenticated
  USING (public.is_agency());

CREATE POLICY profiles_agency_admin_insert
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (public.is_agency_admin());

CREATE POLICY profiles_agency_admin_update
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.is_agency_admin())
  WITH CHECK (public.is_agency_admin());

CREATE POLICY profiles_update_own_safe
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

CREATE POLICY profiles_agency_admin_delete
  ON public.profiles FOR DELETE
  TO authenticated
  USING (public.is_agency_admin());

-- ============================================================================
-- 3. brand_docs policies
-- ============================================================================
CREATE POLICY brand_docs_agency_all
  ON public.brand_docs FOR ALL
  TO authenticated
  USING (public.is_agency())
  WITH CHECK (public.is_agency());

CREATE POLICY brand_docs_client_select
  ON public.brand_docs FOR SELECT
  TO authenticated
  USING (brand_id = public.current_user_brand_id());

-- ============================================================================
-- 4. content_items policies
-- ============================================================================
CREATE POLICY content_items_agency_all
  ON public.content_items FOR ALL
  TO authenticated
  USING (public.is_agency())
  WITH CHECK (public.is_agency());

-- Clients never see status = 'idea' items
CREATE POLICY content_items_client_select
  ON public.content_items FOR SELECT
  TO authenticated
  USING (
    brand_id = public.current_user_brand_id()
    AND status <> 'idea'
  );

-- Clients can only comment/request edits or approve items in review/approved state
CREATE POLICY content_items_client_update
  ON public.content_items FOR UPDATE
  TO authenticated
  USING (
    brand_id = public.current_user_brand_id()
    AND status IN ('client_review', 'approved')
  )
  WITH CHECK (
    brand_id = public.current_user_brand_id()
    AND status IN ('drafting', 'client_review', 'approved')
  );

-- ============================================================================
-- 5. reports policies
-- ============================================================================
CREATE POLICY reports_agency_all
  ON public.reports FOR ALL
  TO authenticated
  USING (public.is_agency())
  WITH CHECK (public.is_agency());

CREATE POLICY reports_client_select
  ON public.reports FOR SELECT
  TO authenticated
  USING (
    brand_id = public.current_user_brand_id()
    AND is_client_visible = true
  );

-- ============================================================================
-- 6. chat_messages policies
-- ============================================================================
CREATE POLICY chat_messages_agency_all
  ON public.chat_messages FOR ALL
  TO authenticated
  USING (public.is_agency())
  WITH CHECK (public.is_agency());

CREATE POLICY chat_messages_client_select
  ON public.chat_messages FOR SELECT
  TO authenticated
  USING (
    portal = 'client'
    AND brand_id = public.current_user_brand_id()
    AND user_id = auth.uid()
  );

CREATE POLICY chat_messages_client_insert
  ON public.chat_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    portal = 'client'
    AND brand_id = public.current_user_brand_id()
    AND user_id = auth.uid()
  );
