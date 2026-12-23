# Dompt v6

Baru:
- Tema cyan pastel dengan aksen kuning, ikon dompet garis yang lebih bersih.
- Riwayat dikelompokkan per hari; ketuk pengeluaran atau pemasukan untuk edit/hapus.
- Pemasukan bisa diedit dan dihapus.
- Beranda menampilkan budget tersisa; tombol Pindah di header disembunyikan.
- Tanggal ditulis "12 Jan"; kolom tanggal bisa diklik di seluruh bidangnya.

Cara pasang:
1. Di SQL Editor Supabase jalankan sql/03 (jika belum) dan sql/04.
2. Ganti file di hosting dengan isi folder ini.
3. Coba catat pemasukan kecil, edit, lalu hapus, dan pastikan saldo kembali seperti semula.

---
Catatan versi sebelumnya (instruksi pasang di bawah sudah diganti yang di atas):

# Dompt v5 final

Perbaikan:
- Mengetik "1.5jt" / "2.5k" tidak lagi menjadi 15 juta / 25 ribu.
- Coba ulang Simpan Budget tidak membuat request key transfer baru.
- Transaksi lama tanpa dompet bisa diedit tanpa memilih dompet.
- Riwayat, ekspor, dan hitungan budget tidak lagi terpotong di 1.000 baris.
- Badge batas aman tetap bekerja saat saldo dompet ber-budget habis.
- Saran nama platform hutang muncul.
- Versi cache dinaikkan ke v=5.

Perlu dilakukan:
1. Jalankan sql/03_cegah_pengeluaran_ganda.sql sekali di Supabase.
2. Ganti file di hosting dengan isi folder ini.

---
Catatan versi sebelumnya:

Perubahan dari v4:
- Budget sekarang mengikuti saldo dompet. Tidak ada nominal budget terpisah: sisa = saldo,
  total = sisa + terpakai. Uang masuk ke dompet otomatis menambah budget sampai tanggal berakhir.
- Form "Atur Budget" hanya meminta periode. Kolom "Tambah dana dari dompet lain" opsional
  (memindahkan saldo lewat transfer, jadi saldo dan budget naik).
- File yang berubah: assets.js, app.js, index.html.

Database (proyek Expense Tracker) sudah diubah oleh sql/01 dan sql/02. Keduanya hanya catatan,
tidak perlu dijalankan lagi.

JANGAN jalankan kembalikan_saldo.sql dari v4: perintahnya `update assets set grup = 'dompet'`
akan mengubah BIBIT dan emas kembali menjadi dompet belanja.

Cara pasang: ganti file lama di hosting dengan isi folder ini, lalu muat ulang aplikasi (Ctrl+F5).
