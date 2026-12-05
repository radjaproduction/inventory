# Flow Terpadu Produksi Radja

Dokumen implementasi lintas empat aplikasi. Ini mendefinisikan alur; belum mengubah schema database atau mengklaim transaksi atomik yang belum dibuat.

## Pembagian aplikasi existing

- **Inventory** (`radjaproduction/inventory`): master gudang (brand, model, warna, ukuran, vendor), penerimaan/retur bahan, ledger stok, transaksi, beban, stok produk jadi dan laporan.
- **Payroll** (`radjaproduction/payroll`): master pegawai, bagian, tarif, payroll, pinjaman, potongan/cicilan, pembayaran dan slip.
- **Pegawai** (`radjaproduction/pegawai`): input kerja di HP/tablet. Cutting input per ukuran; Jahit/Overdek input total saja.
- **Pesanan** (`radjaproduction/Pesanan`): katalog dari stok jadi tersedia, checkout, order dan status pemenuhan.

## Urutan master sebelum operasi

1. Admin mengisi/meninjau master: pegawai, bagian & rute proses; brand; model; warna; ukuran; satuan; vendor; tarif per bagian; jenis alasan cacat/retur; dan aturan status/otorisasi.
2. Validasi keunikan kode, status aktif, keterkaitan model-brand, tarif aktif bertanggal berlaku, serta rute produksi. Jangan menghapus master yang sudah dipakai; nonaktifkan dan pertahankan referensi historis.
3. Pegawai dan tarif Payroll harus dapat dipetakan ke bagian dan jenis pekerjaan. Tarif Jahit dipilih dengan **model + brand**; ukuran tidak menjadi faktor tarif.
4. Pesanan atau admin membuat batch produksi dengan ID unik, item model/brand/warna, target, sumber order (jika ada), dan status awal. Semua hasil tahap terkait batch tersebut.

## Flow kerja lengkap

1. **Pesanan / kebutuhan stok**: Pesanan menampilkan stok produk jadi yang tersedia. Checkout mengirim permintaan ke server untuk validasi stok, harga, dan duplikasi. Server menyimpan order dan reservasi/pemenuhan dengan mekanisme konsisten. Jika stok kurang, admin membuat batch produksi terkait order. Status order, produksi, pengiriman, dan pembayaran dipisahkan.
2. **Bahan & gudang**: Inventory mencatat penerimaan bahan/barang dan vendor ke ledger dengan jumlah, unit, referensi, pengguna, waktu, dan lampiran bila diperlukan. Retur vendor atau koreksi memakai transaksi yang punya alasan dan persetujuan.
3. **Cutting**: Pegawai memilih batch aktif; sistem menampilkan model/brand/warna/rute dan sumber bahan. Pegawai memasukkan hasil potong baik per ukuran. Jumlah per ukuran membentuk WIP Cutting per batch-varian. Cacat/scrap dilaporkan tersendiri dengan alasan dan bukti; jangan mencampurkannya dengan hasil baik. Payroll menyimpan snapshot tarif Cutting yang disahkan. Dasar qty dan tarif Cutting harus disepakati sebelum live.
4. **Serah-terima Cutting → Jahit**: Catat kuantitas yang secara fisik diserahkan per ukuran dari saldo WIP Cutting. Penerima mengonfirmasi jumlah yang diterima; selisih ditahan sebagai exception dan tidak diam-diam mengubah saldo. Setelah konfirmasi, saldo lokasi dipindah satu kali ke WIP Jahit. Form kerja Jahit menampilkan batas total yang diterima.
5. **Jahit / Overdek**: Pegawai menginput total pcs hasil baik saja, tanpa rincian ukuran. Secara terpisah ia merekonsiliasi kuantitas yang diterima menjadi hasil baik + sisa masih proses + cacat/scrap + retur yang diajukan, sehingga tidak melebihi saldo tersedia dan tidak ada kuantitas hilang. Cacat butuh alasan/bukti; retur tidak memindahkan saldo sampai disahkan supervisor. Hasil baik berpindah ke WIP tahap berikut. Payroll menghitung qty hasil baik menurut aturan yang disetujui × tarif snapshot **model + brand**; ukuran tidak memengaruhi tarif Jahit.
6. **Tahap berikut & sortasi**: Setiap bagian menerima jumlah terkonfirmasi dan mencatat hasil sesuai jenis kontrol yang diperlukan. Bila produk perlu kembali ke proses, buat perintah rework/retur tertaut ke batch, bukan penghapusan catatan. Sortasi/Packing menghitung produk baik per ukuran dan warna; jumlah total harus sama dengan kuantitas baik yang masuk sortasi. Setelah validasi, Inventory menambah stok produk jadi per model/brand/warna/ukuran.
7. **Order fulfilment**: Gudang melakukan picking berdasarkan reservasi, ukuran, dan stok tersedia; pengiriman mengurangi stok siap jual dan mencatat referensi pengiriman. Retur pelanggan melalui inspeksi: barang layak jual kembali ke stok dengan transaksi terpisah; barang rusak masuk karantina/cacat. Refund/pembayaran tidak otomatis dianggap selesai karena retur fisik tercatat.
8. **Payroll**: Payroll menggabungkan catatan kerja yang valid dengan tarif snapshot, memisahkan pendapatan, pinjaman, cicilan/potongan, tambahan, dan pembayaran. Admin meninjau exception, menutup periode, menyetujui slip, lalu mencatat pembayaran dengan referensi. Jangan membuat kebijakan potongan atau dasar bayar cacat tanpa keputusan bisnis tertulis.
9. **Owner & laporan**: Dashboard merekonsiliasi order, ledger gudang/WIP, hasil kerja, payroll dan beban dari sumber berwenang; menampilkan periode/zona waktu yang sama serta waktu sinkronisasi terakhir. Angka lintas backend yang gagal diperbarui harus ditandai tertunda, bukan dianggap nol/terbaru.

