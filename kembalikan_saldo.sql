-- 1) Cek dulu: saldo lama seharusnya masih ada di sini
select name, grup, balance from public.assets order by name;

-- 2) Kembalikan semua kantong menjadi Dompet, seperti versi awal (saldo tidak diubah)
update public.assets set grup = 'dompet';
