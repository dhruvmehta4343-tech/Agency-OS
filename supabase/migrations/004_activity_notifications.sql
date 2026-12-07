-- TAThouse — Activity & Google Login Notifications
-- Migration: 004_activity_notifications.sql

CREATE TABLE IF NOT EXISTS public.activity_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid REFERENCES public.brands(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email text,
  event_type text NOT NULL,
  title text NOT NULL,
  description text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activity_notifications_created_at
  ON public.activity_notifications(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activity_notifications_brand_created
  ON public.activity_notifications(brand_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activity_notifications_is_read
  ON public.activity_notifications(is_read);

ALTER TABLE public.activity_notifications ENABLE ROW LEVEL SECURITY;

-- Strict security invariant: Only agency team members can read or mark activity notifications.
-- Service role handles server-side event insertion across Google login and client/agency mutations.
DROP POLICY IF EXISTS activity_notifications_agency_select ON public.activity_notifications;
CREATE POLICY activity_notifications_agency_select
  ON public.activity_notifications FOR SELECT
  TO authenticated
  USING (public.is_agency());

DROP POLICY IF EXISTS activity_notifications_agency_update ON public.activity_notifications;
CREATE POLICY activity_notifications_agency_update
  ON public.activity_notifications FOR UPDATE
  TO authenticated
  USING (public.is_agency())
  WITH CHECK (public.is_agency());
