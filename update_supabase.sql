-- DOMPT — jalankan sekali di Supabase > SQL Editor SEBELUM mengunggah file baru.
-- Hanya menambah kolom; tidak menghapus data. Aman dijalankan ulang.
begin;

-- Poin 6: pisahkan Dompet dan Aset
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'assets' and column_name = 'grup') then
    alter table public.assets add column grup text not null default 'dompet' check (grup in ('dompet', 'aset'));
    -- tebakan awal (hanya sekali); bisa diubah dari aplikasi lewat menu Edit
    update public.assets set grup = 'aset'
     where name ~* '(bibit|gold|emas|antam|saham|reksa|deposito|kripto|crypto)';
  end if;
end $$;

-- Poin 7: gambar pilihan sendiri
alter table public.assets       add column if not exists image_url text;
alter table public.fixed_assets add column if not exists image_url text;

-- Poin 9: budget berjangka di dalam dompet
alter table public.assets add column if not exists bud_amount numeric not null default 0 check (bud_amount >= 0);
alter table public.assets add column if not exists bud_start date;
alter table public.assets add column if not exists bud_end date;

-- Poin 10: platform dan tenor hutang
alter table public.debts add column if not exists platform text;
alter table public.debts add column if not exists tenor_bulan int check (tenor_bulan between 1 and 360);
alter table public.debts add column if not exists tanggal_mulai date;

commit;

notify pgrst, 'reload schema';

-- Cek keamanan: kolom rowsecurity semuanya harus "true"
select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename;
