-- Idempotent migration for Online Payment & Promotional Discounts on public.discounts
-- Note: Verified via Supabase OpenAPI that these columns already exist on public.discounts;
-- keeping this migration idempotent with IF NOT EXISTS and RLS/constraint guards.

ALTER TABLE public.discounts
  ADD COLUMN IF NOT EXISTS discount_type TEXT NOT NULL DEFAULT 'COUPON',
  ADD COLUMN IF NOT EXISTS show_on_product_card BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS payment_method TEXT NULL,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'discounts_discount_type_check'
  ) THEN
    ALTER TABLE public.discounts
      ADD CONSTRAINT discounts_discount_type_check
      CHECK (discount_type IN ('COUPON', 'ONLINE_PAYMENT', 'PROMOTIONAL'));
  END IF;
END $$;

-- Ensure RLS is enabled and only authorized admins can manage discounts
ALTER TABLE public.discounts ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'discounts'
      AND policyname = 'Admins can manage discounts'
  ) THEN
    CREATE POLICY "Admins can manage discounts"
      ON public.discounts
      FOR ALL
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.profiles
          WHERE profiles.id = auth.uid()
            AND profiles.role = 'admin'
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.profiles
          WHERE profiles.id = auth.uid()
            AND profiles.role = 'admin'
        )
      );
  END IF;
END $$;

