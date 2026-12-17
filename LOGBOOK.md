# LOGBOOK KELOMPOK 2 - RUMAH KREATIF UMKM

## 16 Desember 2026

**Nama:** Iis Nur Hadisyah Hasanudin
**Peran:** Anggota 1 - Infrastruktur & Jaringan

### Pekerjaan
- Menyiapkan repository GitHub untuk proyek Rumah Kreatif UMKM.
- Menyiapkan Dockerfile multi-stage untuk aplikasi Node.js.
- Menyiapkan konfigurasi database PostgreSQL dan skema tabel.
- Memperbaiki autentikasi agar mendukung hash password lama dan baru.
- Menyiapkan mekanisme migrasi data pengguna dan aktivitas dari database lama.
- Menyiapkan workflow GitHub Actions untuk build dan push image ke GHCR.
- Memeriksa file yang akan diunggah agar file backup dan dependensi lokal tidak masuk repository.

### Kendala
- Docker CLI belum tersedia di Windows, sehingga proses build direncanakan menggunakan GitHub Actions.
- Pengujian deployment baru masih perlu dilanjutkan.

### Commit
- Akan diisi setelah commit dibuat.

### Status
- Persiapan repository dan pemeriksaan file: selesai.
- Build image dan deployment versi baru: belum diverifikasi.

## 17 Desember 2026

**Nama:** Iis Nur Hadisyah Hasanudin  
**Peran:** Anggota 1 - Infrastruktur & Jaringan

### Pekerjaan
- Memeriksa status repository dan memastikan branch main tersinkron dengan GitHub.
- Memeriksa status layanan portal Rumah Kreatif UMKM dan memastikan endpoint kesehatan memberikan HTTP 200.
- Menguji akses portal melalui jaringan Tailscale.
- Menguji login menggunakan akun admin, user, dan peserta1.
- Mengakses Nextcloud dan memeriksa folder Modul UMKM serta Tugas-Peserta.
- Menguji unggah file `file_teks_ringan.txt` ke folder Tugas-Peserta.
- Memverifikasi keberadaan file hasil unggahan langsung pada penyimpanan Nextcloud di server.
- Memeriksa image aplikasi yang telah dipublikasikan ke GHCR dan berhasil di-pull ke server.

### Kendala dan Batasan
- Server Swarm yang tersedia hanya memiliki satu node sehingga pengujian dua node, perpindahan layanan antar-node, dan high availability belum dilakukan.
- Image dari GHCR telah berhasil di-pull dan diperiksa, tetapi belum digunakan untuk menggantikan deployment portal yang sedang berjalan.
- Akses portal dan Nextcloud yang diuji menggunakan jaringan Tailscale, bukan akses publik dari jaringan internet umum.

### Bukti Pengujian
- Kesehatan portal: `47-uji-kesehatan-portal.png`
- Akses portal melalui Tailscale: `48-akses-portal-melalui-tailscale.png`
- Pengujian login: `49-uji-login-pengguna.png`
- Pengujian unggah Nextcloud: `50-uji-upload-tugas-peserta.png`
- Verifikasi file pada server: `51-verifikasi-file-nextcloud-di-server.png`

### Status
- Akses dan kesehatan portal: berhasil diuji.
- Login akun pengguna: berhasil diuji.
- Akses folder dan unggah file Nextcloud: berhasil diuji.
- Pemeriksaan image GHCR: berhasil.
- Pengujian Swarm dua node dan deployment image GHCR: belum selesai.