## Invarian dan kontrol wajib

- Saldo dihitung dari ledger append-only: stok awal + masuk + perpindahan masuk + retur yang disetujui − keluar − scrap/cacat yang disahkan. Perpindahan memuat pasangan debit/kredit yang seimbang.
- Untuk setiap batch dan tahap: qty diterima = hasil baik + masih proses + cacat/scrap + retur yang disetujui + selisih yang sedang ditahan. Jangan menyimpan hasil jika rekonsiliasi tidak seimbang.
- Jahit hanya mengirim total; stok ukuran tetap berasal dari Cutting sampai proses yang berwenang—sortasi/packing—membentuk rincian ukuran produk jadi.
- Setiap submit mutasi memakai ID idempotensi; unique constraint server; retry setelah timeout membaca status transaksi lebih dahulu. Hindari insert order lalu transaksi stok melalui request klien yang terpisah.
- Koreksi setelah posting dilakukan dengan reversal dan transaksi pengganti beralasan/terotorisasi, bukan delete/edit diam-diam.
- Hak akses ditegakkan server-side (RLS/RPC): pegawai hanya batch/tahap yang berhak; supervisor mengesahkan selisih/retur/cacat; admin payroll mengelola tarif dan payroll; gudang mengelola saldo; audit trail menyimpan pelaku/waktu/perubahan.
- Semua layar mendukung HP/tablet, online-only. UI menampilkan menunggu, berhasil (server-confirmed), atau gagal. Jangan menyebut tersimpan jika server belum mengonfirmasi.

## Kontrak data yang perlu diputuskan dan diverifikasi

Sebelum migrasi, petakan skema dua project Supabase yang ada. Tentukan batch_id, item/varian key, event ledger, receipt/handoff, output kerja, defect/return approvals, tarif efektif dan snapshot, payroll period, order reservation, dan audit. Jangan langsung menggabungkan dua backend atau mengubah nama tabel existing tanpa pemeriksaan schema, RLS, Edge Functions, integrasi realtime, dan data historis.

## Kriteria uji sebelum live

1. Cutting contoh XL 50, L 60, M 40, S 20 menghasilkan total 170 dan WIP per ukuran yang tepat.
2. Jahit tidak dapat mengirim qty melebihi yang dikonfirmasi diterima; ukuran tidak diminta di formnya.
3. 170 diterima dan (hasil baik 160 + masih proses 5 + cacat 3 + retur disetujui 2) lulus rekonsiliasi; total 169 ditolak sebagai tidak seimbang.
4. Retur belum disetujui tidak mengubah saldo; persetujuan memindahkan/mengurangi saldo tepat satu kali.
5. Sortasi jumlah ukuran harus sama dengan qty hasil baik yang diterima.
6. Retry request yang sama menghasilkan satu transaksi; simulasi timeout tidak menciptakan order atau ledger ganda.
7. Payroll Jahit memakai model+brand dan snapshot tarif, tidak ukuran; perubahan tarif berikutnya tidak mengubah payroll historis.
8. Pegawai tidak dapat mengubah tarif, mengesahkan retur sendiri jika bukan supervisor, atau menulis batch di luar izinnya.
9. Order/picking, retur pelanggan, potongan pinjaman dan pembayaran tercermin konsisten pada laporan dan memiliki audit trail.
10. Uji UI pada HP dan tablet, keyboard terbuka, koneksi lambat/putus, dan error server; transaksi gagal terlihat jelas.

## Keputusan bisnis yang tetap harus dikonfirmasi

- Dasar/tarif Cutting dan tahap selain Jahit.
- Siapa menanggung atau menyetujui cacat, scrap, retur, dan rework; apakah qty cacat pernah dibayar.
- Prosedur hitung ulang ukuran untuk retur/rework setelah Jahit.
- Kebijakan payroll: periode, pembulatan, potongan pinjaman, persetujuan slip dan bukti pembayaran.
- Kebijakan order: reservasi, DP/pembayaran, pembatalan, pengiriman, retur dan refund.
- Zona waktu dan kalender kerja yang berlaku.

Dokumen ini adalah flow dan kriteria penerimaan, bukan bukti bahwa transaksi server-side atomik/RLS saat ini telah tersedia. Verifikasi dan implementasi backend merupakan prasyarat produksi.