-- ============================================================================
-- DOMPT - MIGRASI SQL & RPC SUPABASE (TERMASUK KOLOM EMAS GRAMASI)
-- Jalankan seluruh skrip ini di SQL Editor Supabase
-- ============================================================================

-- 1. Tambah kolom gramasi emas pada tabel assets
ALTER TABLE public.assets
  ADD COLUMN IF NOT EXISTS gold_grams numeric(14,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gold_price_per_gram numeric(14,2) NOT NULL DEFAULT 0;

-- 2. RPC Atomic: Catat Pengeluaran
CREATE OR REPLACE FUNCTION public.rpc_create_expense(
  p_amount numeric,
  p_category_id uuid,
  p_transaction_date date,
  p_asset_id uuid DEFAULT NULL,
  p_notes text DEFAULT '',
  p_request_key text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_tx_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Nominal harus lebih dari 0'; END IF;

  INSERT INTO public.transactions (user_id, amount, category_id, transaction_date, asset_id, notes)
  VALUES (v_uid, p_amount, p_category_id, p_transaction_date, p_asset_id, COALESCE(p_notes, ''))
  RETURNING id INTO v_tx_id;

  IF p_asset_id IS NOT NULL THEN
    UPDATE public.assets
    SET balance = COALESCE(balance, 0) - p_amount,
        updated_at = now()
    WHERE id = p_asset_id AND user_id = v_uid;
  END IF;

  RETURN v_tx_id;
END;
$$;

-- 3. RPC Atomic: Update Pengeluaran
CREATE OR REPLACE FUNCTION public.rpc_update_expense(
  p_tx_id uuid,
  p_amount numeric,
  p_category_id uuid,
  p_transaction_date date,
  p_asset_id uuid DEFAULT NULL,
  p_notes text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_old_amount numeric;
  v_old_asset uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  SELECT amount, asset_id INTO v_old_amount, v_old_asset
  FROM public.transactions WHERE id = p_tx_id AND user_id = v_uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaksi tidak ditemukan'; END IF;

  IF v_old_asset IS NOT NULL THEN
    UPDATE public.assets SET balance = COALESCE(balance, 0) + v_old_amount, updated_at = now()
    WHERE id = v_old_asset AND user_id = v_uid;
  END IF;

  UPDATE public.transactions
  SET amount = p_amount,
      category_id = p_category_id,
      transaction_date = p_transaction_date,
      asset_id = p_asset_id,
      notes = COALESCE(p_notes, '')
  WHERE id = p_tx_id AND user_id = v_uid;

  IF p_asset_id IS NOT NULL THEN
    UPDATE public.assets SET balance = COALESCE(balance, 0) - p_amount, updated_at = now()
    WHERE id = p_asset_id AND user_id = v_uid;
  END IF;
END;
$$;

-- 4. RPC Atomic: Hapus Pengeluaran
CREATE OR REPLACE FUNCTION public.rpc_delete_expense(p_tx_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_amount numeric;
  v_asset_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  SELECT amount, asset_id INTO v_amount, v_asset_id
  FROM public.transactions WHERE id = p_tx_id AND user_id = v_uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaksi tidak ditemukan'; END IF;

  DELETE FROM public.transactions WHERE id = p_tx_id AND user_id = v_uid;

  IF v_asset_id IS NOT NULL THEN
    UPDATE public.assets SET balance = COALESCE(balance, 0) + v_amount, updated_at = now()
    WHERE id = v_asset_id AND user_id = v_uid;
  END IF;
END;
$$;

-- 5. RPC Atomic: Hapus Masal Pengeluaran
CREATE OR REPLACE FUNCTION public.rpc_bulk_delete_expenses(p_start date, p_end date)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rec record;
  v_count int := 0;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  FOR v_rec IN
    SELECT id, amount, asset_id FROM public.transactions
    WHERE user_id = v_uid AND transaction_date BETWEEN p_start AND p_end
  LOOP
    IF v_rec.asset_id IS NOT NULL THEN
      UPDATE public.assets SET balance = COALESCE(balance, 0) + v_rec.amount, updated_at = now()
      WHERE id = v_rec.asset_id AND user_id = v_uid;
    END IF;
    DELETE FROM public.transactions WHERE id = v_rec.id AND user_id = v_uid;
    v_count := v_count + 1;
  END LOOP;
  RETURN jsonb_build_object('deleted_count', v_count);
END;
$$;

-- 6. RPC Atomic: Catat Pemasukan
CREATE OR REPLACE FUNCTION public.rpc_create_income(
  p_amount numeric,
  p_pocket_name text,
  p_income_date date,
  p_asset_id uuid DEFAULT NULL,
  p_notes text DEFAULT '',
  p_request_key text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_inc_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Nominal harus lebih dari 0'; END IF;

  INSERT INTO public.incomes (user_id, amount, pocket_name, income_date, asset_id, notes)
  VALUES (v_uid, p_amount, p_pocket_name, p_income_date, p_asset_id, COALESCE(p_notes, ''))
  RETURNING id INTO v_inc_id;

  IF p_asset_id IS NOT NULL THEN
    UPDATE public.assets SET balance = COALESCE(balance, 0) + p_amount, updated_at = now()
    WHERE id = p_asset_id AND user_id = v_uid;
  END IF;

  RETURN v_inc_id;
END;
$$;

-- 7. RPC Atomic: Update Pemasukan
CREATE OR REPLACE FUNCTION public.rpc_update_income(
  p_income_id uuid,
  p_amount numeric,
  p_pocket_name text,
  p_income_date date,
  p_asset_id uuid DEFAULT NULL,
  p_notes text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_old_amount numeric;
  v_old_asset uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  SELECT amount, asset_id INTO v_old_amount, v_old_asset
  FROM public.incomes WHERE id = p_income_id AND user_id = v_uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Catatan pemasukan tidak ditemukan'; END IF;

  IF v_old_asset IS NOT NULL THEN
    UPDATE public.assets SET balance = COALESCE(balance, 0) - v_old_amount, updated_at = now()
    WHERE id = v_old_asset AND user_id = v_uid;
  END IF;

  UPDATE public.incomes
  SET amount = p_amount,
      pocket_name = p_pocket_name,
      income_date = p_income_date,
      asset_id = p_asset_id,
      notes = COALESCE(p_notes, '')
  WHERE id = p_income_id AND user_id = v_uid;

  IF p_asset_id IS NOT NULL THEN
    UPDATE public.assets SET balance = COALESCE(balance, 0) + p_amount, updated_at = now()
    WHERE id = p_asset_id AND user_id = v_uid;
  END IF;
END;
$$;

-- 8. RPC Atomic: Hapus Pemasukan
CREATE OR REPLACE FUNCTION public.rpc_delete_income(p_income_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_amount numeric;
  v_asset_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  SELECT amount, asset_id INTO v_amount, v_asset_id
  FROM public.incomes WHERE id = p_income_id AND user_id = v_uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Catatan pemasukan tidak ditemukan'; END IF;

  DELETE FROM public.incomes WHERE id = p_income_id AND user_id = v_uid;

  IF v_asset_id IS NOT NULL THEN
    UPDATE public.assets SET balance = COALESCE(balance, 0) - v_amount, updated_at = now()
    WHERE id = v_asset_id AND user_id = v_uid;
  END IF;
END;
$$;

-- 9. RPC Atomic: Buat Budget & Potong Pos Pemasukan
CREATE OR REPLACE FUNCTION public.rpc_create_budget(
  p_category_id uuid,
  p_amount numeric,
  p_start_date date,
  p_end_date date,
  p_source_pocket_name text DEFAULT NULL,
  p_request_key text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_bdg_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  INSERT INTO public.budget (user_id, category_id, amount, start_date, end_date, source_pocket_name)
  VALUES (v_uid, p_category_id, p_amount, p_start_date, p_end_date, p_source_pocket_name)
  RETURNING id INTO v_bdg_id;

  IF p_source_pocket_name IS NOT NULL AND p_source_pocket_name <> '' THEN
    UPDATE public.income_pockets
    SET allocated_amount = COALESCE(allocated_amount, 0) + p_amount
    WHERE user_id = v_uid AND name = p_source_pocket_name;

    INSERT INTO public.income_allocations (user_id, income_category, budget_category_id, amount, alloc_date, status, notes)
    VALUES (v_uid, p_source_pocket_name, p_category_id, p_amount, current_date, 'ACTIVE', 'Alokasi target budget');
  END IF;

  RETURN v_bdg_id;
END;
$$;

-- 10. RPC Atomic: Top Up Budget
CREATE OR REPLACE FUNCTION public.rpc_topup_budget(
  p_budget_id uuid,
  p_add_amount numeric,
  p_source_pocket_name text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_cat_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  SELECT category_id INTO v_cat_id FROM public.budget WHERE id = p_budget_id AND user_id = v_uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Budget tidak ditemukan'; END IF;

  UPDATE public.budget
  SET amount = COALESCE(amount, 0) + p_add_amount
  WHERE id = p_budget_id AND user_id = v_uid;

  IF p_source_pocket_name IS NOT NULL AND p_source_pocket_name <> '' THEN
    UPDATE public.income_pockets
    SET allocated_amount = COALESCE(allocated_amount, 0) + p_add_amount
    WHERE user_id = v_uid AND name = p_source_pocket_name;

    INSERT INTO public.income_allocations (user_id, income_category, budget_category_id, amount, alloc_date, status, notes)
    VALUES (v_uid, p_source_pocket_name, v_cat_id, p_add_amount, current_date, 'ACTIVE', 'Top up budget');
  END IF;
END;
$$;

-- 11. RPC Atomic: Reset Budget per Kategori & Kembalikan Alokasi
CREATE OR REPLACE FUNCTION public.rpc_reset_budget_by_category(p_category_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rec record;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  FOR v_rec IN
    SELECT id, income_category, amount FROM public.income_allocations
    WHERE user_id = v_uid AND budget_category_id = p_category_id AND status = 'ACTIVE'
  LOOP
    UPDATE public.income_pockets
    SET allocated_amount = GREATEST(0, COALESCE(allocated_amount, 0) - v_rec.amount)
    WHERE user_id = v_uid AND name = v_rec.income_category;

    UPDATE public.income_allocations SET status = 'REVERSED' WHERE id = v_rec.id;
  END LOOP;

  DELETE FROM public.budget WHERE user_id = v_uid AND category_id = p_category_id;
END;
$$;

-- 12. RPC Atomic: Transfer Antar-Dompet
CREATE OR REPLACE FUNCTION public.rpc_transfer_asset(
  p_from_asset_id uuid,
  p_to_asset_id uuid,
  p_amount numeric,
  p_transfer_date date,
  p_notes text DEFAULT '',
  p_request_key text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_from_name text;
  v_to_name text;
  v_trf_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF p_from_asset_id = p_to_asset_id THEN RAISE EXCEPTION 'Dompet asal dan tujuan tidak boleh sama'; END IF;

  SELECT name INTO v_from_name FROM public.assets WHERE id = p_from_asset_id AND user_id = v_uid;
  SELECT name INTO v_to_name FROM public.assets WHERE id = p_to_asset_id AND user_id = v_uid;
  IF v_from_name IS NULL OR v_to_name IS NULL THEN RAISE EXCEPTION 'Dompet tidak ditemukan'; END IF;

  UPDATE public.assets SET balance = COALESCE(balance, 0) - p_amount, updated_at = now()
  WHERE id = p_from_asset_id AND user_id = v_uid;

  UPDATE public.assets SET balance = COALESCE(balance, 0) + p_amount, updated_at = now()
  WHERE id = p_to_asset_id AND user_id = v_uid;

  INSERT INTO public.asset_transfers (user_id, from_asset_id, to_asset_id, from_asset_name, to_asset_name, amount, transfer_date, notes)
  VALUES (v_uid, p_from_asset_id, p_to_asset_id, v_from_name, v_to_name, p_amount, p_transfer_date, COALESCE(p_notes, ''))
  RETURNING id INTO v_trf_id;

  RETURN v_trf_id;
END;
$$;

-- 13. RPC Atomic: Batalkan Mutasi Transfer
CREATE OR REPLACE FUNCTION public.rpc_reverse_asset_transfer(p_transfer_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_from uuid;
  v_to uuid;
  v_amt numeric;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  SELECT from_asset_id, to_asset_id, amount INTO v_from, v_to, v_amt
  FROM public.asset_transfers WHERE id = p_transfer_id AND user_id = v_uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Riwayat transfer tidak ditemukan'; END IF;

  UPDATE public.assets SET balance = COALESCE(balance, 0) + v_amt, updated_at = now()
  WHERE id = v_from AND user_id = v_uid;

  UPDATE public.assets SET balance = COALESCE(balance, 0) - v_amt, updated_at = now()
  WHERE id = v_to AND user_id = v_uid;

  DELETE FROM public.asset_transfers WHERE id = p_transfer_id AND user_id = v_uid;
END;
$$;
